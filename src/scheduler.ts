import { deliverTelegram, dropAlertCandidates, newLowCandidate, priceAlertCandidates, recordAlerts, type AlertCandidate } from './alerts';
import type { SearchConfig, SourceSettings } from './config';
import { acquireLock, ensureSeed, getActiveConfig, getQueryStates, getSourceStates, getUsage, quotaBlockReason, releaseLock, reserveCall, setState, type QueryStateRow } from './db';
import { CONFIRM_SOURCE, SERPAPI_MONTHLY_CEILING } from './confirm';
import type { Env } from './env';
import { logEvent, redact } from './log';
import { deliverPush } from './push';
import { classifyOffer, evaluateCriteria, loadOffersForConfig, upsertOffers, type OfferRow } from './offers';
import { ADAPTERS } from './sources';
import { SourceError, type SourceAdapter, type SourceTask } from './sources/types';
import { addMinutes, inWindow, localTime, minutesBetween } from './time';

export type Trigger = 'cron' | 'manual';

export const BACKOFF_BASE_MIN = 5;
export const BACKOFF_MAX_MIN = 360;
export const CIRCUIT_THRESHOLD = 4;
export const CIRCUIT_OPEN_MIN = 30;
export const AUTH_CIRCUIT_OPEN_MIN = 360;
const MANUAL_MAX_TASKS = 6;

export interface SourceStatus {
  id: string;
  name: string;
  description: string;
  configured: boolean;
  enabled: boolean;
  unsupported: string | null;
  circuitOpenUntil: string | null;
  effectiveIntervalMinutes: number;
  state: 'ok' | 'erro' | 'pausada' | 'sem_credencial' | 'desativada' | 'incompativel' | 'nunca_consultada';
}

/** Intervalo real aplicado a uma fonte: o maior entre o configurado, o mínimo da fonte e o mínimo do adaptador. */
export function effectiveInterval(cfg: SearchConfig, adapter: SourceAdapter, trigger: Trigger): number {
  const s = cfg.monitoring.sources[adapter.id];
  const sourceMin = Math.max(s?.minIntervalMinutes ?? 0, adapter.hardMinIntervalMinutes);
  return trigger === 'manual' ? sourceMin : Math.max(cfg.monitoring.intervalMinutes, sourceMin);
}

export function backoffMinutes(failures: number): number {
  return Math.min(BACKOFF_BASE_MIN * 2 ** Math.max(0, failures - 1), BACKOFF_MAX_MIN);
}

export interface PlannedTask {
  adapter: SourceAdapter;
  task: SourceTask;
  state?: QueryStateRow;
  due: boolean;
  reason: string;
}

/** Decide quais consultas estão vencidas, respeitando cache/intervalo e backoff. Prioriza datas mais próximas. */
export function planDueTasks(
  cfg: SearchConfig,
  adapters: SourceAdapter[],
  states: Map<string, QueryStateRow>,
  now: Date,
  trigger: Trigger,
): PlannedTask[] {
  const planned: PlannedTask[] = [];
  for (const adapter of adapters) {
    const interval = effectiveInterval(cfg, adapter, trigger);
    for (const task of adapter.planTasks(cfg, now)) {
      const state = states.get(`${adapter.id}::${task.key}`);
      let due = true;
      let reason = 'nunca consultada';
      if (state?.next_allowed_at && state.next_allowed_at > now.toISOString()) {
        due = false;
        reason = `aguardando backoff até ${state.next_allowed_at}`;
      } else if (state?.last_success_at && minutesBetween(state.last_success_at, now) < interval) {
        due = false;
        reason = `resultado em cache (consultado há ${Math.round(minutesBetween(state.last_success_at, now))} min; intervalo ${interval} min)`;
      } else if (state?.last_success_at) {
        reason = 'intervalo vencido';
      }
      planned.push({ adapter, task, state, due, reason });
    }
  }
  return planned.sort((a, b) => {
    if (a.due !== b.due) return a.due ? -1 : 1;
    if ((a.task.priority ?? 0) !== (b.task.priority ?? 0)) return (a.task.priority ?? 0) - (b.task.priority ?? 0);
    if (a.task.departDate !== b.task.departDate) return a.task.departDate < b.task.departDate ? -1 : 1;
    const la = a.state?.last_success_at ?? '';
    const lb = b.state?.last_success_at ?? '';
    return la < lb ? -1 : la > lb ? 1 : 0;
  });
}

