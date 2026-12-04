import { recordAlerts, sendTelegram, telegramConfigured } from './alerts';
import { handleAdmin } from './admin';
import { audit } from './audit';
import { authConfigured, checkPassword, clearSessionCookie, createSessionCookie, loginRateLimited, verifySession } from './auth';
import { ConfigError, DEFAULT_CONFIG_NAME, defaultConfig, paxSignature, upcomingDates, validateConfig, type SearchConfig } from './config';
import {
  activateConfig,
  createConfig,
  ensureSeed,
  getActiveConfig,
  getConfig,
  getQueryStates,
  getState,
  getUsage,
  getVersion,
  listConfigs,
  listVersions,
  saveConfig,
} from './db';
import type { Env } from './env';
import { emReais, fixLegacyAviasalesLink, manualLinks, officialPartnerLink } from './links';
import { phase0Metrics } from './metrics';
import { logEvent, redact } from './log';
import { broadcastPush, getVapid } from './push';
import { classifyOffer, evaluateCriteria, loadOffersForConfig, type OfferRow } from './offers';
import { runCycle, sourceStatuses } from './scheduler';
import { ADAPTERS } from './sources';
import { isValidDate, localDate, minutesBetween } from './time';

const json = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  });

const err = (status: number, message: string, extra: Record<string, unknown> = {}) => json({ error: message, ...extra }, status);

export interface ApiDeps {
  now?: () => Date;
  fetch?: typeof fetch;
  /** Quem está usando o painel: e-mail confirmado pelo Cloudflare Access (ou ausente, só senha). */
  actor?: string;
}

/** Versão do texto de consentimento da lista de espera (public/index.html). Mude ao mudar o texto. */
export const WAITLIST_CONSENT_VERSION = 'lista-v1';

