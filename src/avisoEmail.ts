/**
 * Aviso de preço por e-mail (pedido 13 do CEO), para quem prefere e-mail a notificação.
 * DESLIGADO até o CEO aprovar a mudança na política de privacidade: só funciona com AVISO_EMAIL = "1".
 * - A escolha da pessoa é um consentimento próprio (consents, purpose 'aviso_email'), com data e versão.
 * - No máximo 1 e-mail por viagem a cada 12 horas (trips.last_emailed_at).
 * - "Parar de receber" em um clique, sem login: link assinado (HMAC) e List-Unsubscribe de um clique (RFC 8058).
 */
import { audit } from './audit';
import { brevoSender, renderEmail, type EmailSender } from './email';
import type { Env } from './env';
import { logEvent } from './log';

export const AVISO_EMAIL_VERSION = 'aviso-email-v1';
export const EMAIL_INTERVAL_HOURS = 12;
const APP = 'https://app.raero.com.br';

export const avisoEmailLigado = (env: Env) => env.AVISO_EMAIL === '1';

const b64u = (buf: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

async function assinatura(env: Env, userId: number): Promise<string | null> {
  // sem segredo de verdade, não há link de "parar" (senão qualquer um forjaria)
  if (!env.SESSION_SECRET && !env.ADMIN_PASSWORD) return null;
  const segredo = env.SESSION_SECRET || `ra:${env.ADMIN_PASSWORD}`;
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(segredo), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64u(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(`parar-avisos:${userId}`))).slice(0, 32);
}

export async function pararUrl(env: Env, userId: number): Promise<string | null> {
  const t = await assinatura(env, userId);
  return t ? `${APP}/api/app/parar-avisos?u=${userId}&t=${t}` : null;
}

export async function querAvisoEmail(db: D1Database, userId: number): Promise<boolean> {
  return Boolean(await db.prepare("SELECT 1 FROM consents WHERE user_id = ? AND purpose = 'aviso_email' AND revoked_at IS NULL").bind(userId).first());
}

export async function definirAvisoEmail(env: Env, userId: number, ativo: boolean, now: Date, origem: string): Promise<void> {
  const db = env.DB;
  const ja = await querAvisoEmail(db, userId);
  if (ativo && !ja) {
    await db.prepare("INSERT INTO consents (user_id, purpose, version, granted_at) VALUES (?, 'aviso_email', ?, ?)").bind(userId, AVISO_EMAIL_VERSION, now.toISOString()).run();
    await audit(env, now, `usuario:${userId}`, 'aviso_email.ligado', `usuario:${userId}`, origem);
  } else if (!ativo && ja) {
    await db.prepare("UPDATE consents SET revoked_at = ? WHERE user_id = ? AND purpose = 'aviso_email' AND revoked_at IS NULL").bind(now.toISOString(), userId).run();
    await audit(env, now, `usuario:${userId}`, 'aviso_email.desligado', `usuario:${userId}`, origem);
  }
}

const pagina = (titulo: string, corpo: string) =>
  new Response(
    `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${titulo}</title><link rel="stylesheet" href="/app/app.css"></head><body><main class="conteudo"><h1>${titulo}</h1>${corpo}</main></body></html>`,
    { status: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } },
  );

/** GET mostra um botão (robôs que abrem links não desligam nada); POST desliga (também o "um clique" do e-mail). */
export async function handlePararAvisos(req: Request, env: Env, now: Date): Promise<Response> {
  const url = new URL(req.url);
  const u = Number(url.searchParams.get('u'));
  const t = url.searchParams.get('t') ?? '';
  const certo = Number.isInteger(u) && u > 0 ? await assinatura(env, u) : null;
  const valido = certo !== null && t.length === 32 && t === certo;
  if (!valido) return pagina('Link inválido', '<p>Este link não vale. Para parar os avisos por e-mail, entre em app.raero.com.br e desligue em "Sua conta".</p>');
  if (req.method.toUpperCase() === 'POST') {
    await definirAvisoEmail(env, u, false, now, 'link do e-mail');
    return pagina('Pronto', '<p>Você não recebe mais avisos de preço por e-mail. As notificações e o app continuam iguais. Para voltar a receber, ligue de novo em "Sua conta".</p>');
  }
  return pagina(
    'Parar os avisos por e-mail?',
    `<p>Você deixa de receber por e-mail os avisos de queda de preço. O resto da conta continua igual.</p><form method="post" action="/api/app/parar-avisos?u=${u}&amp;t=${t}"><button class="btn primario" type="submit">Parar os avisos por e-mail</button></form>`,
  );
}