export interface RunSummary {
  status: 'ok' | 'skipped' | 'locked' | 'partial' | 'error';
  message: string;
  tasksDue: number;
  tasksRun: number;
  offersUpserted: number;
  alertsCreated: number;
  details: { source: string; label: string; outcome: string }[];
}

export interface RunOptions {
  now?: Date;
  fetch?: typeof fetch;
}

/** Uma rodada de monitoramento (cron ou "Pesquisar agora"). Processamento incremental e seguro para repetição. */
export async function runCycle(env: Env, trigger: Trigger, opts: RunOptions = {}): Promise<RunSummary> {
  const now = opts.now ?? new Date();
  const doFetch = opts.fetch ?? fetch;
  const db = env.DB;
  const ts = now.toISOString();
  await ensureSeed(db, now);
  if (trigger === 'cron') await setState(db, 'last_cron_at', ts);

  const summary: RunSummary = { status: 'ok', message: '', tasksDue: 0, tasksRun: 0, offersUpserted: 0, alertsCreated: 0, details: [] };
  const holder = `${trigger}-${ts}-${Math.random().toString(36).slice(2, 8)}`;
  if (!(await acquireLock(db, holder, now))) {
    return { ...summary, status: 'locked', message: 'Outra consulta já está em andamento. Tente novamente em instantes.' };
  }

  const runRes = await db.prepare('INSERT INTO run_log (trigger, started_at, status) VALUES (?, ?, ?)').bind(trigger, ts, 'running').run();
  const runId = Number(runRes.meta.last_row_id);
  try {
    const active = await getActiveConfig(db);
    if (!active) throw new Error('nenhuma configuração ativa');
    const cfg = active.cfg;

    if (trigger === 'cron') {
      if (!cfg.monitoring.enabled) return finish({ ...summary, status: 'skipped', message: 'Monitoramento pausado.' });
      const lt = localTime(now);
      if (!inWindow(lt, cfg.monitoring.windowStart, cfg.monitoring.windowEnd)) {
        return finish({ ...summary, status: 'skipped', message: `Fora do horário de monitoramento (${cfg.monitoring.windowStart}–${cfg.monitoring.windowEnd}).` });
      }
    }

    const sourceStates = await getSourceStates(db);
    const usable: SourceAdapter[] = [];
    for (const a of ADAPTERS) {
      const s = cfg.monitoring.sources[a.id];
      const st = sourceStates.get(a.id);
      if (!s?.enabled) continue;
      // "Pesquisar agora" é para a viagem do usuário; a medição roda só no agendador
      if (trigger === 'manual' && a.background) continue;
      if (!a.isConfigured(env)) continue;
      if (a.unsupportedReason(cfg)) continue;
      if (st?.circuit_open_until && st.circuit_open_until > ts) {
        summary.details.push({ source: a.id, label: '—', outcome: `fonte pausada (circuit breaker) até ${st.circuit_open_until}` });
        continue;
      }
      usable.push(a);
    }
    if (usable.length === 0) {
      return finish({
        ...summary,
        status: 'skipped',
        message: 'Nenhuma fonte automática disponível (sem credenciais, desativadas ou pausadas). Use os links de pesquisa manual.',
      });
    }

    const states = await getQueryStates(db, active.id);
    // datas próximas: se a medição de hora em hora não pode rodar agora (pausada, sem chave, cota da hora ou do dia
    // esgotada), a de 3 h cobre esses meses
    const pertoCfg = cfg.monitoring.sources['pesquisa-perto'];
    const pertoParada =
      pertoCfg?.enabled && (!usable.some((a) => a.id === 'pesquisa-perto') || quotaBlockReason(await getUsage(db, 'pesquisa-perto', now), pertoCfg) !== null);
    const planCfg: SearchConfig = pertoParada
      ? { ...cfg, monitoring: { ...cfg.monitoring, sources: { ...cfg.monitoring.sources, 'pesquisa-perto': { ...cfg.monitoring.sources['pesquisa-perto'], enabled: false } } } }
      : cfg;
    const planned = planDueTasks(planCfg, usable, states, now, trigger);
    const due = planned.filter((p) => p.due);
    summary.tasksDue = due.length;
    const limit = trigger === 'manual' ? MANUAL_MAX_TASKS : cfg.monitoring.maxTasksPerRun;
    if (due.length === 0) {
      return finish({ ...summary, status: 'skipped', message: 'Todas as consultas estão em cache ou aguardando o intervalo mínimo das fontes.' });
    }

    const touched: string[] = [];
    const brokenSources = new Set<string>();
    for (const p of due) {
      if (summary.tasksRun >= limit) break;
      if (brokenSources.has(p.adapter.id)) continue;
      const settings = cfg.monitoring.sources[p.adapter.id];
      // SerpApi: o teto do mês é somado com a conferência dos avisos (plano grátis de 250)
      const serpCheia = p.adapter.id === 'serpapi' && (await getUsage(db, 'serpapi', now)).month + (await getUsage(db, CONFIRM_SOURCE, now)).month >= SERPAPI_MONTHLY_CEILING;
      const blocked = serpCheia ? `teto mensal da SerpApi somado com a conferência (${SERPAPI_MONTHLY_CEILING})` : await reserveCall(db, p.adapter.id, settings, now);
      if (blocked) {
        summary.details.push({ source: p.adapter.id, label: p.task.label, outcome: `não consultado: ${blocked}` });
        await saveQueryState(db, active.id, p, { status: 'skipped_quota', error: blocked, now });
        continue;
      }
      summary.tasksRun++;
      const outcome = await runTask(env, db, cfg, active.id, p, settings, now, doFetch, sourceStates.get(p.adapter.id)?.meta);
      summary.details.push({ source: p.adapter.id, label: p.task.label, outcome: outcome.message });
      if (outcome.ok) {
        summary.offersUpserted += outcome.keys.length;
        touched.push(...outcome.keys);
      } else {
        summary.status = 'partial';
        // não insiste numa fonte com erro na mesma rodada; o backoff decide quando tentar de novo
        brokenSources.add(p.adapter.id);
      }
    }

    // ---------- alertas ----------
    const cands: AlertCandidate[] = [];
    if (touched.length) {
      const offers = await loadOffersByKeys(db, touched);
      const validity = (s: string) => cfg.monitoring.sources[s]?.validityMinutes ?? 60;
      cands.push(...priceAlertCandidates(offers, cfg, now, validity));
      cands.push(...(await dropAlertCandidates(db, offers, cfg, now)));
      const best = await bestCurrentOffer(db, cfg, active.id, now);
      const low = await newLowCandidate(db, active.id, best, cfg, now);
      if (low) cands.unshift(low);
    }
    cands.push(...(await healthAlertCandidates(db, cfg, active.id, usable, now)));
    const created = await recordAlerts(db, active.id, cands, cfg.alerts.silenceMinutes, now);
    summary.alertsCreated = created.length;
    const tg = await deliverTelegram(env, cfg, created.filter((c) => c.severity !== 'aviso' || c.type === 'source_down'), doFetch, db);
    if (tg.error) summary.details.push({ source: 'telegram', label: '—', outcome: tg.error });
    const push = await deliverPush(env, cfg, created.filter((c) => c.severity !== 'aviso' || c.type === 'source_down'), doFetch, db, now);
    if (push.error) summary.details.push({ source: 'push', label: '—', outcome: push.error });

    if (trigger === 'manual' || summary.tasksRun > 0) await setState(db, 'last_run_at', ts);
    summary.message =
      summary.tasksRun === 0
        ? 'Nenhuma consulta executada (limites de cota).'
        : `${summary.tasksRun} consulta(s) executada(s), ${summary.offersUpserted} oferta(s) atualizada(s).`;
    return finish(summary);
  } catch (e) {
    const msg = redact(`erro na rodada: ${(e as Error).message}`, env);
    logEvent(env, 'run_error', { msg });
    return finish({ ...summary, status: 'error', message: msg });
  } finally {
    await releaseLock(db, holder);
  }

  async function finish(s: RunSummary): Promise<RunSummary> {
    await db
      .prepare('UPDATE run_log SET finished_at = ?, status = ?, tasks_due = ?, tasks_run = ?, offers_upserted = ?, alerts_created = ?, message = ? WHERE id = ?')
      .bind(new Date().toISOString(), s.status, s.tasksDue, s.tasksRun, s.offersUpserted, s.alertsCreated, redact(s.message, env), runId)
      .run();
    await db.prepare('DELETE FROM run_log WHERE id < ?').bind(runId - 2000).run();
    logEvent(env, 'run', { trigger, status: s.status, run: s.tasksRun, offers: s.offersUpserted, alerts: s.alertsCreated });
    return s;
  }
}

