/**
 * API do admin (admin.raero.com.br): só métricas e operação. Ver docs/arquitetura/0001 e 0002.
 * Quem entra: e-mail confirmado pelo Cloudflare Access e cadastrado em admin_users
 * (ou, enquanto o Access não estiver configurado no Worker, a sessão da senha do painel).
 */
import { createInvite, deleteUser } from './accounts';
import { audit } from './audit';
import { brevoSender, emailConfigured, inviteEmail, loginEmail, tripInviteEmail, verifyEmail, welcomeEmail } from './email';
import { handleMesaAdmin } from './mesa';
import { verifySession } from './auth';
import { ensureSeed, getActiveConfig, getState, getUsage } from './db';
import type { Env } from './env';
import { lerEvolucao } from './evolucao';
import { CONFIRM_LIMITS, CONFIRM_SOURCE } from './confirm';
import { AEROPORTOS_FONTE, AEROPORTOS_LIMITES } from './sources/research';
import { loadSeries, median, phase0Metrics, resultRate, dropDurations, type Series } from './metrics';
import { flexResultRate, horaBoaAccuracy, horizonteDias } from './metrics-flex';
import { sourceStatuses } from './scheduler';
import { ADAPTERS } from './sources';
import { minutesBetween } from './time';

/** Meta do plano de negócio: seguir forte para a Alfa se a taxa de resultado ficar em 15% ou mais. */
export const PHASE0_GOAL = 0.15;
const DAY = 86_400_000;

export type AdminRole = 'dono' | 'leitura';
export interface AdminIdentity {
  email: string;
  role: AdminRole;
  via: 'access' | 'senha';
}

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
const err = (status: number, error: string) => json({ error }, status);

/** Quem está pedindo. `actor` só existe quando o Worker já conferiu o token do Access. */
export async function adminIdentity(req: Request, env: Env, now: Date, actor: string | undefined): Promise<AdminIdentity | null> {
  if (actor) {
    const email = actor.toLowerCase();
    const row = await env.DB.prepare('SELECT role FROM admin_users WHERE email = ?').bind(email).first<{ role: AdminRole }>();
    if (row) return { email, role: row.role, via: 'access' };
    const owner = env.ADMIN_OWNER_EMAIL?.trim().toLowerCase();
    if (owner && email === owner) {
      await env.DB.prepare('INSERT OR IGNORE INTO admin_users (email, role, created_at, created_by) VALUES (?, ?, ?, ?)').bind(email, 'dono', now.toISOString(), 'ADMIN_OWNER_EMAIL').run();
      await audit(env, now, email, 'admin.dono_cadastrado', `admin:${email}`);
      return { email, role: 'dono', via: 'access' };
    }
    return null;
  }
  // sem Access no Worker (antes do AUD ser cadastrado, ou no `wrangler dev`): vale a senha do painel
  if (env.ACCESS_AUD_ADMIN && env.ACCESS_TEAM_DOMAIN) return null;
  if (await verifySession(env, req.headers.get('cookie'), now)) return { email: 'senha do painel', role: 'dono', via: 'senha' };
  return null;
}