export async function handleApi(req: Request, env: Env, deps: ApiDeps = {}): Promise<Response> {
  const now = deps.now?.() ?? new Date();
  const url = new URL(req.url);
  const path = url.pathname.replace(/\/+$/, '');
  const method = req.method.toUpperCase();
  const secure = url.protocol === 'https:';
  const actor = deps.actor ?? 'senha';
  const log = (action: string, target: string | null = null, detail: string | null = null) => audit(env, now, actor, action, target, detail);

  try {
    if (path === '/api/health') return json({ ok: true, time: now.toISOString() });
    if (path === '/api/lista' && method === 'POST') return joinWaitlist(req, env, now);
    if (path.startsWith('/api/admin/')) return handleAdmin(req, env, now, deps.actor, deps.fetch ?? fetch);

    if (!authConfigured(env)) {
      return err(503, 'Painel bloqueado: defina o secret ADMIN_PASSWORD (mínimo 8 caracteres). Veja o README.');
    }

    if (path === '/api/login' && method === 'POST') {
      const ip = req.headers.get('cf-connecting-ip') ?? 'local';
      if (await loginRateLimited(env, ip, now, false)) return err(429, 'Muitas tentativas. Aguarde 15 minutos.');
      const body = await readJson(req);
      if (await checkPassword(env, String(body?.password ?? ''))) {
        await log('login.ok');
        return json({ ok: true }, 200, { 'set-cookie': await createSessionCookie(env, now, secure) });
      }
      await loginRateLimited(env, ip, now, true);
      await log('login.falhou');
      return err(401, 'Senha incorreta.');
    }
    if (path === '/api/logout' && method === 'POST') return json({ ok: true }, 200, { 'set-cookie': clearSessionCookie(secure) });

    if (!(await verifySession(env, req.headers.get('cookie'), now))) {
      // link aberto em nova aba sem sessão: manda para o login em vez de mostrar JSON
      if (path.startsWith('/api/go/')) return Response.redirect(`${url.origin}/painel/`, 302);
      return err(401, 'Não autenticado.');
    }
    // proteção extra contra CSRF (além de SameSite=Strict)
    if (method !== 'GET' && req.headers.get('x-radar') !== '1') return err(403, 'Requisição recusada.');

    await ensureSeed(env.DB, now);
    const db = env.DB;
    let m: RegExpExecArray | null;

    if (path === '/api/session') return json({ ok: true });
    if (path === '/api/dashboard' && method === 'GET') return json(await dashboard(env, now));

    if (path === '/api/search-now' && method === 'POST') {
      const summary = await runCycle(env, 'manual', { now, fetch: deps.fetch });
      await log('busca.manual', null, summary.status);
      return json(summary, summary.status === 'locked' ? 409 : 200);
    }

    if (path === '/api/monitoring' && method === 'POST') {
      const body = await readJson(req);
      const active = await requireActive(db);
      const cfg = structuredClone(active.cfg);
      cfg.monitoring.enabled = Boolean(body?.enabled);
      await saveConfig(db, active.id, active.name, cfg, cfg.monitoring.enabled ? 'monitoramento retomado' : 'monitoramento pausado', now);
      await log(cfg.monitoring.enabled ? 'monitoramento.retomado' : 'monitoramento.pausado', `config:${active.id}`);
      return json({ ok: true, enabled: cfg.monitoring.enabled });
    }

    if (path === '/api/configs' && method === 'GET') return json({ configs: await listConfigs(db) });
    if (path === '/api/configs' && method === 'POST') {
      const body = await readJson(req);
      const cfg = validateConfig(body?.config ?? defaultConfig(), { now, rejectPastDates: true });
      const id = await createConfig(db, String(body?.name ?? 'Nova configuração'), cfg, now);
      await log('config.criada', `config:${id}`);
      return json({ ok: true, id });
    }

    if ((m = /^\/api\/configs\/(\d+)$/.exec(path))) {
      const id = Number(m[1]);
      const row = await getConfig(db, id);
      if (!row) return err(404, 'Configuração não encontrada.');
      if (method === 'GET') return json({ ...row, defaults: defaultConfig() });
      if (method === 'PUT') {
        const body = await readJson(req);
        const cfg = validateConfig(body?.config, { now, rejectPastDates: true });
        await saveConfig(db, id, String(body?.name ?? row.name), cfg, 'editada no painel', now);
        await log('config.salva', `config:${id}`);
        return json({ ok: true, config: (await getConfig(db, id))! });
      }
    }

    if ((m = /^\/api\/configs\/(\d+)\/(duplicate|activate|versions|restore|dates)$/.exec(path))) {
      const id = Number(m[1]);
      const row = await getConfig(db, id);
      if (!row) return err(404, 'Configuração não encontrada.');
      const action = m[2];
      if (action === 'duplicate' && method === 'POST') {
        const newId = await createConfig(db, `${row.name} (cópia)`.slice(0, 120), row.cfg, now, `duplicada de #${id}`);
        await log('config.duplicada', `config:${newId}`, `de config:${id}`);
        return json({ ok: true, id: newId });
      }
      if (action === 'activate' && method === 'POST') {
        await activateConfig(db, id);
        await log('config.ativada', `config:${id}`);
        return json({ ok: true });
      }
      if (action === 'versions' && method === 'GET') return json({ versions: await listVersions(db, id) });
      if (action === 'restore' && method === 'POST') {
        const body = await readJson(req);
        let restored: { name: string; cfg: SearchConfig } | null;
        if (body?.versionId === 'default') restored = { name: DEFAULT_CONFIG_NAME, cfg: defaultConfig() };
        else restored = await getVersion(db, id, Number(body?.versionId));
        if (!restored) return err(404, 'Versão não encontrada.');
        await saveConfig(db, id, restored.name, restored.cfg, `restaurada (${body?.versionId === 'default' ? 'padrão' : `versão #${body?.versionId}`})`, now);
        await log('config.restaurada', `config:${id}`, String(body?.versionId));
        return json({ ok: true });
      }
      if (action === 'dates' && method === 'POST') {
        const body = await readJson(req);
        const date = String(body?.date ?? '');
        if (!isValidDate(date)) return err(400, 'Data inválida (use AAAA-MM-DD).');
        if (date < localDate(now)) return err(400, 'Essa data já passou.');
        const cfg = structuredClone(row.cfg);
        if (!cfg.trip.dates.includes(date)) cfg.trip.dates.push(date);
        const valid = validateConfig(cfg, { now });
        await saveConfig(db, id, row.name, valid, `data ${date} adicionada`, now);
        await log('config.data_adicionada', `config:${id}`, date);
        return json({ ok: true, dates: valid.trip.dates });
      }
    }

    if ((m = /^\/api\/configs\/(\d+)\/dates\/(\d{4}-\d{2}-\d{2})$/.exec(path)) && method === 'DELETE') {
      const id = Number(m[1]);
      const row = await getConfig(db, id);
      if (!row) return err(404, 'Configuração não encontrada.');
      const cfg = structuredClone(row.cfg);
      cfg.trip.dates = cfg.trip.dates.filter((d) => d !== m![2]);
      const valid = validateConfig(cfg, { now });
      await saveConfig(db, id, row.name, valid, `data ${m[2]} removida`, now);
      await log('config.data_removida', `config:${id}`, m[2]);
      return json({ ok: true, dates: valid.trip.dates });
    }

    if ((m = /^\/api\/offers\/(\d+)\/confirm$/.exec(path)) && method === 'POST') {
      const body = await readJson(req);
      const offer = await db.prepare('SELECT * FROM offers WHERE id = ?').bind(Number(m[1])).first<OfferRow>();
      if (!offer) return err(404, 'Oferta não encontrada.');
      if (body?.undo) {
        await db.prepare('UPDATE offers SET manual_confirmed_at = NULL, manual_confirmed_total = NULL, manual_note = NULL WHERE id = ?').bind(offer.id).run();
        await log('oferta.confirmacao_desfeita', `oferta:${offer.id}`);
        return json({ ok: true });
      }
      const total = Number(body?.total);
      if (!Number.isFinite(total) || total <= 0) return err(400, 'Informe o valor total confirmado no site da companhia/agência.');
      const note = String(body?.note ?? '').slice(0, 300);
      await db
        .prepare('UPDATE offers SET manual_confirmed_at = ?, manual_confirmed_total = ?, manual_note = ? WHERE id = ?')
        .bind(now.toISOString(), total, note, offer.id)
        .run();
      await log('oferta.confirmada', `oferta:${offer.id}`, `total ${total.toFixed(2)}`);
      const active = await requireActive(db);
      if (active.cfg.alerts.onConfirmed) {
        await recordAlerts(
          db,
          active.id,
          [
            {
              type: 'confirmed',
              severity: 'alta',
              dedupKey: `confirmed:${offer.offer_key}:${total}`,
              offerKey: offer.offer_key,
              title: `Oferta confirmada manualmente: total R$ ${total.toFixed(2)}`,
              message: `${offer.origin}→${offer.destination} ${offer.depart_date} ${offer.airline ?? ''}. ${note}`,
            },
          ],
          active.cfg.alerts.silenceMinutes,
          now,
        );
      }
      return json({ ok: true });
    }

    if (path === '/api/alerts/ack' && method === 'POST') {
      const body = await readJson(req);
      if (body?.all) await db.prepare('UPDATE alerts SET acknowledged_at = ? WHERE acknowledged_at IS NULL').bind(now.toISOString()).run();
      else await db.prepare('UPDATE alerts SET acknowledged_at = ? WHERE id = ?').bind(now.toISOString(), Number(body?.id)).run();
      return json({ ok: true });
    }

    if (path === '/api/history' && method === 'GET') {
      const fareKey = url.searchParams.get('fare_key');
      if (!fareKey) return err(400, 'fare_key obrigatório');
      const { results } = await db
        .prepare(
          `SELECT observed_at, MIN(price_per_pax) AS price_per_pax, MIN(price_total) AS price_total, currency
           FROM price_history WHERE fare_key = ? GROUP BY observed_at ORDER BY observed_at LIMIT 2000`,
        )
        .bind(fareKey)
        .all();
      return json({ fareKey, points: results });
    }

    if (path === '/api/sources/reset' && method === 'POST') {
      const body = await readJson(req);
      const id = String(body?.source ?? '');
      if (!ADAPTERS.some((a) => a.id === id)) return err(404, 'Fonte desconhecida.');
      const sets = body?.recalibrate ? `, meta = '{}'` : '';
      await db.prepare(`UPDATE sources SET consecutive_failures = 0, circuit_open_until = NULL${sets} WHERE id = ?`).bind(id).run();
      await log(body?.recalibrate ? 'fonte.recalibrar' : 'fonte.reativada', `fonte:${id}`);
      return json({ ok: true });
    }

    if (path === '/api/push/key' && method === 'GET') return json({ publicKey: (await getVapid(env, db)).publicKey });

    if (path === '/api/push/subscribe' && method === 'POST') {
      const body = await readJson(req);
      const s = body?.subscription;
      const endpoint = String(s?.endpoint ?? '');
      const p256dh = String(s?.keys?.p256dh ?? '');
      const auth = String(s?.keys?.auth ?? '');
      if (!/^https:\/\//.test(endpoint) || !p256dh || !auth) return err(400, 'Assinatura de notificação inválida.');
      await db
        .prepare(
          `INSERT INTO push_subscriptions (endpoint, p256dh, auth, user_agent, created_at) VALUES (?, ?, ?, ?, ?)
           ON CONFLICT(endpoint) DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth, user_agent = excluded.user_agent, last_error = NULL, user_id = NULL`,
        )
        .bind(endpoint, p256dh, auth, (req.headers.get('user-agent') ?? '').slice(0, 200), now.toISOString())
        .run();
      await log('push.aparelho_inscrito');
      // o "subject" VAPID é o endereço do próprio painel
      await db.prepare('INSERT INTO app_state (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind('push_subject', url.origin).run();
      return json({ ok: true });
    }

    if (path === '/api/push/unsubscribe' && method === 'POST') {
      const body = await readJson(req);
      await db.prepare('DELETE FROM push_subscriptions WHERE endpoint = ?').bind(String(body?.endpoint ?? '')).run();
      await log('push.aparelho_removido');
      return json({ ok: true });
    }

    if (path === '/api/push/test' && method === 'POST') {
      const r = await broadcastPush(env, db, { title: 'Raero', body: 'Teste: as notificações estão funcionando neste aparelho.', url: '/painel/#alertas', tag: 'radar-teste' }, deps.fetch ?? fetch, now);
      if (!r.sent && !r.failed) {
        return err(400, r.removed ? 'A inscrição deste aparelho expirou. Toque em "Ativar notificações" novamente.' : 'Nenhum aparelho com notificações ativadas.');
      }
      return r.sent ? json({ ok: true, sent: r.sent, failed: r.failed }) : err(502, `Falha ao enviar (${r.error ?? 'erro desconhecido'}).`);
    }

    if (path === '/api/alerts/test-telegram' && method === 'POST') {
      if (!telegramConfigured(env)) return err(400, 'Telegram não configurado: cadastre os secrets TELEGRAM_BOT_TOKEN e TELEGRAM_CHAT_ID (veja o README).');
      const e = await sendTelegram(env, 'Raero\nTeste de notificação: o Telegram está funcionando.', deps.fetch ?? fetch);
      return e ? err(502, e) : json({ ok: true });
    }

    if ((m = /^\/api\/go\/(\d+)$/.exec(path)) && method === 'GET') {
      const offer = await db.prepare('SELECT id, offer_key, source, deep_link FROM offers WHERE id = ?').bind(Number(m[1])).first<{ id: number; offer_key: string; source: string; deep_link: string | null }>();
      if (!offer?.deep_link || !/^https:\/\//.test(offer.deep_link)) return Response.redirect(`${url.origin}/painel/#ofertas`, 302);
      const subId = `o${offer.id}`;
      // links antigos gravados antes de 03/12/2026 abriam a página inicial: converte na hora
      const { url: target, via } = await officialPartnerLink(env, deps.fetch ?? fetch, emReais(fixLegacyAviasalesLink(offer.deep_link)), subId);
      if (via === 'direto' && env.TRAVELPAYOUTS_TRS && /aviasales\.com/.test(target)) logEvent(env, 'link_oficial_indisponivel', { subId });
      const from = ['ofertas', 'alertas', 'painel'].includes(url.searchParams.get('from') ?? '') ? url.searchParams.get('from')! : 'outro';
      await db
        .prepare('INSERT INTO offer_clicks (offer_id, offer_key, source, sub_id, from_page, created_at, via) VALUES (?,?,?,?,?,?,?)')
        .bind(offer.id, offer.offer_key, offer.source, target === offer.deep_link ? null : subId, from, now.toISOString(), via)
        .run();
      return new Response(null, { status: 302, headers: { location: target, 'cache-control': 'no-store' } });
    }

    if (path === '/api/metrics' && method === 'GET') return json(await phase0Metrics(db, now));

    if (path === '/api/runs' && method === 'GET') {
      const { results } = await db.prepare('SELECT * FROM run_log ORDER BY id DESC LIMIT 50').all();
      return json({ runs: results });
    }

    return err(404, 'Rota não encontrada.');
  } catch (e) {
    if (e instanceof ConfigError) return err(400, 'Configuração inválida.', { details: e.errors });
    return err(500, redact(`Erro interno: ${(e as Error).message}`, env));
  }
}

async function readJson(req: Request): Promise<any> {
  try {
    return await req.json();
  } catch {
    return {};
  }
}

async function requireActive(db: D1Database) {
  const a = await getActiveConfig(db);
  if (!a) throw new Error('nenhuma configuração ativa');
  return a;
}

export async function dashboard(env: Env, now: Date) {
  const db = env.DB;
  const active = await requireActive(db);
  const cfg = active.cfg;
  const ts = now.toISOString();
  const [offers, queryStates, sources, alertsRes, runsRes, lastCron, lastRun] = await Promise.all([
    loadOffersForConfig(db, cfg),
    getQueryStates(db, active.id),
    sourceStatuses(env, cfg, now),
    db.prepare('SELECT a.*, o.id AS offer_id, o.deep_link AS offer_link FROM alerts a LEFT JOIN offers o ON o.offer_key = a.offer_key ORDER BY a.id DESC LIMIT 60').all(),
    db.prepare('SELECT * FROM run_log ORDER BY id DESC LIMIT 12').all(),
    getState(db, 'last_cron_at'),
    getState(db, 'last_run_at'),
  ]);

  const taskSuccess = new Map<string, string | null>();
  for (const q of queryStates.values()) taskSuccess.set(`${q.source}::${q.task_key}`, q.last_success_at);

  const decorated = offers.map((o) => {
    const validity = cfg.monitoring.sources[o.source]?.validityMinutes ?? 60;
    const st = classifyOffer(o, now, validity, o.task_key ? taskSuccess.get(`${o.source}::${o.task_key}`) : null);
    return { ...o, status: st.status, statusReason: st.reason, criteria: evaluateCriteria(o, cfg) };
  });

  const fresh = decorated.filter((o) => o.status !== 'DESATUALIZADO');
  const best = (list: typeof decorated) => list.reduce<(typeof decorated)[number] | null>((b, o) => (!b || o.price_per_pax < b.price_per_pax ? o : b), null);
  const matching = fresh.filter((o) => o.criteria.matches);

  // cobertura: cada consulta planejada e seu estado (INDISPONÍVEL quando falhou ou não trouxe resultado)
  const coverage = [];
  for (const a of ADAPTERS.filter((x) => !x.background)) {
    for (const t of a.planTasks(cfg, now)) {
      const q = queryStates.get(`${a.id}::${t.key}`);
      coverage.push({
        source: a.id,
        label: t.label,
        departDate: t.departDate,
        lastStatus: q?.last_status ?? null,
        lastAttemptAt: q?.last_attempt_at ?? null,
        lastSuccessAt: q?.last_success_at ?? null,
        nextAllowedAt: q?.next_allowed_at ?? null,
        resultCount: q?.last_result_count ?? null,
        note: q?.last_error ?? null,
        availability: !q?.last_status ? 'NAO_CONSULTADA' : q.last_status === 'error' || q.last_status === 'empty' ? 'INDISPONIVEL' : q.last_status === 'skipped_quota' ? 'LIMITE' : 'OK',
      });
    }
  }

  const usage = await Promise.all(ADAPTERS.map(async (a) => ({ id: a.id, ...(await getUsage(db, a.id, now)) })));
  const lastSuccess = [...queryStates.values()].filter((q) => !ADAPTERS.find((a) => a.id === q.source)?.background).map((q) => q.last_success_at).filter(Boolean).sort().pop() ?? null;

  // próxima consulta: próxima batida do cron (a cada 5 min) em que alguma consulta estará vencida
  let nextRunAt: string | null = null;
  const working = sources.filter((s) => ['ok', 'nunca_consultada', 'erro'].includes(s.state) && !ADAPTERS.find((a) => a.id === s.id)?.background);
  if (cfg.monitoring.enabled && working.length) {
    let earliest = Infinity;
    for (const s of working) {
      const a = ADAPTERS.find((x) => x.id === s.id)!;
      for (const t of a.planTasks(cfg, now)) {
        const q = queryStates.get(`${a.id}::${t.key}`);
        let dueAt = q?.last_success_at ? new Date(q.last_success_at).getTime() + s.effectiveIntervalMinutes * 60_000 : now.getTime();
        if (q?.next_allowed_at) dueAt = Math.max(dueAt, new Date(q.next_allowed_at).getTime());
        earliest = Math.min(earliest, dueAt);
      }
    }
    if (Number.isFinite(earliest)) {
      const tick = 5 * 60_000;
      nextRunAt = new Date(Math.ceil(Math.max(earliest, now.getTime()) / tick) * tick).toISOString();
    }
  }

  const cronAge = lastCron ? minutesBetween(lastCron, now) : null;
  const schedulerHealthy = cronAge !== null && cronAge <= 15;
  const upcoming = upcomingDates(cfg, now);
  const links = [];
  for (const date of upcoming) for (const dest of cfg.trip.destinations) links.push({ date, origin: cfg.trip.origin, destination: dest, links: manualLinks(cfg, cfg.trip.origin, dest, date, env.TRAVELPAYOUTS_MARKER) });

  return {
    now: ts,
    config: { id: active.id, name: active.name, cfg, updatedAt: active.updatedAt, paxSignature: paxSignature(cfg) },
    configs: await listConfigs(db),
    pastDates: cfg.trip.dates.filter((d) => !upcoming.includes(d)),
    summary: {
      bestOverall: best(fresh),
      bestMatching: best(matching),
      bestConfirmed: best(fresh.filter((o) => o.status === 'CONFIRMADO')),
      bestIndicative: best(fresh.filter((o) => o.status === 'INDICATIVO')),
      offersCount: fresh.length,
      matchingCount: matching.length,
      staleCount: decorated.length - fresh.length,
      lastSuccessAt: lastSuccess,
      lastRunAt: lastRun,
      nextRunAt,
      sourcesOk: sources.filter((s) => s.state === 'ok').length,
      sourcesError: sources.filter((s) => s.state === 'erro' || s.state === 'pausada').length,
      sourcesAutomated: working.length,
      monitoringEnabled: cfg.monitoring.enabled,
      scheduler: {
        lastCronAt: lastCron,
        healthy: schedulerHealthy,
        message: !cfg.monitoring.enabled
          ? 'Monitoramento pausado.'
          : working.length === 0
            ? 'Nenhuma fonte automática ativa — o monitoramento não está consultando preços.'
            : schedulerHealthy
              ? `Agendador ativo (última execução há ${Math.round(cronAge!)} min).`
              : lastCron
                ? `ATENÇÃO: o agendador não executa há ${Math.round(cronAge!)} min. Os preços NÃO estão sendo atualizados automaticamente.`
                : 'O agendador ainda não executou. Após um deploy, a primeira execução ocorre em até 5 minutos (localmente, só via /__scheduled).',
      },
    },
    offers: decorated.slice(0, 400),
    coverage,
    sources: sources.map((s) => ({ ...s, usage: usage.find((u) => u.id === s.id), limits: cfg.monitoring.sources[s.id] })),
    alerts: alertsRes.results,
    unreadAlerts: (alertsRes.results as any[]).filter((a) => !a.acknowledged_at).length,
    telegramConfigured: telegramConfigured(env),
    pushDevices: ((await db.prepare('SELECT COUNT(*) AS n FROM push_subscriptions WHERE user_id IS NULL').first<{ n: number }>())?.n ?? 0),
    runs: runsRes.results,
    manualLinks: links,
  };
}

/** Parâmetros de campanha aceitos, já limpos: texto curto, só caracteres comuns de URL. Nada além disso é guardado. */
export function campaignFrom(raw: unknown): Record<'utm_source' | 'utm_medium' | 'utm_campaign' | 'utm_content' | 'gclid' | 'fbclid', string | null> {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const utm = (k: string) => {
    const v = String(o[k] ?? '').trim().toLowerCase().replace(/[^a-z0-9._~+-]/g, '').slice(0, 80);
    return v || null;
  };
  const clid = (k: string) => {
    const v = String(o[k] ?? '').trim();
    return /^[A-Za-z0-9_-]{8,200}$/.test(v) ? v : null;
  };
  return { utm_source: utm('utm_source'), utm_medium: utm('utm_medium'), utm_campaign: utm('utm_campaign'), utm_content: utm('utm_content'), gclid: clid('gclid'), fbclid: clid('fbclid') };
}

const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,24}$/i;

/** Lista de espera da página pública. Sem sessão; limitada por IP; nunca diz se o e-mail já estava na lista. */
async function joinWaitlist(req: Request, env: Env, now: Date): Promise<Response> {
  if (!(req.headers.get('content-type') ?? '').includes('application/json')) return err(415, 'Envie os dados como JSON.');
  const ip = req.headers.get('cf-connecting-ip') ?? 'local';
  if (await loginRateLimited(env, `lista:${ip}`, now, false)) return err(429, 'Muitas tentativas seguidas. Tente de novo daqui a 15 minutos.');
  await loginRateLimited(env, `lista:${ip}`, now, true);
  const body = await readJson(req);
  // campo escondido que só robô preenche: finge sucesso e não grava
  if (String(body?.site ?? '').trim()) return json({ ok: true });
  const email = String(body?.email ?? '').trim().toLowerCase();
  if (email.length > 254 || !EMAIL_RE.test(email)) return err(400, 'Confira o e-mail: ele parece incompleto.');
  if (body?.consent !== true) return err(400, 'Para entrar na lista, marque que concorda em receber o aviso por e-mail.');
  const route = String(body?.route ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 80) || null;
  await ensureSeed(env.DB, now);
  const ts = now.toISOString();
  const c = campaignFrom(body?.campanha);
  await env.DB.prepare(
    `INSERT OR IGNORE INTO waitlist (email, route, created_at, consent_version, consent_at, utm_source, utm_medium, utm_campaign, utm_content, gclid, fbclid)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(email, route, ts, WAITLIST_CONSENT_VERSION, ts, c.utm_source, c.utm_medium, c.utm_campaign, c.utm_content, c.gclid, c.fbclid)
    .run();
  // identificador de clique de anúncio só vale para medir conversão por 90 dias; depois disso, sai
  await env.DB.prepare('UPDATE waitlist SET gclid = NULL, fbclid = NULL WHERE (gclid IS NOT NULL OR fbclid IS NOT NULL) AND created_at < ?')
    .bind(new Date(now.getTime() - 90 * 86_400_000).toISOString())
    .run();
  return json({ ok: true });
}