async function runTask(
  env: Env,
  db: D1Database,
  cfg: SearchConfig,
  configId: number,
  p: PlannedTask,
  settings: SourceSettings,
  now: Date,
  doFetch: typeof fetch,
  metaJson: string | undefined,
): Promise<{ ok: boolean; keys: string[]; message: string }> {
  const ts = now.toISOString();
  let meta: Record<string, unknown> = {};
  try {
    meta = JSON.parse(metaJson ?? '{}');
  } catch {
    meta = {};
  }
  const metaBefore = JSON.stringify(meta);
  try {
    const result = await p.adapter.fetchTask(p.task, {
      env,
      cfg,
      now,
      fetch: doFetch,
      meta,
      reserveExtraCall: async () => (await reserveCall(db, p.adapter.id, settings, now)) === null,
    });
    const upserts = await upsertOffers(db, p.adapter.id, p.task.key, cfg, result.offers, now);
    await saveQueryState(db, configId, p, { status: upserts.length ? 'ok' : 'empty', count: upserts.length, now, note: result.note });
    const metaAfter = JSON.stringify(meta);
    await db
      .prepare(
        `UPDATE sources SET consecutive_failures = 0, circuit_open_until = NULL, last_attempt_at = ?, last_success_at = ?, last_error = NULL${metaAfter !== metaBefore ? ', meta = ?' : ''} WHERE id = ?`,
      )
      .bind(...(metaAfter !== metaBefore ? [ts, ts, metaAfter, p.adapter.id] : [ts, ts, p.adapter.id]))
      .run();
    return { ok: true, keys: upserts.map((u) => u.offerKey), message: upserts.length ? `${upserts.length} oferta(s)` : 'sem resultados nas datas/aeroportos' };
  } catch (e) {
    const err = e instanceof SourceError ? e : new SourceError((e as Error)?.message ?? 'erro desconhecido', 'temporary');
    const message = redact(err.message, env);
    await saveQueryState(db, configId, p, { status: 'error', error: message, now });
    const src = await db.prepare('SELECT consecutive_failures FROM sources WHERE id = ?').bind(p.adapter.id).first<{ consecutive_failures: number }>();
    const failures = (src?.consecutive_failures ?? 0) + 1;
    let openUntil: string | null = null;
    if (err.kind === 'auth' || err.kind === 'config') openUntil = addMinutes(now, AUTH_CIRCUIT_OPEN_MIN).toISOString();
    else if (err.kind === 'rate_limit') openUntil = addMinutes(now, 60).toISOString();
    else if (failures >= CIRCUIT_THRESHOLD) openUntil = addMinutes(now, CIRCUIT_OPEN_MIN).toISOString();
    await db
      .prepare('UPDATE sources SET consecutive_failures = ?, circuit_open_until = COALESCE(?, circuit_open_until), last_attempt_at = ?, last_error = ? WHERE id = ?')
      .bind(failures, openUntil, ts, message, p.adapter.id)
      .run();
    logEvent(env, 'source_error', { source: p.adapter.id, kind: err.kind, message });
    return { ok: false, keys: [], message: `falhou: ${message}` };
  }
}