/** Depois de um aviso: manda também por e-mail, se a pessoa quis e se já passou o intervalo desta viagem. */
export async function talvezAvisarPorEmail(
  env: Env,
  trip: { id: number; user_id: number; last_emailed_at?: string | null },
  aviso: { title: string; body: string },
  now: Date,
  doFetch: typeof fetch,
  mailer?: EmailSender,
): Promise<boolean> {
  if (!avisoEmailLigado(env)) return false;
  const db = env.DB;
  // o intervalo é lido aqui, do banco: não depende de quem chamou ter trazido a coluna
  const ultimo = (await db.prepare('SELECT last_emailed_at FROM trips WHERE id = ?').bind(trip.id).first<{ last_emailed_at: string | null }>())?.last_emailed_at ?? trip.last_emailed_at ?? null;
  if (ultimo && now.getTime() - Date.parse(ultimo) < EMAIL_INTERVAL_HOURS * 3_600_000) return false;
  if (!(await querAvisoEmail(db, trip.user_id))) return false;
  const user = await db.prepare('SELECT email FROM users WHERE id = ?').bind(trip.user_id).first<{ email: string }>();
  if (!user) return false;
  const parar = await pararUrl(env, trip.user_id);
  if (!parar) {
    logEvent(env, 'aviso_email_sem_segredo', {});
    return false;
  }
  const r = renderEmail({
    previa: aviso.body.slice(0, 110),
    titulo: aviso.title,
    paragrafos: [aviso.body],
    botao: { href: `${APP}/conta#viagem-${trip.id}`, label: 'Ver a viagem no Raero' },
    motivo: `Você recebeu este e-mail porque escolheu receber os avisos de preço por e-mail. Para parar: ${parar}`,
  });
  const res = await (mailer ?? brevoSender(env, doFetch)).send({
    to: user.email,
    subject: aviso.title,
    ...r,
    headers: { 'List-Unsubscribe': `<${parar}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
  });
  if (!res.ok) {
    logEvent(env, 'aviso_email_erro', { msg: res.error });
    return false;
  }
  await db.prepare('UPDATE trips SET last_emailed_at = ? WHERE id = ?').bind(now.toISOString(), trip.id).run();
  return true;
}

// ---------- aviso da mudança na política (03/12/2026), como a política promete ----------

export const AVISO_POLITICA_CHAVE = 'aviso_politica_2026_12_03';

/**
 * Avisa uma vez cada pessoa com conta que a política mudou (aviso de preço por e-mail, opcional).
 * Registro por pessoa em app_state ("<chave>:u:<id>", gravado antes do envio: nunca manda duas vezes).
 * Até 100 por rodada (o limite diário da Brevo grátis é 300); as próximas rodadas continuam até acabar.
 */
export async function avisarMudancaPolitica(env: Env, now: Date, doFetch: typeof fetch, mailer?: EmailSender): Promise<number> {
  if (!avisoEmailLigado(env)) return 0;
  const db = env.DB;
  if (await db.prepare('SELECT 1 FROM app_state WHERE key = ?').bind(AVISO_POLITICA_CHAVE).first()) return 0; // já terminou
  const { results } = await db
    .prepare(`SELECT u.id, u.email FROM users u WHERE NOT EXISTS (SELECT 1 FROM app_state s WHERE s.key = ? || ':u:' || u.id) ORDER BY u.id LIMIT 100`)
    .bind(AVISO_POLITICA_CHAVE)
    .all<{ id: number; email: string }>();
  if (!results.length) {
    await db.prepare('INSERT OR IGNORE INTO app_state (key, value) VALUES (?, ?)').bind(AVISO_POLITICA_CHAVE, now.toISOString()).run();
    await audit(env, now, 'sistema', 'politica.aviso_concluido', null, null);
    return 0;
  }
  const enviar = mailer ?? brevoSender(env, doFetch);
  let ok = 0;
  for (const u of results) {
    const marca = await db.prepare('INSERT OR IGNORE INTO app_state (key, value) VALUES (?, ?)').bind(`${AVISO_POLITICA_CHAVE}:u:${u.id}`, now.toISOString()).run();
    if (!marca.meta.changes) continue; // outra rodada já pegou esta pessoa
    const r = renderEmail({
      previa: 'Agora dá para receber os avisos de queda de preço também por e-mail, se você quiser.',
      titulo: 'Mudamos a política de privacidade',
      paragrafos: [
        'Agora você pode escolher receber por e-mail os avisos de queda de preço das suas viagens, além das notificações. É opcional: nada muda se você não ligar.',
        'Se ligar (em "Sua conta"), mandamos no máximo 1 e-mail por viagem a cada 12 horas, e dá para parar em um clique.',
        'O texto completo está em raero.com.br/privacidade, atualizada em 3 de dezembro de 2026.',
      ],
      botao: { href: `${APP}/conta`, label: 'Abrir Sua conta' },
      motivo: 'Você recebeu este e-mail porque tem conta no Raero e a nossa política promete avisar antes quando muda o uso do seu e-mail.',
    });
    try {
      const res = await enviar.send({ to: u.email, subject: 'Mudamos a política de privacidade do Raero', ...r });
      if (res.ok) ok++;
      else logEvent(env, 'aviso_politica_erro', { msg: res.error });
    } catch (e) {
      logEvent(env, 'aviso_politica_erro', { msg: String(e) });
    }
  }
  await audit(env, now, 'sistema', 'politica.aviso_enviado', null, `${ok} de ${results.length} contas nesta rodada`);
  return ok;
}