export async function handleAdmin(req: Request, env: Env, now: Date, actor: string | undefined, doFetch: typeof fetch = fetch): Promise<Response> {
  const url = new URL(req.url);
  const path = url.pathname.replace(/\/+$/, '');
  const method = req.method.toUpperCase();
  const who = await adminIdentity(req, env, now, actor);
  if (!who) return err(actor ? 403 : 401, actor ? 'Este e-mail não tem permissão para o admin.' : 'Não autenticado.');
  if (method !== 'GET' && req.headers.get('x-radar') !== '1') return err(403, 'Requisição recusada.');
  await ensureSeed(env.DB, now);
  const db = env.DB;

  if (path.startsWith('/api/admin/mesa/')) return handleMesaAdmin(req, env, now, who, path, method);
  if (path === '/api/admin/me') return json({ email: who.email, role: who.role, via: who.via, accessEnforced: Boolean(env.ACCESS_AUD_ADMIN && env.ACCESS_TEAM_DOMAIN), appReady: Boolean(env.ACCESS_AUD_APP && env.ACCESS_TEAM_DOMAIN) });
  if (path === '/api/admin/visao-geral' && method === 'GET') return json(await overview(env, now));
  if (path === '/api/admin/fase0' && method === 'GET') return json(await phase0Detail(db, now));
  if (path === '/api/admin/lista' && method === 'GET') return json(await waitlistStats(db, now));
  if (path === '/api/admin/cliques' && method === 'GET') return json(await clickStats(db, now));
  if (path === '/api/admin/fontes' && method === 'GET') return json(await sourcesDetail(env, now));
  if (path === '/api/admin/agendador' && method === 'GET') return json(await schedulerDetail(db, now));
  if (path === '/api/admin/auditoria' && method === 'GET') {
    const { results } = await db.prepare('SELECT id, at, actor, action, target, detail FROM audit_log ORDER BY id DESC LIMIT 200').all();
    return json({ entries: results });
  }
  if (path === '/api/admin/campanhas' && method === 'GET') return json(await campaignStats(db));
  if (path === '/api/admin/usuarios' && method === 'GET') return json(await usersDetail(db));
  let um: RegExpExecArray | null;
  if ((um = /^\/api\/admin\/usuarios\/(\d+)\/(desconectar|excluir)$/.exec(path)) && method === 'POST') {
    if (who.role !== 'dono') return err(403, 'Só o dono pode mexer em contas.');
    const id = Number(um[1]);
    const user = await db.prepare('SELECT id, email FROM users WHERE id = ?').bind(id).first<{ id: number; email: string }>();
    if (!user) return err(404, 'Conta não encontrada.');
    if (um[2] === 'desconectar') {
      await db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(id).run();
      await audit(env, now, who.email, 'conta.desconectada_pelo_admin', `usuario:${id}`);
      return json({ ok: true });
    }
    const body = (await req.json().catch(() => ({}))) as { confirmacao?: string };
    if (body?.confirmacao !== 'EXCLUIR') return err(400, 'Para excluir, confirme digitando EXCLUIR.');
    await deleteUser(env, id, user.email, now);
    await audit(env, now, who.email, 'conta.excluida_pelo_admin', `usuario:${id}`);
    return json({ ok: true });
  }
  if (path === '/api/admin/emails/teste' && method === 'POST') {
    if (who.role !== 'dono') return err(403, 'Só o dono pode mandar e-mails de teste.');
    const para = (who.via === 'access' ? who.email : env.ADMIN_OWNER_EMAIL ?? '').trim().toLowerCase();
    if (!para) return err(400, 'Defina ADMIN_OWNER_EMAIL para receber os testes.');
    const recente = await db.prepare("SELECT 1 FROM audit_log WHERE action = 'emails.teste' AND at > ?").bind(new Date(now.getTime() - 10 * 60_000).toISOString()).first();
    if (recente) return err(429, 'Os e-mails de teste já foram enviados há pouco. Espere 10 minutos.');
    const exemplo = 'https://app.raero.com.br/entrar';
    const modelos = [
      loginEmail(`${exemplo}#t=EXEMPLO`, '123456'),
      verifyEmail(`${exemplo}#t=EXEMPLO`, '654321'),
      inviteEmail('https://app.raero.com.br/convite#t=EXEMPLO'),
      welcomeEmail('https://app.raero.com.br/nova-viagem'),
      tripInviteEmail('alguem@exemplo.com', 'Salvador → São Paulo, dezembro de 2026', 'https://app.raero.com.br/junto#t=EXEMPLO'),
    ];
    const mailer = brevoSender(env, doFetch);
    let enviados = 0;
    for (const m of modelos) if ((await mailer.send({ ...m, to: para, subject: `[TESTE] ${m.subject}` })).ok) enviados++;
    await audit(env, now, who.email, 'emails.teste', null, `${enviados} de ${modelos.length}`);
    return json({ ok: enviados > 0, enviados, total: modelos.length, para });
  }
  if (path === '/api/admin/convites' && method === 'GET') return json(await invitesDetail(env, now));
  if (path === '/api/admin/convites' && method === 'POST') {
    if (who.role !== 'dono') return err(403, 'Só o dono pode convidar.');
    const body = (await req.json().catch(() => ({}))) as { waitlistId?: number };
    const r = await createInvite(env, Number(body?.waitlistId), who.email, { now, fetch: doFetch });
    if (!r.ok) return err(400, r.error ?? 'Não foi possível criar o convite.');
    return json({ ok: true, enviado: r.sent, erro: r.error ?? null });
  }
  if (path === '/api/admin/fontes/reativar' && method === 'POST') {
    if (who.role !== 'dono') return err(403, 'Só o dono pode mudar as fontes.');
    const body = (await req.json().catch(() => ({}))) as { source?: string; recalibrate?: boolean };
    const id = String(body?.source ?? '');
    if (!ADAPTERS.some((a) => a.id === id)) return err(404, 'Fonte desconhecida.');
    const sets = body?.recalibrate ? `, meta = '{}'` : '';
    await db.prepare(`UPDATE sources SET consecutive_failures = 0, circuit_open_until = NULL${sets} WHERE id = ?`).bind(id).run();
    await audit(env, now, who.email, body?.recalibrate ? 'fonte.recalibrar' : 'fonte.reativada', `fonte:${id}`);
    return json({ ok: true });
  }
  return err(404, 'Rota não encontrada.');
}

