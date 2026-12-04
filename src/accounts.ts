/**
 * Contas do público em app.raero.com.br (ADR 0004, 0005, 0010).
 * - Entrar: link + código de 6 dígitos por e-mail; o banco guarda só hashes; 15 min; uso único; 5 tentativas.
 * - Sessão: cookie __Host-, HttpOnly, Secure, SameSite=Lax; hash no banco; 30 dias sem uso ou 90 no total.
 * - Alfa só por convite: quem não tem conta não recebe e-mail, mas a resposta é sempre a mesma.
 * - Toda leitura passa pelo user_id da sessão; ele nunca vem do navegador.
 */
import { audit } from './audit';
import { avisoEmailLigado, definirAvisoEmail, handlePararAvisos } from './avisoEmail';
import { loginRateLimited } from './auth';
import { brevoSender, emailConfigured, inviteEmail, loginEmail, verifyEmail, welcomeEmail, type EmailSender } from './email';
import type { Env } from './env';
import { logEvent } from './log';
import { bestForTrip, type TripRow } from './targets';
import { localDate } from './time';
import { handleTripsApi, MAX_ACTIVE_TRIPS, tripSummary } from './trips';

export const APP_ORIGIN = 'https://app.raero.com.br';
export const SESSION_COOKIE = '__Host-raero_sessao';
const SESSION_IDLE_DAYS = 30;
const SESSION_MAX_DAYS = 90;
const LOGIN_TTL_MIN = 15;
export const LOGIN_MAX_ATTEMPTS = 5;
const LOGIN_PER_USER_PER_HOUR = 5;
export const INVITE_TTL_DAYS = 7;
/** Versões dos textos aceitos (mudou o texto, muda a versão). */
export const TERMS_VERSION = 'termos-alfa-v1';
export const NEWS_VERSION = 'novidades-v1';

const DAY = 86_400_000;
const enc = new TextEncoder();

function b64url(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function randomToken(bytes = 32): string {
  return b64url(crypto.getRandomValues(new Uint8Array(bytes)));
}

/** Código de 6 dígitos sem viés (rejeita valores fora do múltiplo de 1.000.000). */
export function randomCode(): string {
  const buf = new Uint32Array(1);
  for (;;) {
    crypto.getRandomValues(buf);
    if (buf[0] < 4_294_000_000) return String(buf[0] % 1_000_000).padStart(6, '0');
  }
}

export async function sha256(text: string): Promise<string> {
  return b64url(new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(text))));
}

const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,24}$/i;
export const normalizeEmail = (v: unknown) => String(v ?? '').trim().toLowerCase();
export const validEmail = (e: string) => e.length <= 254 && EMAIL_RE.test(e);

const json = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers } });
const err = (status: number, error: string) => json({ error }, status);

export interface AppDeps {
  now: Date;
  fetch: typeof fetch;
  /** Para testes: captura os e-mails em vez de enviar. */
  mailer?: EmailSender;
  /** ctx.waitUntil: o que pode seguir depois da resposta. Sem ele (testes), espera antes de responder. */
  waitUntil?: (p: Promise<unknown>) => void;
}

// ---------- sessão ----------