async function saveQueryState(
  db: D1Database,
  configId: number,
  p: PlannedTask,
  r: { status: 'ok' | 'empty' | 'error' | 'skipped_quota'; count?: number; error?: string; note?: string; now: Date },
) {
  const ts = r.now.toISOString();
  const success = r.status === 'ok' || r.status === 'empty';
  const failures = r.status === 'error' ? (p.state?.consecutive_failures ?? 0) + 1 : success ? 0 : p.state?.consecutive_failures ?? 0;
  const nextAllowed = r.status === 'error' ? addMinutes(r.now, backoffMinutes(failures)).toISOString() : success ? null : p.state?.next_allowed_at ?? null;
  await db
    .prepare(
      `INSERT INTO query_state (config_id, source, task_key, label, depart_date, last_attempt_at, last_success_at, next_allowed_at, consecutive_failures, last_status, last_result_count, last_error)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?)
       ON CONFLICT(config_id, source, task_key) DO UPDATE SET
         label = excluded.label, depart_date = excluded.depart_date,
         last_attempt_at = CASE WHEN excluded.last_status = 'skipped_quota' THEN query_state.last_attempt_at ELSE excluded.last_attempt_at END,
         last_success_at = COALESCE(excluded.last_success_at, query_state.last_success_at),
         next_allowed_at = excluded.next_allowed_at, consecutive_failures = excluded.consecutive_failures,
         last_status = excluded.last_status, last_result_count = COALESCE(excluded.last_result_count, query_state.last_result_count),
         last_error = excluded.last_error`,
    )
    .bind(
      configId,
      p.adapter.id,
      p.task.key,
      p.task.label,
      p.task.departDate,
      r.status === 'skipped_quota' ? null : ts,
      success ? ts : null,
      nextAllowed,
      failures,
      r.status,
      success ? r.count ?? 0 : null,
      r.error ?? (r.note ? r.note.slice(0, 300) : null),
    )
    .run();
}