// ---------- Fase 0 ----------

/** Situação de uma taxa diante da meta: só há veredito com janelas fechadas suficientes na faixa que o produto atende (7+ dias). */
export function gateVerdict(rate: { activations: number; rate: number | null }, minActivations = 30): 'acima' | 'abaixo' | 'sem_dados' {
  if (rate.rate === null || rate.activations < minActivations) return 'sem_dados';
  return rate.rate >= PHASE0_GOAL ? 'acima' : 'abaixo';
}

async function phase0Detail(db: D1Database, now: Date) {
  const loaded = await loadSeries(db, now);
  const { series } = loaded;
  const m = await phase0Metrics(db, now, loaded);
  const byRoute = new Map<string, Series[]>();
  for (const s of series) byRoute.set(s.routeKey, [...(byRoute.get(s.routeKey) ?? []), s]);
  const routes = [...byRoute.entries()]
    .map(([route, list]) => {
      const r5 = resultRate(list, now, 5);
      const r10 = resultRate(list, now, 10);
      const d = dropDurations(list, now);
      const points = list.reduce((n, s) => n + s.points.length, 0);
      const last = list.flatMap((s) => s.points.map((p) => p.t)).sort().at(-1) ?? null;
      // menor preço atual entre as datas que ainda não partiram (último ponto de cada série)
      const today = now.toISOString().slice(0, 10);
      const current = list.filter((s) => s.departDate > today && s.points.length).map((s) => s.points.at(-1)!.price);
      return {
        route,
        dates: list.length,
        points,
        lastObservedAt: last,
        currentMinPerPax: current.length ? Math.min(...current) : null,
        // por rota, só a faixa que o produto atende (7+ dias de antecedência)
        rate5: r5.atende,
        rate10: r10.atende,
        dropMedianHours: median(d.finished),
      };
    })
    .sort((a, b) => a.route.localeCompare(b.route));
  return {
    goal: PHASE0_GOAL,
    thresholds: m.thresholds.map((t) => ({ ...t, verdict: gateVerdict(t.atende.closed) })),
    drops: m.drops,
    series: m.series,
    observations: m.observations,
    since: m.since,
    routes,
    // evolução diária das taxas (retratos gravados pelo cron; o admin só lê)
    truncado: loaded.truncado,
    evolucao: await lerEvolucao(db).catch((e) => {
      console.error('evolucao_leitura_falhou', (e as Error).message);
      return [];
    }),
    // as três medidas lado a lado (ADR 0019): data fixa, com flexibilidade e acerto da "hora boa"
    medidas: {
      horizonteDias: horizonteDias(series, now),
      flex: flexResultRate(series, now),
      horaBoa: horaBoaAccuracy(series, now),
    },
  };
}