export function sessionCookie(value: string): string {
  return `${SESSION_COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSION_MAX_DAYS * 86400}`;
}
const clearCookie = () => `${SESSION_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;

export async function createSession(db: D1Database, userId: number, now: Date, device: string): Promise<string> {
  const value = randomToken();
  await db
    .prepare('INSERT INTO sessions (id_hash, user_id, created_at, last_seen_at, expires_at, device) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(await sha256(value), userId, now.toISOString(), now.toISOString(), new Date(now.getTime() + SESSION_MAX_DAYS * DAY).toISOString(), device.slice(0, 120))
    .run();
  await db.prepare('UPDATE users SET last_login_at = ? WHERE id = ?').bind(now.toISOString(), userId).run();
  return value;
}

export async function currentUser(req: Request, db: D1Database, now: Date): Promise<{ id: number; email: string; sessionHash: string } | null> {
  const m = new RegExp(`(?:^|;\\s*)${SESSION_COOKIE}=([A-Za-z0-9_-]{20,})`).exec(req.headers.get('cookie') ?? '');
  if (!m) return null;
  const hash = await sha256(m[1]);
  const row = await db
    .prepare('SELECT s.user_id, s.last_seen_at, s.expires_at, u.email FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id_hash = ?')
    .bind(hash)
    .first<{ user_id: number; last_seen_at: string; expires_at: string; email: string }>();
  if (!row) return null;
  const ts = now.toISOString();
  if (row.expires_at < ts || Date.parse(row.last_seen_at) + SESSION_IDLE_DAYS * DAY < now.getTime()) {
    await db.prepare('DELETE FROM sessions WHERE id_hash = ?').bind(hash).run();
    return null;
  }
  // atualiza "visto por último" no máximo uma vez por hora (economiza escrita)
  if (now.getTime() - Date.parse(row.last_seen_at) > 3_600_000) await db.prepare('UPDATE sessions SET last_seen_at = ? WHERE id_hash = ?').bind(ts, hash).run();
  return { id: row.user_id, email: row.email, sessionHash: hash };
}

function deviceLabel(req: Request): string {
  const ua = req.headers.get('user-agent') ?? '';
  const os = /iPhone|iPad/.test(ua) ? 'iPhone/iPad' : /Android/.test(ua) ? 'Android' : /Mac OS X/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : /Linux/.test(ua) ? 'Linux' : 'outro aparelho';
  const br = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'navegador';
  return `${br} no ${os}`;
}

// ---------- consentimentos ----------

async function grantConsent(db: D1Database, userId: number, purpose: 'termos' | 'novidades', now: Date) {
  const active = await db.prepare('SELECT id FROM consents WHERE user_id = ? AND purpose = ? AND revoked_at IS NULL').bind(userId, purpose).first();
  if (active) return;
  await db
    .prepare('INSERT INTO consents (user_id, purpose, version, granted_at) VALUES (?, ?, ?, ?)')
    .bind(userId, purpose, purpose === 'termos' ? TERMS_VERSION : NEWS_VERSION, now.toISOString())
    .run();
}

export const cadastroAberto = (env: Env) => env.CADASTRO_ABERTO === '1';

/** Boas-vindas depois de criar a conta. Falha no envio não impede a conta (fica no log). */
async function sendWelcome(env: Env, deps: AppDeps, email: string) {
  const r = await (deps.mailer ?? brevoSender(env, deps.fetch)).send({ to: email, ...welcomeEmail(`${APP_ORIGIN}/nova-viagem`) });
  if (!r.ok) logEvent(env, 'welcome_email_error', { msg: r.error });
}

// ---------- convites (chamado pelo admin) ----------

export async function createInvite(env: Env, waitlistId: number, actor: string, deps: AppDeps): Promise<{ ok: boolean; error?: string; sent: boolean }> {
  const db = env.DB;
  const w = await db.prepare('SELECT id, email FROM waitlist WHERE id = ?').bind(waitlistId).first<{ id: number; email: string }>();
  if (!w) return { ok: false, error: 'Pessoa não encontrada na lista de espera.', sent: false };
  const hasUser = await db.prepare('SELECT id FROM users WHERE email = ?').bind(w.email).first();
  if (hasUser) return { ok: false, error: 'Essa pessoa já tem conta.', sent: false };
  const token = randomToken();
  const ts = deps.now.toISOString();
  const res = await db
    .prepare('INSERT INTO invites (email, waitlist_id, token_hash, created_at, created_by, expires_at) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(w.email, w.id, await sha256(token), ts, actor, new Date(deps.now.getTime() + INVITE_TTL_DAYS * DAY).toISOString())
    .run();
  const inviteId = Number(res.meta.last_row_id);
  const mailer = deps.mailer ?? brevoSender(env, deps.fetch);
  const sent = await mailer.send({ to: w.email, ...inviteEmail(`${APP_ORIGIN}/convite#t=${token}`) });
  await db
    .prepare('UPDATE invites SET sent_at = ?, send_error = ? WHERE id = ?')
    .bind(sent.ok ? ts : null, sent.ok ? null : sent.error, inviteId)
    .run();
  await audit(env, deps.now, actor, 'convite.criado', `convite:${inviteId}`, sent.ok ? 'enviado' : `não enviado: ${sent.error}`);
  return { ok: true, sent: sent.ok, error: sent.ok ? undefined : sent.error };
}

// ---------- exportar e excluir ----------