/** Melhor oferta atual por pessoa: dentro dos critérios e não desatualizada. */
export async function bestCurrentOffer(db: D1Database, cfg: SearchConfig, configId: number, now: Date): Promise<OfferRow | null> {
  const [offers, states] = await Promise.all([loadOffersForConfig(db, cfg), getQueryStates(db, configId)]);
  let best: OfferRow | null = null;
  for (const o of offers) {
    const validity = cfg.monitoring.sources[o.source]?.validityMinutes ?? 60;
    const st = classifyOffer(o, now, validity, o.task_key ? states.get(`${o.source}::${o.task_key}`)?.last_success_at : null);
    if (st.status === 'DESATUALIZADO' || !evaluateCriteria(o, cfg).matches) continue;
    if (!best || o.price_per_pax < best.price_per_pax) best = o;
  }
  return best;
}

async function loadOffersByKeys(db: D1Database, keys: string[]): Promise<OfferRow[]> {
  const out: OfferRow[] = [];
  for (let i = 0; i < keys.length; i += 80) {
    const chunk = keys.slice(i, i + 80);
    const { results } = await db.prepare(`SELECT * FROM offers WHERE offer_key IN (${chunk.map(() => '?').join(',')})`).bind(...chunk).all<OfferRow>();
    out.push(...results);
  }
  return out;
}

/** Alertas de fonte fora do ar e de resultados desatualizados. */
async function healthAlertCandidates(db: D1Database, cfg: SearchConfig, configId: number, usable: SourceAdapter[], now: Date): Promise<AlertCandidate[]> {
  const out: AlertCandidate[] = [];
  const ts = now.toISOString();
  const states = await getSourceStates(db);
  if (cfg.alerts.onSourceDown) {
    for (const [id, s] of states) {
      if (!cfg.monitoring.sources[id]?.enabled) continue;
      if (s.circuit_open_until && s.circuit_open_until > ts) {
        out.push({
          type: 'source_down',
          severity: 'aviso',
          dedupKey: `source_down:${id}`,
          title: `Fonte com falha: ${s.name}`,
          message: `${s.last_error ?? 'falhas consecutivas'}. Consultas pausadas até ${s.circuit_open_until}.`,
        });
      }
    }
  }
  if (cfg.alerts.onStale && cfg.monitoring.enabled) {
    const qs = await getQueryStates(db, configId);
    for (const a of usable.filter((x) => !x.background)) {
      const expected = effectiveInterval(cfg, a, 'cron');
      const tasks = a.planTasks(cfg, now);
      const late = tasks.filter((t) => {
        const st = qs.get(`${a.id}::${t.key}`);
        return st?.last_success_at && minutesBetween(st.last_success_at, now) > expected * 3 + 30;
      });
      if (late.length) {
        out.push({
          type: 'stale',
          severity: 'aviso',
          dedupKey: `stale:${a.id}`,
          title: `Resultados desatualizados: ${a.name}`,
          message: `${late.length} consulta(s) sem atualização há mais de ${expected * 3 + 30} min (ex.: ${late[0].label}).`,
        });
      }
    }
  }
  return out;
}

/** Estado de cada fonte para o painel. */
export async function sourceStatuses(env: Env, cfg: SearchConfig, now: Date): Promise<SourceStatus[]> {
  const states = await getSourceStates(env.DB);
  const ts = now.toISOString();
  return ADAPTERS.map((a) => {
    const s = states.get(a.id);
    const settings = cfg.monitoring.sources[a.id];
    const configured = a.isConfigured(env);
    const unsupported = a.unsupportedReason(cfg);
    let state: SourceStatus['state'];
    if (!settings?.enabled) state = 'desativada';
    else if (!configured) state = 'sem_credencial';
    else if (unsupported) state = 'incompativel';
    else if (s?.circuit_open_until && s.circuit_open_until > ts) state = 'pausada';
    else if (!s?.last_attempt_at) state = 'nunca_consultada';
    else if (s.consecutive_failures > 0) state = 'erro';
    else state = 'ok';
    return {
      id: a.id,
      name: a.name,
      description: a.description,
      configured,
      enabled: !!settings?.enabled,
      unsupported,
      circuitOpenUntil: s?.circuit_open_until ?? null,
      effectiveIntervalMinutes: effectiveInterval(cfg, a, 'cron'),
      state,
    };
  });
}