// ---------- lista de espera ----------

/** "ana.silva@gmail.com" → "a•••@gmail.com" (o admin não precisa ver o e-mail inteiro). */
export function maskEmail(email: string): string {
  const [user, domain] = email.split('@');
  if (!domain) return '•••';
  return `${user.slice(0, 1)}•••@${domain}`;
}

/** Início da semana (segunda-feira, UTC) de uma data ISO, como AAAA-MM-DD. */
export function weekStart(iso: string): string {
  const d = new Date(iso.slice(0, 10) + 'T00:00:00Z');
  const dow = (d.getUTCDay() + 6) % 7;
  return new Date(d.getTime() - dow * DAY).toISOString().slice(0, 10);
}

async function waitlistStats(db: D1Database, now: Date) {
  const { results } = await db
    .prepare(
      `SELECT w.id, w.email, w.route, w.created_at, w.consent_version,
         (SELECT 1 FROM users u WHERE u.email = w.email) AS has_user,
         (SELECT MAX(i.created_at) FROM invites i WHERE i.email = w.email) AS invited_at
       FROM waitlist w ORDER BY w.created_at`,
    )
    .all<{ id: number; email: string; route: string | null; created_at: string; consent_version: string | null; has_user: number | null; invited_at: string | null }>();
  const weeks: { week: string; count: number }[] = [];
  const thisWeek = weekStart(now.toISOString());
  for (let i = 11; i >= 0; i--) weeks.push({ week: new Date(Date.parse(thisWeek) - i * 7 * DAY).toISOString().slice(0, 10), count: 0 });
  const routes = new Map<string, number>();
  for (const r of results) {
    const w = weeks.find((x) => x.week === weekStart(r.created_at));
    if (w) w.count++;
    const route = (r.route ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
    if (route) routes.set(route, (routes.get(route) ?? 0) + 1);
  }
  const since7 = new Date(now.getTime() - 7 * DAY).toISOString();
  return {
    total: results.length,
    last7d: results.filter((r) => r.created_at >= since7).length,
    withRoute: results.filter((r) => r.route).length,
    weeks,
    topRoutes: [...routes.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 15).map(([route, count]) => ({ route, count })),
    recent: results
      .slice(-200)
      .reverse()
      .map((r) => ({ id: r.id, email: maskEmail(r.email), route: r.route, createdAt: r.created_at, consentVersion: r.consent_version, status: r.has_user ? 'conta' : r.invited_at ? 'convidado' : 'esperando' })),
  };
}

// ---------- cliques ----------

async function clickStats(db: D1Database, now: Date) {
  const since30 = new Date(now.getTime() - 30 * DAY).toISOString();
  const [bySource, byPage, perDay, topOffers, totals] = await Promise.all([
    db.prepare('SELECT source, COUNT(*) AS n, SUM(CASE WHEN sub_id IS NOT NULL THEN 1 ELSE 0 END) AS with_sub FROM offer_clicks WHERE created_at >= ? GROUP BY source ORDER BY n DESC').bind(since30).all(),
    db.prepare('SELECT from_page, COUNT(*) AS n FROM offer_clicks WHERE created_at >= ? GROUP BY from_page ORDER BY n DESC').bind(since30).all(),
    db.prepare('SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS n FROM offer_clicks WHERE created_at >= ? GROUP BY day ORDER BY day').bind(since30).all<{ day: string; n: number }>(),
    db
      .prepare(
        `SELECT c.sub_id, c.offer_id, COUNT(*) AS n, MAX(c.created_at) AS last_at, o.origin, o.destination, o.depart_date, o.source
         FROM offer_clicks c LEFT JOIN offers o ON o.id = c.offer_id
         WHERE c.created_at >= ? GROUP BY c.offer_id ORDER BY n DESC, last_at DESC LIMIT 20`,
      )
      .bind(since30)
      .all(),
    db.prepare('SELECT COUNT(*) AS total, SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END) AS last30d FROM offer_clicks').bind(since30).first<{ total: number; last30d: number | null }>(),
  ]);
  // série diária completa (dias sem clique = 0), em dias UTC
  const counts = new Map(perDay.results.map((r) => [r.day, r.n]));
  const days: { day: string; count: number }[] = [];
  for (let i = 29; i >= 0; i--) {
    const day = new Date(now.getTime() - i * DAY).toISOString().slice(0, 10);
    days.push({ day, count: counts.get(day) ?? 0 });
  }
  return {
    total: totals?.total ?? 0,
    last30d: totals?.last30d ?? 0,
    bySource: bySource.results,
    byPage: byPage.results,
    days,
    topOffers: topOffers.results,
    note: 'Vendas e comissões aparecem no painel da Travelpayouts, pelo SubID (o + número da oferta).',
  };
}

// ---------- fontes e agendador ----------

async function sourcesDetail(env: Env, now: Date) {
  const active = await getActiveConfig(env.DB);
  if (!active) return { sources: [] };
  const statuses = await sourceStatuses(env, active.cfg, now);
  const states = new Map(((await env.DB.prepare('SELECT id, last_attempt_at, last_success_at, last_error, consecutive_failures FROM sources').all<any>()).results).map((r) => [r.id, r]));
  const sources = await Promise.all(
    statuses.map(async (s) => ({
      ...s,
      usage: await getUsage(env.DB, s.id, now),
      limits: active.cfg.monitoring.sources[s.id] ?? null,
      lastAttemptAt: states.get(s.id)?.last_attempt_at ?? null,
      lastSuccessAt: states.get(s.id)?.last_success_at ?? null,
      lastError: states.get(s.id)?.last_error ?? null,
      failures: states.get(s.id)?.consecutive_failures ?? 0,
      background: Boolean(ADAPTERS.find((a) => a.id === s.id)?.background),
    })),
  );
  // cotas que não são uma fonte do agendador, mas gastam a mesma API: aparecem para ninguém ser pego de surpresa
  const cotas = await Promise.all(
    [
      { id: CONFIRM_SOURCE, nome: 'Conferência do preço do aviso (SerpApi)', limites: CONFIRM_LIMITS },
      { id: AEROPORTOS_FONTE, nome: 'Medição por aeroporto (ADR 0020, alavanca B; Travelpayouts)', limites: AEROPORTOS_LIMITES },
    ].map(async (c) => ({ ...c, uso: await getUsage(env.DB, c.id, now) })),
  );
  return { sources, cotas };
}

export function schedulerHealth(lastCron: string | null, now: Date): { healthy: boolean; minutesAgo: number | null } {
  const minutesAgo = lastCron ? Math.round(minutesBetween(lastCron, now)) : null;
  return { healthy: minutesAgo !== null && minutesAgo <= 15, minutesAgo };
}

async function schedulerDetail(db: D1Database, now: Date) {
  const lastCron = await getState(db, 'last_cron_at');
  const since24 = new Date(now.getTime() - DAY).toISOString();
  const [runs, day] = await Promise.all([
    db.prepare('SELECT id, trigger, started_at, finished_at, status, tasks_due, tasks_run, offers_upserted, alerts_created, message FROM run_log ORDER BY id DESC LIMIT 50').all(),
    db.prepare('SELECT status, COUNT(*) AS n, SUM(tasks_run) AS tasks FROM run_log WHERE started_at >= ? GROUP BY status').bind(since24).all<{ status: string; n: number; tasks: number }>(),
  ]);
  const targets = await db
    .prepare(
      `SELECT t.key, t.origin, t.destination, t.month, t.direct_only, t.last_success_at, t.last_status, t.last_error, t.last_result_count, t.consecutive_failures,
         (SELECT COUNT(*) FROM trips tr WHERE tr.target_key = t.key AND tr.status = 'ativa') AS people
       FROM targets t ORDER BY people DESC, t.month LIMIT 100`,
    )
    .all();
  return { lastCronAt: lastCron, ...schedulerHealth(lastCron, now), last24h: day.results, runs: runs.results, targets: targets.results };
}

async function overview(env: Env, now: Date) {
  const db = env.DB;
  const since7 = new Date(now.getTime() - 7 * DAY).toISOString();
  const [p0, lastCron, wl, wl7, sources] = await Promise.all([
    phase0Metrics(db, now),
    getState(db, 'last_cron_at'),
    db.prepare('SELECT COUNT(*) AS n FROM waitlist').first<{ n: number }>(),
    db.prepare('SELECT COUNT(*) AS n FROM waitlist WHERE created_at >= ?').bind(since7).first<{ n: number }>(),
    sourcesDetail(env, now),
  ]);
  return {
    goal: PHASE0_GOAL,
    thresholds: p0.thresholds.map((t) => ({ ...t, verdict: gateVerdict(t.atende.closed) })),
    truncado: p0.truncado,
    drops: p0.drops,
    observations: p0.observations,
    since: p0.since,
    waitlist: { total: wl?.n ?? 0, last7d: wl7?.n ?? 0 },
    clicks: p0.clicks,
    app: await appCounts(db),
    scheduler: { lastCronAt: lastCron, ...schedulerHealth(lastCron, now) },
    sources: sources.sources.map((s) => ({ id: s.id, name: s.name, state: s.state })),
  };
}

// ---------- convites ----------

async function invitesDetail(env: Env, now: Date) {
  const db = env.DB;
  const ts = now.toISOString();
  const [rows, users] = await Promise.all([
    db.prepare('SELECT id, email, created_at, created_by, expires_at, sent_at, send_error, accepted_at FROM invites ORDER BY id DESC LIMIT 200').all<any>(),
    db.prepare('SELECT COUNT(*) AS n FROM users').first<{ n: number }>(),
  ]);
  const status = (r: any) => (r.accepted_at ? 'aceito' : r.expires_at < ts ? 'vencido' : r.sent_at ? 'enviado' : 'nao_enviado');
  return {
    emailConfigured: emailConfigured(env),
    users: users?.n ?? 0,
    invites: rows.results.map((r) => ({ id: r.id, email: maskEmail(r.email), createdAt: r.created_at, createdBy: r.created_by, expiresAt: r.expires_at, status: status(r), sendError: r.send_error })),
  };
}

async function appCounts(db: D1Database) {
  const r = await db
    .prepare(
      `SELECT (SELECT COUNT(*) FROM users) AS users,
              (SELECT COUNT(*) FROM trips WHERE status = 'ativa') AS trips,
              (SELECT COUNT(DISTINCT target_key) FROM trips WHERE status = 'ativa') AS targets,
              (SELECT COUNT(*) FROM trip_alerts WHERE tipo = 'queda' AND created_at >= strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-7 days')) AS alerts7d,
              (SELECT COUNT(*) FROM trip_alerts WHERE tipo = 'promo' AND created_at >= strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-7 days')) AS promos7d`,
    )
    .first<{ users: number; trips: number; targets: number; alerts7d: number }>();
  return r ?? { users: 0, trips: 0, targets: 0, alerts7d: 0 };
}

// ---------- usuários ----------

async function usersDetail(db: D1Database) {
  const { results } = await db
    .prepare(
      `SELECT u.id, u.email, u.created_at, u.last_login_at,
         (SELECT COUNT(*) FROM trips t WHERE t.user_id = u.id AND t.status = 'ativa') AS trips,
         (SELECT COUNT(*) FROM push_subscriptions p WHERE p.user_id = u.id) AS devices,
         (SELECT COUNT(*) FROM sessions s WHERE s.user_id = u.id) AS sessions,
         (SELECT COUNT(*) FROM trip_alerts a WHERE a.user_id = u.id) AS alerts
       FROM users u ORDER BY u.id DESC LIMIT 500`,
    )
    .all<any>();
  return { users: results.map((u) => ({ ...u, email: maskEmail(u.email) })) };
}

// ---------- aquisição: campanhas e indicação ----------

/** "Ativou" = tem pelo menos 1 viagem e o aviso no celular ligado (docs/marketing/aquisicao.md). */
export async function campaignStats(db: D1Database) {
  const { results: campanhas } = await db
    .prepare(
      `SELECT COALESCE(w.utm_source, '') AS source, COALESCE(w.utm_medium, '') AS medium, COALESCE(w.utm_campaign, '') AS campaign,
         COUNT(*) AS cadastros,
         SUM(CASE WHEN EXISTS (SELECT 1 FROM invites i WHERE i.email = w.email) THEN 1 ELSE 0 END) AS convidados,
         SUM(CASE WHEN u.id IS NOT NULL THEN 1 ELSE 0 END) AS contas,
         SUM(CASE WHEN u.id IS NOT NULL AND EXISTS (SELECT 1 FROM trips t WHERE t.user_id = u.id)
                   AND EXISTS (SELECT 1 FROM push_subscriptions p WHERE p.user_id = u.id) THEN 1 ELSE 0 END) AS ativados,
         SUM(CASE WHEN u.id IS NOT NULL THEN (SELECT COUNT(*) FROM offer_clicks c WHERE c.user_id = u.id) ELSE 0 END) AS cliques,
         SUM(CASE WHEN w.gclid IS NOT NULL THEN 1 ELSE 0 END) AS com_gclid,
         SUM(CASE WHEN w.fbclid IS NOT NULL THEN 1 ELSE 0 END) AS com_fbclid
       FROM waitlist w LEFT JOIN users u ON u.email = w.email
       GROUP BY source, medium, campaign ORDER BY cadastros DESC LIMIT 100`,
    )
    .all();
  const { results: conteudos } = await db
    .prepare(
      `SELECT COALESCE(utm_campaign, '') AS campaign, utm_content AS content, COUNT(*) AS cadastros
       FROM waitlist WHERE utm_content IS NOT NULL GROUP BY campaign, content ORDER BY cadastros DESC LIMIT 100`,
    )
    .all();
  const indicacao = await db
    .prepare(
      `SELECT COUNT(*) AS enviados,
         SUM(CASE WHEN accepted_at IS NOT NULL THEN 1 ELSE 0 END) AS aceitos,
         SUM(CASE WHEN accepted_at IS NOT NULL AND EXISTS (SELECT 1 FROM push_subscriptions p WHERE p.user_id = trip_invites.invitee_user_id) THEN 1 ELSE 0 END) AS ativados,
         COUNT(DISTINCT inviter_user_id) AS quem_convidou
       FROM trip_invites`,
    )
    .first<{ enviados: number; aceitos: number | null; ativados: number | null; quem_convidou: number }>();
  return {
    campanhas,
    conteudos,
    indicacao: { enviados: indicacao?.enviados ?? 0, aceitos: indicacao?.aceitos ?? 0, ativados: indicacao?.ativados ?? 0, quemConvidou: indicacao?.quem_convidou ?? 0 },
  };
}