export async function exportUserData(db: D1Database, userId: number) {
  const user = await db.prepare('SELECT id, email, created_at, last_login_at FROM users WHERE id = ?').bind(userId).first();
  const [consents, sessions, invites, trips, alerts, devices, clicks, sent] = await Promise.all([
    db.prepare('SELECT purpose, version, granted_at, revoked_at FROM consents WHERE user_id = ? ORDER BY id').bind(userId).all(),
    db.prepare('SELECT created_at, last_seen_at, expires_at, device FROM sessions WHERE user_id = ? ORDER BY created_at').bind(userId).all(),
    db.prepare('SELECT created_at, accepted_at FROM invites WHERE user_id = ?').bind(userId).all(),
    db.prepare('SELECT origin, destination, month, day_from, day_to, adults, children, infants, direct_only, max_per_pax, status, baseline_per_pax, created_at FROM trips WHERE user_id = ? ORDER BY id').bind(userId).all(),
    db.prepare('SELECT created_at, title, body FROM trip_alerts WHERE user_id = ? ORDER BY id').bind(userId).all(),
    db.prepare('SELECT user_agent, created_at, last_success_at FROM push_subscriptions WHERE user_id = ?').bind(userId).all(),
    db.prepare('SELECT created_at, sub_id FROM offer_clicks WHERE user_id = ? ORDER BY id').bind(userId).all(),
    db.prepare('SELECT email, created_at, accepted_at FROM trip_invites WHERE inviter_user_id = ? ORDER BY id').bind(userId).all<{ email: string; created_at: string; accepted_at: string | null }>(),
  ]);
  return {
    gerado_em: new Date().toISOString(),
    sobre: 'Dados que o Raero guarda sobre você (LGPD, art. 18). Os aparelhos aparecem sem o código da sessão.',
    conta: user,
    consentimentos: consents.results,
    aparelhos_conectados: sessions.results,
    convite: invites.results,
    viagens: trips.results,
    avisos: alerts.results,
    aparelhos_com_notificacao: devices.results,
    cliques_em_ofertas: clicks.results,
    convites_para_acompanhar_junto: sent.results.map((c) => ({ para: `${c.email.slice(0, 1)}•••@${c.email.split('@')[1] ?? ''}`, enviado_em: c.created_at, aceito_em: c.accepted_at })),
  };
}

/** Exclui de verdade: conta, viagens, avisos, aparelhos, sessões, pedidos de login, consentimentos, convites, cadastros pendentes e a linha da lista de espera. */
export async function deleteUser(env: Env, userId: number, email: string, now: Date): Promise<void> {
  const db = env.DB;
  await db.batch([
    db.prepare('DELETE FROM trip_invites WHERE inviter_user_id = ? OR email = ?').bind(userId, email),
    db.prepare('UPDATE trip_invites SET invitee_user_id = NULL, invitee_trip_id = NULL WHERE invitee_user_id = ?').bind(userId),
    db.prepare('DELETE FROM trip_alerts WHERE user_id = ?').bind(userId),
    db.prepare('DELETE FROM trips WHERE user_id = ?').bind(userId),
    db.prepare('DELETE FROM push_subscriptions WHERE user_id = ?').bind(userId),
    // os cliques ficam só como contagem anônima (sem dono)
    db.prepare('UPDATE offer_clicks SET user_id = NULL WHERE user_id = ?').bind(userId),
    db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(userId),
    db.prepare('DELETE FROM login_tokens WHERE user_id = ?').bind(userId),
    db.prepare('DELETE FROM consents WHERE user_id = ?').bind(userId),
    db.prepare('DELETE FROM invites WHERE user_id = ? OR email = ?').bind(userId, email),
    db.prepare('DELETE FROM waitlist WHERE email = ?').bind(email),
    db.prepare('DELETE FROM signups WHERE email = ?').bind(email),
    db.prepare('DELETE FROM users WHERE id = ?').bind(userId),
  ]);
  await audit(env, now, `usuario:${userId}`, 'conta.excluida', `usuario:${userId}`);
}

// ---------- API do app: /api/app/* ----------

export async function handleAppApi(req: Request, env: Env, deps: AppDeps): Promise<Response> {
  const url = new URL(req.url);
  const path = url.pathname.replace(/\/+$/, '');
  const method = req.method.toUpperCase();
  const db = env.DB;
  const now = deps.now;
  // "parar de receber" dos e-mails de aviso: link assinado, sem login, aceita o POST de um clique do cliente de e-mail
  if (path === '/api/app/parar-avisos') return handlePararAvisos(req, env, now);
  // anti-CSRF além do SameSite=Lax: só o nosso JavaScript manda este cabeçalho
  if (method !== 'GET' && req.headers.get('x-raero') !== '1') return err(403, 'Requisição recusada.');
  const body: any = method === 'GET' ? {} : await req.json().catch(() => ({}));
  const ip = req.headers.get('cf-connecting-ip') ?? 'local';

  if (path === '/api/app/estado' && method === 'GET') {
    const me = await currentUser(req, db, now);
    return json({ entrou: Boolean(me), emailDisponivel: emailConfigured(env) || Boolean(deps.mailer), cadastroAberto: cadastroAberto(env) });
  }

  // ---------- criar conta sem convite (só com CADASTRO_ABERTO = "1") ----------
  if (path === '/api/app/criar-conta' && method === 'POST') {
    if (!cadastroAberto(env)) return err(403, 'O Raero está em teste e, por enquanto, só entra quem recebe convite. Entre na lista de espera em raero.com.br.');
    if (await loginRateLimited(env, `cadastro:${ip}`, now, false)) return err(429, 'Muitos pedidos seguidos. Tente de novo daqui a 15 minutos.');
    await loginRateLimited(env, `cadastro:${ip}`, now, true);
    const email = normalizeEmail(body?.email);
    if (!validEmail(email)) return err(400, 'Confira o e-mail: ele parece incompleto.');
    if (body?.termos !== true) return err(400, 'Para criar a conta, marque que leu e concorda com o aviso acima.');
    const generic = json({ ok: true, mensagem: 'Enviamos um link e um código de 6 dígitos para este e-mail. Confira também o spam.' });
    const mailer = deps.mailer ?? brevoSender(env, deps.fetch);
    const existente = await db.prepare('SELECT id FROM users WHERE email = ?').bind(email).first<{ id: number }>();
    const recentes = await db.prepare('SELECT COUNT(*) AS n FROM signups WHERE email = ? AND created_at >= ?').bind(email, new Date(now.getTime() - 3_600_000).toISOString()).first<{ n: number }>();
    if ((recentes?.n ?? 0) >= LOGIN_PER_USER_PER_HOUR) return generic;
    const token = randomToken();
    const code = randomCode();
    await db.batch([
      db.prepare('DELETE FROM signups WHERE expires_at < ?').bind(new Date(now.getTime() - 86_400_000).toISOString()),
      db
        .prepare('INSERT INTO signups (token_hash, code_hash, email, novidades, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)')
        .bind(await sha256(token), await sha256(`${email}:${code}`), email, body?.novidades === true ? 1 : 0, now.toISOString(), new Date(now.getTime() + LOGIN_TTL_MIN * 60_000).toISOString()),
    ]);
    // quem já tem conta recebe a mesma confirmação, que vale como entrada: a resposta não revela se a conta existe
    const sent = await mailer.send({ to: email, ...verifyEmail(`${APP_ORIGIN}/criar#t=${token}`, code) });
    if (!sent.ok) logEvent(env, 'signup_email_error', { msg: sent.error, existente: Boolean(existente) });
    return generic;
  }
  if (path === '/api/app/criar-conta/confirmar' && method === 'POST') {
    if (!cadastroAberto(env)) return err(403, 'O cadastro está fechado no momento.');
    if (await loginRateLimited(env, `cadastro-codigo:${ip}`, now, false)) return err(429, 'Muitas tentativas. Aguarde 15 minutos e peça um código novo.');
    const ts = now.toISOString();
    let row: { token_hash: string; email: string; novidades: number; attempts: number } | null = null;
    if (typeof body?.token === 'string' && body.token.length >= 20) {
      row = await db.prepare('SELECT token_hash, email, novidades, attempts FROM signups WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?').bind(await sha256(body.token), ts).first();
    } else {
      const email = normalizeEmail(body?.email);
      const code = String(body?.code ?? '').replace(/\D/g, '');
      if (validEmail(email) && code.length === 6) {
        const last = await db
          .prepare('SELECT token_hash, code_hash, email, novidades, attempts FROM signups WHERE email = ? AND used_at IS NULL AND expires_at > ? ORDER BY created_at DESC LIMIT 1')
          .bind(email, ts)
          .first<{ token_hash: string; code_hash: string; email: string; novidades: number; attempts: number }>();
        // cada tentativa é reservada no banco ANTES de comparar: pedidos simultâneos não passam de 5 por código
        const vez = last ? await db.prepare('UPDATE signups SET attempts = attempts + 1 WHERE token_hash = ? AND attempts < ?').bind(last.token_hash, LOGIN_MAX_ATTEMPTS).run() : null;
        if (last && vez?.meta.changes && last.code_hash === (await sha256(`${email}:${code}`))) row = { ...last, attempts: 0 };
      }
    }
    if (!row || row.attempts >= LOGIN_MAX_ATTEMPTS) {
      await loginRateLimited(env, `cadastro-codigo:${ip}`, now, true);
      return err(400, 'Link ou código inválido ou vencido. Peça um novo.');
    }
    const used = await db.prepare('UPDATE signups SET used_at = ? WHERE token_hash = ? AND used_at IS NULL').bind(ts, row.token_hash).run();
    if (!used.meta.changes) return err(400, 'Este link já foi usado. Peça um novo.');
    const novo = await db.prepare('INSERT OR IGNORE INTO users (email, created_at) VALUES (?, ?)').bind(row.email, ts).run();
    const user = (await db.prepare('SELECT id FROM users WHERE email = ?').bind(row.email).first<{ id: number }>())!;
    if (novo.meta.changes) {
      await grantConsent(db, user.id, 'termos', now);
      if (row.novidades) await grantConsent(db, user.id, 'novidades', now);
      await audit(env, now, `usuario:${user.id}`, 'conta.criada', `usuario:${user.id}`, 'cadastro com e-mail confirmado');
      await sendWelcome(env, deps, row.email);
    }
    const session = await createSession(db, user.id, now, deviceLabel(req));
    return json({ ok: true, novaConta: Boolean(novo.meta.changes) }, 200, { 'set-cookie': sessionCookie(session) });
  }

  // pedir link + código
  if (path === '/api/app/entrar' && method === 'POST') {
    if (await loginRateLimited(env, `app:${ip}`, now, false)) return err(429, 'Muitos pedidos seguidos. Tente de novo daqui a 15 minutos.');
    await loginRateLimited(env, `app:${ip}`, now, true);
    const email = normalizeEmail(body?.email);
    if (!validEmail(email)) return err(400, 'Confira o e-mail: ele parece incompleto.');
    const generic = json({ ok: true, mensagem: 'Se este e-mail tiver uma conta no Raero, enviamos um link e um código de 6 dígitos. Confira também o spam.' });
    // Tudo o que depende de a conta existir (pedido de login e e-mail) segue depois da resposta: o tempo de
    // resposta é o mesmo com ou sem conta, e ninguém descobre quem usa o Raero cronometrando.
    const trabalho = (async () => {
      const user = await db.prepare('SELECT id FROM users WHERE email = ?').bind(email).first<{ id: number }>();
      if (!user) return;
      const recent = await db
        .prepare('SELECT COUNT(*) AS n FROM login_tokens WHERE user_id = ? AND created_at >= ?')
        .bind(user.id, new Date(now.getTime() - 3_600_000).toISOString())
        .first<{ n: number }>();
      if ((recent?.n ?? 0) >= LOGIN_PER_USER_PER_HOUR) return;
      const token = randomToken();
      const code = randomCode();
      await db.batch([
        db.prepare('DELETE FROM login_tokens WHERE expires_at < ?').bind(new Date(now.getTime() - DAY).toISOString()),
        db
          .prepare('INSERT INTO login_tokens (token_hash, code_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?, ?)')
          .bind(await sha256(token), await sha256(`${user.id}:${code}`), user.id, now.toISOString(), new Date(now.getTime() + LOGIN_TTL_MIN * 60_000).toISOString()),
      ]);
      const mailer = deps.mailer ?? brevoSender(env, deps.fetch);
      const sent = await mailer.send({ to: email, ...loginEmail(`${APP_ORIGIN}/entrar#t=${token}`, code) });
      if (!sent.ok) logEvent(env, 'login_email_error', { msg: sent.error });
    })().catch((e) => logEvent(env, 'login_pedido_falhou', { msg: (e as Error).message }));
    if (deps.waitUntil) deps.waitUntil(trabalho);
    else await trabalho;
    return generic;
  }

  // confirmar com o link (token) ou com e-mail + código
  if (path === '/api/app/entrar/confirmar' && method === 'POST') {
    if (await loginRateLimited(env, `app-codigo:${ip}`, now, false)) return err(429, 'Muitas tentativas. Aguarde 15 minutos e peça um código novo.');
    const ts = now.toISOString();
    let row: { token_hash: string; user_id: number; attempts: number } | null = null;
    if (typeof body?.token === 'string' && body.token.length >= 20) {
      row = await db
        .prepare('SELECT token_hash, user_id, attempts FROM login_tokens WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?')
        .bind(await sha256(body.token), ts)
        .first();
    } else {
      const email = normalizeEmail(body?.email);
      const code = String(body?.code ?? '').replace(/\D/g, '');
      const user = validEmail(email) && code.length === 6 ? await db.prepare('SELECT id FROM users WHERE email = ?').bind(email).first<{ id: number }>() : null;
      if (user) {
        // o pedido mais recente ainda válido; cada erro conta uma tentativa
        const last = await db
          .prepare('SELECT token_hash, code_hash, user_id, attempts FROM login_tokens WHERE user_id = ? AND used_at IS NULL AND expires_at > ? ORDER BY created_at DESC LIMIT 1')
          .bind(user.id, ts)
          .first<{ token_hash: string; code_hash: string; user_id: number; attempts: number }>();
        // cada tentativa é reservada no banco ANTES de comparar: pedidos simultâneos não passam de 5 por código
        const vez = last ? await db.prepare('UPDATE login_tokens SET attempts = attempts + 1 WHERE token_hash = ? AND attempts < ?').bind(last.token_hash, LOGIN_MAX_ATTEMPTS).run() : null;
        if (last && vez?.meta.changes && last.code_hash === (await sha256(`${user.id}:${code}`))) row = { ...last, attempts: 0 };
      }
    }
    if (!row || row.attempts >= LOGIN_MAX_ATTEMPTS) {
      await loginRateLimited(env, `app-codigo:${ip}`, now, true);
      return err(400, 'Link ou código inválido ou vencido. Peça um novo para entrar.');
    }
    const used = await db.prepare('UPDATE login_tokens SET used_at = ? WHERE token_hash = ? AND used_at IS NULL').bind(ts, row.token_hash).run();
    if (!used.meta.changes) return err(400, 'Este link já foi usado. Peça um novo para entrar.');
    const session = await createSession(db, row.user_id, now, deviceLabel(req));
    return json({ ok: true }, 200, { 'set-cookie': sessionCookie(session) });
  }

  // aceitar convite: cria a conta e já entra
  if (path === '/api/app/convite/aceitar' && method === 'POST') {
    if (body?.termos !== true) return err(400, 'Para criar a conta, marque que leu e concorda com o aviso acima.');
    const token = String(body?.token ?? '');
    const inv = token.length >= 20
      ? await db
          .prepare('SELECT id, email FROM invites WHERE token_hash = ? AND accepted_at IS NULL AND expires_at > ?')
          .bind(await sha256(token), now.toISOString())
          .first<{ id: number; email: string }>()
      : null;
    const ts = now.toISOString();
    // reserva o convite de uma vez só: dois cliques ao mesmo tempo não criam duas sessões nem dois e-mails
    const reservado = inv ? await db.prepare('UPDATE invites SET accepted_at = ? WHERE id = ? AND accepted_at IS NULL').bind(ts, inv.id).run() : null;
    if (!inv || !reservado?.meta.changes) return err(400, 'Este convite não vale mais (já foi usado ou passou de 7 dias). Responda ao e-mail do convite para pedir outro.');
    try {
      await db.prepare('INSERT OR IGNORE INTO users (email, created_at, invite_id) VALUES (?, ?, ?)').bind(inv.email, ts, inv.id).run();
      const user = (await db.prepare('SELECT id FROM users WHERE email = ?').bind(inv.email).first<{ id: number }>())!;
      await db.prepare('UPDATE invites SET user_id = ? WHERE id = ?').bind(user.id, inv.id).run();
      await grantConsent(db, user.id, 'termos', now);
      if (body?.novidades === true) await grantConsent(db, user.id, 'novidades', now);
      await audit(env, now, `usuario:${user.id}`, 'conta.criada', `usuario:${user.id}`, `convite:${inv.id}`);
      await sendWelcome(env, deps, inv.email);
      const session = await createSession(db, user.id, now, deviceLabel(req));
      return json({ ok: true }, 200, { 'set-cookie': sessionCookie(session) });
    } catch (e) {
      // deu errado depois de reservar: o convite volta a valer para a pessoa tentar de novo
      await db.prepare('UPDATE invites SET accepted_at = NULL, user_id = NULL WHERE id = ?').bind(inv.id).run();
      throw e;
    }
  }

  // indicação: ver de quem é o convite e aceitar (cria a conta, se precisar, e copia a viagem)
  if ((path === '/api/app/junto/info' || path === '/api/app/junto/aceitar') && method === 'POST') {
    const token = String(body?.token ?? '');
    const inv = token.length >= 20
      ? await db
          .prepare(
            `SELECT t.*, i.id AS invite_id, i.email AS invite_email, i.inviter_user_id, u.email AS inviter_email
             FROM trip_invites i JOIN users u ON u.id = i.inviter_user_id JOIN trips t ON t.id = i.trip_id
             WHERE i.token_hash = ? AND i.accepted_at IS NULL AND i.expires_at > ?`,
          )
          .bind(await sha256(token), now.toISOString())
          .first<any>()
      : null;
    if (!inv) return err(400, 'Este convite não vale mais (já foi usado, passou de 7 dias ou a viagem foi apagada).');
    if (path === '/api/app/junto/info') return json({ de: inv.inviter_email, viagem: tripSummary(inv) });
    if (body?.termos !== true) return err(400, 'Para aceitar, marque que leu e concorda com o aviso acima.');
    const ts = now.toISOString();
    const reservado = await db.prepare('UPDATE trip_invites SET accepted_at = ? WHERE id = ? AND accepted_at IS NULL').bind(ts, inv.invite_id).run();
    if (!reservado.meta.changes) return err(400, 'Este convite não vale mais (já foi usado, passou de 7 dias ou a viagem foi apagada).');
    try {
      const novo = await db.prepare('INSERT OR IGNORE INTO users (email, created_at) VALUES (?, ?)').bind(inv.invite_email, ts).run();
      const user = (await db.prepare('SELECT id FROM users WHERE email = ?').bind(inv.invite_email).first<{ id: number }>())!;
      if (novo.meta.changes) await sendWelcome(env, deps, inv.invite_email);
      await grantConsent(db, user.id, 'termos', now);
      if (body?.novidades === true) await grantConsent(db, user.id, 'novidades', now);
      // copia a viagem (mesma rota, mês, dias e grupo), se a pessoa ainda tiver espaço
      const ativas = await db.prepare("SELECT COUNT(*) AS n FROM trips WHERE user_id = ? AND status = 'ativa'").bind(user.id).first<{ n: number }>();
      let newTripId: number | null = null;
      if ((ativas?.n ?? 0) < MAX_ACTIVE_TRIPS) {
        const r = await db
          .prepare(
            `INSERT INTO trips (user_id, target_key, origin, destination, month, day_from, day_to, adults, children, infants, direct_only, max_per_pax, baseline_per_pax, created_at, updated_at)
             VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
          )
          .bind(user.id, inv.target_key, inv.origin, inv.destination, inv.month, inv.day_from, inv.day_to, inv.adults, inv.children, inv.infants, inv.direct_only, inv.max_per_pax, null, ts, ts)
          .run();
        newTripId = Number(r.meta.last_row_id);
        // ponto de partida: o menor preço atual, se o alvo já tem preço
        const { results: prices } = await db.prepare('SELECT depart_date, price_per_pax FROM target_prices WHERE target_key = ?').bind(inv.target_key).all<{ depart_date: string; price_per_pax: number }>();
        const copia = (await db.prepare('SELECT * FROM trips WHERE id = ?').bind(newTripId).first<TripRow>())!;
        const best = bestForTrip(copia, prices, localDate(now));
        if (best) await db.prepare('UPDATE trips SET baseline_per_pax = ? WHERE id = ?').bind(best.price_per_pax, newTripId).run();
      }
      await db.prepare('UPDATE trip_invites SET invitee_user_id = ?, invitee_trip_id = ? WHERE id = ?').bind(user.id, newTripId, inv.invite_id).run();
      await audit(env, now, `usuario:${user.id}`, 'indicacao.aceita', `usuario:${user.id}`, `de usuario:${inv.inviter_user_id}`);
      const session = await createSession(db, user.id, now, deviceLabel(req));
      return json({ ok: true, viagemCopiada: newTripId !== null }, 200, { 'set-cookie': sessionCookie(session) });
    } catch (e) {
      // deu errado depois de reservar: o convite volta a valer para a pessoa tentar de novo
      await db.prepare('UPDATE trip_invites SET accepted_at = NULL WHERE id = ?').bind(inv.invite_id).run();
      throw e;
    }
  }

  // daqui para baixo, só com sessão
  const me = await currentUser(req, db, now);
  if (!me) return err(401, 'Você saiu da conta. Entre de novo para continuar.');

  if (path.startsWith('/api/app/viagens') || path.startsWith('/api/app/avisos') || path.startsWith('/api/app/push/') || path.startsWith('/api/app/ir/') || path.startsWith('/api/app/cia/')) {
    return handleTripsApi(req, env, deps, me, body);
  }

  if (path === '/api/app/eu' && method === 'GET') {
    const [user, consents, sessions] = await Promise.all([
      db.prepare('SELECT email, created_at FROM users WHERE id = ?').bind(me.id).first<{ email: string; created_at: string }>(),
      db.prepare('SELECT purpose, version, granted_at FROM consents WHERE user_id = ? AND revoked_at IS NULL').bind(me.id).all<{ purpose: string }>(),
      db.prepare('SELECT id_hash, device, last_seen_at, created_at FROM sessions WHERE user_id = ? ORDER BY last_seen_at DESC').bind(me.id).all<{ id_hash: string; device: string; last_seen_at: string; created_at: string }>(),
    ]);
    return json({
      email: user!.email,
      desde: user!.created_at,
      novidades: consents.results.some((c) => c.purpose === 'novidades'),
      avisoEmailDisponivel: avisoEmailLigado(env),
      avisoEmail: consents.results.some((c) => c.purpose === 'aviso_email'),
      aparelhos: sessions.results.map((s) => ({ aparelho: s.device, vistoEm: s.last_seen_at, desde: s.created_at, este: s.id_hash === me.sessionHash })),
    });
  }

  if (path === '/api/app/novidades' && method === 'POST') {
    if (body?.ativo === true) await grantConsent(db, me.id, 'novidades', now);
    else await db.prepare("UPDATE consents SET revoked_at = ? WHERE user_id = ? AND purpose = 'novidades' AND revoked_at IS NULL").bind(now.toISOString(), me.id).run();
    return json({ ok: true, novidades: body?.ativo === true });
  }

  if (path === '/api/app/aviso-email' && method === 'POST') {
    if (!avisoEmailLigado(env)) return err(404, 'Rota não encontrada.');
    await definirAvisoEmail(env, me.id, body?.ativo === true, now, 'sua conta');
    return json({ ok: true, avisoEmail: body?.ativo === true });
  }

  if (path === '/api/app/sair' && method === 'POST') {
    await db.prepare('DELETE FROM sessions WHERE id_hash = ?').bind(me.sessionHash).run();
    return json({ ok: true }, 200, { 'set-cookie': clearCookie() });
  }

  if (path === '/api/app/sair-de-todos' && method === 'POST') {
    await db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(me.id).run();
    return json({ ok: true }, 200, { 'set-cookie': clearCookie() });
  }

  if (path === '/api/app/meus-dados' && method === 'GET') {
    return new Response(JSON.stringify(await exportUserData(db, me.id), null, 2), {
      headers: { 'content-type': 'application/json; charset=utf-8', 'content-disposition': 'attachment; filename="meus-dados-raero.json"', 'cache-control': 'no-store' },
    });
  }

  if (path === '/api/app/excluir-conta' && method === 'POST') {
    if (normalizeEmail(body?.confirmacao) !== me.email) return err(400, 'Para confirmar, digite o seu e-mail exatamente como na conta.');
    await deleteUser(env, me.id, me.email, now);
    return json({ ok: true }, 200, { 'set-cookie': clearCookie() });
  }

  return err(404, 'Rota não encontrada.');
}
