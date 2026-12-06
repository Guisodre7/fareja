/**
 * Consultas compartilhadas por alvo (ADR 0006): uma consulta por origem + destino + mês + "só direto",
 * não importa quantas pessoas acompanham. Depois de cada consulta, cada viagem ligada ao alvo é
 * avaliada separadamente e, se o preço caiu, a pessoa recebe um aviso (no app e por push).
 *
 * Fonte: Travelpayouts Data API (preço de 1 adulto em cache: sempre INDICATIVO). Nada é inventado:
 * sem resposta da fonte, não há preço nem aviso.
 */
import { numeroDaFonte } from './sources/travelpayouts';
import { confirmPrice, ondeEsta, type ConfirmResult } from './confirm';
import { detectarPromo, promoLigada, type Promo } from './promo';
import { talvezAvisarPorEmail } from './avisoEmail';
import type { SourceSettings } from './config';
import { acquireLock, releaseLock, reserveCall } from './db';
import type { Env } from './env';
import { fetchJson } from './http';
import { logEvent, redact } from './log';
import { shortCity } from './places';
import { getVapid, pushSubject, sendPush, type PushSubscriptionRow } from './push';
import { SourceError } from './sources/types';
import { addMinutes, localDate } from './time';

const ENDPOINT = 'https://api.travelpayouts.com/aviasales/v3/prices_for_dates';
export const TARGET_SOURCE = 'alvos';
/** Intervalo entre consultas iguais: os preços da fonte vêm de cache, consultar mais seria desperdício. */
export const TARGET_INTERVAL_MIN = 60;
/** Quantos alvos por batida do cron (cabe nos limites do plano grátis: CPU e chamadas externas). */
export const TARGETS_PER_RUN = 4;
/** Limites próprios dos alvos, separados dos do painel pessoal (a Travelpayouts indica 600 por minuto). */
export const TARGET_LIMITS: SourceSettings = { enabled: true, minIntervalMinutes: TARGET_INTERVAL_MIN, maxPerHour: 60, maxPerDay: 1000, maxPerMonth: 25000, validityMinutes: 180 };
/** Queda mínima, em relação ao último aviso (ou ao início), para avisar de novo. */
export const DROP_PCT = 5;
/** Intervalo mínimo entre dois avisos da mesma viagem. */
export const SILENCE_HOURS = 6;

export function targetKey(origin: string, destination: string, month: string, directOnly: boolean): string {
  return `tp|${origin}|${destination}|${month}|${directOnly ? 'direct' : 'any'}`;
}

export interface DatePrice {
  date: string;
  price: number;
  airline: string | null;
  departTime: string | null;
  stops: number | null;
  durationMin: number | null;
  /** Caminho do bilhete na Aviasales, como a Data API manda (ex.: /search/SSA0912SAO1?t=...). */
  link: string | null;
}

/** Menor preço por data de partida (a partir de hoje), com os detalhes do voo mais barato. */
export function minByDate(body: any, today: string): DatePrice[] {
  if (!body || body.success === false || !Array.isArray(body.data)) throw new SourceError('formato de resposta inesperado', 'bad_response');
  const out = new Map<string, DatePrice>();
  for (const row of body.data) {
    const price = Number(row?.price);
    const at = typeof row?.departure_at === 'string' ? row.departure_at : '';
    const date = at.slice(0, 10);
    if (!Number.isFinite(price) || price <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date < today) continue;
    const cur = out.get(date);
    if (cur && cur.price <= price) continue;
    // só número de verdade: null vira "não informado", nunca "0 escalas" (direto) nem "0 minutos"
    const dur = numeroDaFonte(row.duration_to) ?? numeroDaFonte(row.duration);
    out.set(date, {
      date,
      price,
      airline: row.airline ? String(row.airline).slice(0, 8) : null,
      departTime: /T(\d{2}:\d{2})/.exec(at)?.[1] ?? null,
      stops: numeroDaFonte(row.transfers),
      durationMin: dur,
      link: typeof row.link === 'string' && /^\/search\//.test(row.link) ? row.link.slice(0, 600) : null,
    });
  }
  return [...out.values()].sort((a, b) => a.date.localeCompare(b.date));
}

export interface TripRow {
  id: number;
  user_id: number;
  target_key: string;
  origin: string;
  destination: string;
  month: string;
  day_from: number | null;
  day_to: number | null;
  adults: number;
  children: number;
  infants: number;
  direct_only: number;
  max_per_pax: number | null;
  status: string;
  baseline_per_pax: number | null;
  last_notified_per_pax: number | null;
  last_notified_at: string | null;
}

export const payingPax = (t: Pick<TripRow, 'adults' | 'children'>) => Math.max(1, t.adults + t.children);

/** Datas da viagem que ainda contam (dentro da faixa de dias e de hoje em diante). */
export function tripAccepts(t: Pick<TripRow, 'month' | 'day_from' | 'day_to'>, date: string, today: string): boolean {
  if (!date.startsWith(t.month) || date < today) return false;
  const day = Number(date.slice(8, 10));
  return (t.day_from === null || day >= t.day_from) && (t.day_to === null || day <= t.day_to);
}

export function bestForTrip(t: TripRow, prices: { depart_date: string; price_per_pax: number }[], today: string) {
  let best: { depart_date: string; price_per_pax: number } | null = null;
  for (const p of prices) if (tripAccepts(t, p.depart_date, today) && (!best || p.price_per_pax < best.price_per_pax)) best = p;
  return best;
}

const brl = (v: number) => `R$ ${new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 }).format(v)}`;
const dataCurta = (d: string) => new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', day: '2-digit', month: 'short' }).format(new Date(`${d}T12:00:00Z`)).replace('.', '').replace(' de ', '/');

/** Decide se a viagem merece um aviso agora. Nunca avisa sem preço medido. */
export function decideAlert(t: TripRow, best: { depart_date: string; price_per_pax: number } | null, now: Date): { title: string; body: string } | null {
  if (!best || t.status !== 'ativa' || t.baseline_per_pax === null) return null;
  const price = best.price_per_pax;
  if (t.max_per_pax !== null && price > t.max_per_pax) return null;
  if (t.last_notified_at && now.getTime() - Date.parse(t.last_notified_at) < SILENCE_HOURS * 3_600_000) return null;
  const ref = t.last_notified_per_pax ?? t.baseline_per_pax;
  const caiu = price <= ref * (1 - DROP_PCT / 100);
  const primeiraVezAbaixoDoLimite = t.max_per_pax !== null && t.last_notified_per_pax === null && price <= t.max_per_pax;
  if (!caiu && !primeiraVezAbaixoDoLimite) return null;
  const n = payingPax(t);
  const title = `${shortCity(t.origin)} → ${shortCity(t.destination)}, ${dataCurta(best.depart_date)}: ${brl(price)}`;
  const partes: string[] = [];
  partes.push(n > 1 ? `${brl(price * n)} para ${n} pessoas (estimativa).` : 'Por pessoa, só ida.');
  const queda = Math.round((1 - price / t.baseline_per_pax) * 100);
  if (queda >= 1) partes.push(`Caiu ${queda}% desde que você começou a acompanhar.`);
  else if (t.max_per_pax !== null) partes.push(`Abaixo do seu limite de ${brl(t.max_per_pax)} por pessoa.`);
  partes.push('Preço indicativo: confira no site antes de pagar.');
  return { title, body: partes.join(' ') };
}

// ---------- a rodada ----------

export interface TargetRunSummary {
  status: 'ok' | 'skipped' | 'locked' | 'partial';
  targets: number;
  alerts: number;
  pushed: number;
}

export async function runTargets(env: Env, now: Date, doFetch: typeof fetch): Promise<TargetRunSummary> {
  const db = env.DB;
  const empty: TargetRunSummary = { status: 'skipped', targets: 0, alerts: 0, pushed: 0 };
  if (!env.TRAVELPAYOUTS_TOKEN) return empty;
  const ts = now.toISOString();
  const today = localDate(now);
  const thisMonth = today.slice(0, 7);
  // alvos com viagem ativa, vencidos, sem espera de erro; mais gente e mês mais próximo primeiro
  const { results: due } = await db
    .prepare(
      `SELECT t.key, t.origin, t.destination, t.month, t.direct_only, t.consecutive_failures, COUNT(tr.id) AS people
       FROM targets t JOIN trips tr ON tr.target_key = t.key AND tr.status = 'ativa'
       WHERE t.month >= ? AND (t.next_allowed_at IS NULL OR t.next_allowed_at <= ?)
         AND (t.last_success_at IS NULL OR t.last_success_at <= ?)
       GROUP BY t.key ORDER BY people DESC, t.month, COALESCE(t.last_success_at, '') LIMIT ?`,
    )
    .bind(thisMonth, ts, addMinutes(now, -TARGET_INTERVAL_MIN).toISOString(), TARGETS_PER_RUN)
    .all<{ key: string; origin: string; destination: string; month: string; direct_only: number; consecutive_failures: number; people: number }>();
  if (due.length === 0) return empty;

  const holder = `alvos-${ts}-${Math.random().toString(36).slice(2, 8)}`;
  if (!(await acquireLock(db, holder, now, 4, 'lock_alvos'))) return { ...empty, status: 'locked' };
  const summary: TargetRunSummary = { status: 'ok', targets: 0, alerts: 0, pushed: 0 };
  try {
    for (const t of due) {
      const blocked = await reserveCall(db, TARGET_SOURCE, TARGET_LIMITS, now);
      if (blocked) break;
      summary.targets++;
      let prices: DatePrice[];
      try {
        const qs = new URLSearchParams({ origin: t.origin, destination: t.destination, departure_at: t.month, one_way: 'true', direct: String(Boolean(t.direct_only)), currency: 'brl', market: 'br', sorting: 'price', unique: 'false', limit: '1000', page: '1' });
        prices = minByDate(await fetchJson(doFetch, `${env.DEV_UPSTREAM_URL ? `${env.DEV_UPSTREAM_URL}/tp` : ENDPOINT}?${qs}`, { headers: { 'X-Access-Token': env.TRAVELPAYOUTS_TOKEN ?? '', Accept: 'application/json' } }), today);
      } catch (e) {
        const msg = redact((e as Error).message, env);
        const failures = t.consecutive_failures + 1;
        await db
          .prepare("UPDATE targets SET last_attempt_at = ?, consecutive_failures = ?, next_allowed_at = ?, last_status = 'error', last_error = ? WHERE key = ?")
          .bind(ts, failures, addMinutes(now, Math.min(5 * 2 ** (failures - 1), 360)).toISOString(), msg, t.key)
          .run();
        summary.status = 'partial';
        logEvent(env, 'target_error', { target: t.key, msg });
        continue;
      }
      // histórico: grava só as datas cujo menor preço mudou (ou apareceu) desde a consulta anterior
      const { results: antes } = await db.prepare('SELECT depart_date, price_per_pax FROM target_prices WHERE target_key = ?').bind(t.key).all<{ depart_date: string; price_per_pax: number }>();
      const anterior = new Map(antes.map((r) => [r.depart_date, r.price_per_pax]));
      // estado atual do alvo: troca as datas do mês pelas da resposta (datas que sumiram deixam de valer)
      const stmts: D1PreparedStatement[] = [db.prepare('DELETE FROM target_prices WHERE target_key = ?').bind(t.key)];
      for (const p of prices) {
        const prev = anterior.get(p.date);
        if (prev === undefined || Math.abs(prev - p.price) >= 0.01) {
          stmts.push(db.prepare('INSERT INTO target_price_history (target_key, depart_date, observed_at, price_per_pax) VALUES (?, ?, ?, ?)').bind(t.key, p.date, ts, p.price));
        }
      }
      for (const p of prices) {
        stmts.push(
          db
            .prepare('INSERT INTO target_prices (target_key, depart_date, price_per_pax, airline, depart_time, stops, duration_min, observed_at, link) VALUES (?,?,?,?,?,?,?,?,?)')
            .bind(t.key, p.date, p.price, p.airline, p.departTime, p.stops, p.durationMin, ts, p.link),
        );
      }
      stmts.push(
        db
          .prepare("UPDATE targets SET last_attempt_at = ?, last_success_at = ?, consecutive_failures = 0, next_allowed_at = NULL, last_status = ?, last_error = NULL, last_result_count = ? WHERE key = ?")
          .bind(ts, ts, prices.length ? 'ok' : 'empty', prices.length, t.key),
      );
      for (let i = 0; i < stmts.length; i += 80) await db.batch(stmts.slice(i, i + 80));
      // de propósito, NÃO grava na série da Fase 0: consultas de hora em hora mudariam a metodologia da medição (ADR 0006)
      try {
        const r = await evaluateTrips(env, t.key, now, doFetch);
        summary.alerts += r.alerts;
        summary.pushed += r.pushed;
      } catch (e) {
        logEvent(env, 'avaliar_alvo_erro', { alvo: t.key, msg: redact((e as Error).message, env) });
      }
    }
  } finally {
    await releaseLock(db, holder, 'lock_alvos');
  }
  logEvent(env, 'targets_run', { ...summary });
  return summary;
}

/** Avalia cada viagem ativa do alvo: define o ponto de partida, cria avisos e manda push para a pessoa. */
export async function evaluateTrips(env: Env, key: string, now: Date, doFetch: typeof fetch): Promise<{ alerts: number; pushed: number }> {
  const db = env.DB;
  const ts = now.toISOString();
  const today = localDate(now);
  const [{ results: trips }, { results: prices }] = await Promise.all([
    db.prepare("SELECT * FROM trips WHERE target_key = ? AND status = 'ativa'").bind(key).all<TripRow>(),
    db.prepare('SELECT depart_date, price_per_pax FROM target_prices WHERE target_key = ?').bind(key).all<{ depart_date: string; price_per_pax: number }>(),
  ]);
  let alerts = 0;
  let pushed = 0;
  // a mesma conferência (data e preço) serve para todas as viagens do alvo: não gasta a cota da SerpApi de novo
  const conferencias = new Map<string, Promise<ConfirmResult>>();
  // promoção fora da janela (ADR 0021): preço de cada data 24 h atrás, só se a função estiver ligada
  const promoAtiva = env.PROMO_FORA_JANELA === '1';
  let antes = new Map<string, number>();
  if (promoAtiva && trips.length) {
    const { results: hist } = await db
      // só preço visto entre 48 h e 24 h atrás: data que sumiu e voltou (o histórico não grava o sumiço) não "caiu"
      .prepare('SELECT depart_date, price_per_pax FROM target_price_history WHERE target_key = ? AND observed_at <= ? AND observed_at >= ? ORDER BY observed_at')
      .bind(key, new Date(now.getTime() - 86_400_000).toISOString(), new Date(now.getTime() - 2 * 86_400_000).toISOString())
      .all<{ depart_date: string; price_per_pax: number }>();
    antes = new Map(hist.map((h) => [h.depart_date, h.price_per_pax]));
  }
  for (const t of trips) {
    try {
      if (promoAtiva && promoLigada(t, env)) {
        // erro na promoção não impede o aviso normal desta viagem
        try {
          const r = await avisarPromo(env, t, key, prices, antes, now, doFetch, conferencias);
          alerts += r.alerts;
          pushed += r.pushed;
        } catch (e) {
          logEvent(env, 'promo_erro', { viagem: t.id, msg: redact((e as Error).message, env) });
        }
      }
      const best = bestForTrip(t, prices, today);
      if (!best) continue;
      if (t.baseline_per_pax === null) {
        // primeira medição desta viagem: é o ponto de partida, não é aviso
        await db.prepare('UPDATE trips SET baseline_per_pax = ?, updated_at = ? WHERE id = ?').bind(best.price_per_pax, ts, t.id).run();
        continue;
      }
      const a = decideAlert(t, best, now);
      if (!a) continue;
      // prova do preço + conferência em tempo real (dentro da cota grátis) antes de avisar
      const visto = await db
        .prepare('SELECT observed_at, link, airline FROM target_prices WHERE target_key = ? AND depart_date = ?')
        .bind(key, best.depart_date)
        .first<{ observed_at: string; link: string | null; airline: string | null }>();
      const chave = `${best.depart_date}|${best.price_per_pax}`;
      if (!conferencias.has(chave)) {
        const p = confirmPrice(env, t.origin, t.destination, best.depart_date, best.price_per_pax, now, doFetch);
        // se falhar, a próxima viagem tenta de novo (não herda o erro)
        p.catch(() => conferencias.delete(chave));
        conferencias.set(chave, p);
      }
      const conf = await conferencias.get(chave)!;
      const prova = await db
        .prepare(
          `INSERT INTO price_proofs (target_key, depart_date, fonte, preco_por_pessoa, visto_em, link, companhia, conferencia, conferido_em, google_menor, google_menor_cia, google_br, google_br_cia, google_link, created_at)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        )
        .bind(key, best.depart_date, 'Aviasales (Travelpayouts)', best.price_per_pax, visto?.observed_at ?? ts, visto?.link ?? null, visto?.airline ?? null, conf.conferencia, conf.conferidoEm, conf.googleMenor, conf.googleMenorCia, conf.googleBr, conf.googleBrCia, conf.googleLink, ts)
        .run();
      a.body = `${a.body} ${ondeEsta(conf, best.price_per_pax)}`;
      const ins = await db
        .prepare('INSERT INTO trip_alerts (trip_id, user_id, created_at, title, body, depart_date, price_per_pax, proof_id) VALUES (?,?,?,?,?,?,?,?)')
        .bind(t.id, t.user_id, ts, a.title, a.body, best.depart_date, best.price_per_pax, Number(prova.meta.last_row_id))
        .run();
      await db.prepare('UPDATE trips SET last_notified_per_pax = ?, last_notified_at = ? WHERE id = ?').bind(best.price_per_pax, ts, t.id).run();
      alerts++;
      const sent = await pushToUser(env, t.user_id, { title: a.title, body: a.body, url: `/conta#viagem-${t.id}`, tag: `viagem-${t.id}` }, doFetch, now);
      if (sent > 0) {
        pushed += sent;
        await db.prepare('UPDATE trip_alerts SET pushed = 1 WHERE id = ?').bind(Number(ins.meta.last_row_id)).run();
      }
      // também por e-mail, se a pessoa escolheu (desligado até o sim do CEO; no máximo 1 por viagem a cada 12 h)
      await talvezAvisarPorEmail(env, t as TripRow & { last_emailed_at?: string | null }, a, now, doFetch).catch((e) => logEvent(env, 'aviso_email_erro', { msg: String(e) }));
    } catch (e) {
      // uma viagem com problema não impede o aviso das outras
      logEvent(env, 'aviso_viagem_erro', { viagem: t.id, msg: redact((e as Error).message, env) });
    }
  }
  return { alerts, pushed };
}

/** Texto do aviso de promoção (ADR 0021; voz do DESIGN.md: sem urgência). */
export function textoPromo(t: TripRow, p: Promo): { title: string; body: string } {
  const dias = t.day_from !== null && t.day_to !== null ? (t.day_from === t.day_to ? `dia ${t.day_from}` : `dias ${t.day_from} a ${t.day_to}`) : t.day_from !== null ? `a partir do dia ${t.day_from}` : `até o dia ${t.day_to}`;
  const n = payingPax(t);
  const economia = Math.round((p.menorDaJanela - p.porPessoa) * n);
  return {
    title: `Fora das suas datas: ${shortCity(t.origin)} → ${shortCity(t.destination)}, ${dataCurta(p.data)}: ${brl(p.porPessoa)}`,
    body: `Bem abaixo do que você está acompanhando (${dias}: a partir de ${brl(p.menorDaJanela)}${n > 1 ? `; ${brl(economia)} a menos para ${n} pessoas` : ''}). Se der para mudar a data, vale olhar. Preço indicativo: confira no site antes de pagar.`,
  };
}

/** Promoção fora da janela desta viagem: prova, conferência (mesma cota e cache dos avisos), aviso e push. */
async function avisarPromo(
  env: Env,
  t: TripRow,
  key: string,
  prices: { depart_date: string; price_per_pax: number }[],
  antes: Map<string, number>,
  now: Date,
  doFetch: typeof fetch,
  conferencias: Map<string, Promise<ConfirmResult>>,
): Promise<{ alerts: number; pushed: number }> {
  const db = env.DB;
  const ts = now.toISOString();
  const { results: avisadas } = await db.prepare("SELECT depart_date FROM trip_alerts WHERE trip_id = ? AND tipo = 'promo'").bind(t.id).all<{ depart_date: string }>();
  const p = detectarPromo(t as TripRow & { promo_fora?: number | null; last_promo_at?: string | null }, prices, antes, localDate(now), now, new Set(avisadas.map((a) => a.depart_date)));
  if (!p) return { alerts: 0, pushed: 0 };
  const visto = await db.prepare('SELECT observed_at, link, airline FROM target_prices WHERE target_key = ? AND depart_date = ?').bind(key, p.data).first<{ observed_at: string; link: string | null; airline: string | null }>();
  const chave = `${p.data}|${p.porPessoa}`;
  if (!conferencias.has(chave)) {
    const c = confirmPrice(env, t.origin, t.destination, p.data, p.porPessoa, now, doFetch);
    c.catch(() => conferencias.delete(chave));
    conferencias.set(chave, c);
  }
  const conf = await conferencias.get(chave)!;
  const prova = await db
    .prepare(
      `INSERT INTO price_proofs (target_key, depart_date, fonte, preco_por_pessoa, visto_em, link, companhia, conferencia, conferido_em, google_menor, google_menor_cia, google_br, google_br_cia, google_link, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    )
    .bind(key, p.data, 'Aviasales (Travelpayouts)', p.porPessoa, visto?.observed_at ?? ts, visto?.link ?? null, visto?.airline ?? null, conf.conferencia, conf.conferidoEm, conf.googleMenor, conf.googleMenorCia, conf.googleBr, conf.googleBrCia, conf.googleLink, ts)
    .run();
  const a = textoPromo(t, p);
  a.body = `${a.body} ${ondeEsta(conf, p.porPessoa)}`;
  const ins = await db
    .prepare("INSERT INTO trip_alerts (trip_id, user_id, created_at, title, body, depart_date, price_per_pax, proof_id, tipo) VALUES (?,?,?,?,?,?,?,?,'promo')")
    .bind(t.id, t.user_id, ts, a.title, a.body, p.data, p.porPessoa, Number(prova.meta.last_row_id))
    .run();
  await db.prepare('UPDATE trips SET last_promo_at = ? WHERE id = ?').bind(ts, t.id).run();
  const sent = await pushToUser(env, t.user_id, { title: a.title, body: a.body, url: `/conta#viagem-${t.id}`, tag: `promo-${t.id}` }, doFetch, now);
  if (sent > 0) await db.prepare('UPDATE trip_alerts SET pushed = 1 WHERE id = ?').bind(Number(ins.meta.last_row_id)).run();
  return { alerts: 1, pushed: sent };
}

/** Push só para os aparelhos desta pessoa. Remove inscrições expiradas. */
export async function pushToUser(env: Env, userId: number, msg: { title: string; body: string; url: string; tag: string }, doFetch: typeof fetch, now: Date): Promise<number> {
  const db = env.DB;
  const { results } = await db.prepare('SELECT id, endpoint, p256dh, auth FROM push_subscriptions WHERE user_id = ? LIMIT 10').bind(userId).all<PushSubscriptionRow>();
  if (!results.length) return 0;
  let vapid: Awaited<ReturnType<typeof getVapid>>;
  let subject: string;
  try {
    vapid = await getVapid(env, db);
    subject = await pushSubject(db);
  } catch (e) {
    // chave do push com problema: o aviso fica no app e o resto da rodada segue
    logEvent(env, 'push_chave_erro', { msg: redact((e as Error).message, env) });
    return 0;
  }
  let sent = 0;
  for (const sub of results) {
    try {
      const r = await sendPush(sub, msg, vapid, subject, doFetch, now);
      if (r.ok) {
        sent++;
        await db.prepare('UPDATE push_subscriptions SET last_success_at = ?, last_error = NULL WHERE id = ?').bind(now.toISOString(), sub.id).run();
      } else if (r.gone) await db.prepare('DELETE FROM push_subscriptions WHERE id = ?').bind(sub.id).run();
      else await db.prepare('UPDATE push_subscriptions SET last_error = ? WHERE id = ?').bind(`push HTTP ${r.status}`, sub.id).run();
    } catch (e) {
      logEvent(env, 'push_error', { msg: redact((e as Error).message, env) });
    }
  }
  return sent;
}

/** Quando a próxima consulta deste alvo deve acontecer, pelo agendador real (batida a cada 5 min). */
export function nextConsultAt(t: { last_success_at: string | null; next_allowed_at: string | null }, now: Date): string {
  let due = t.last_success_at ? Date.parse(t.last_success_at) + TARGET_INTERVAL_MIN * 60_000 : now.getTime();
  if (t.next_allowed_at) due = Math.max(due, Date.parse(t.next_allowed_at));
  due = Math.max(due, now.getTime());
  const tick = 5 * 60_000;
  // o cron dispara no início de cada múltiplo de 5 minutos (com alguns segundos de atraso)
  return new Date(Math.ceil(due / tick) * tick + 60_000).toISOString();
}

/** Série do menor preço da viagem (nas datas que ela aceita), a cada mudança registrada. */
export function tripSeries(
  t: Pick<TripRow, 'month' | 'day_from' | 'day_to'>,
  history: { depart_date: string; observed_at: string; price_per_pax: number }[],
): { t: string; p: number }[] {
  const atual = new Map<string, number>();
  const out: { t: string; p: number }[] = [];
  const ordered = [...history].sort((a, b) => a.observed_at.localeCompare(b.observed_at));
  for (let i = 0; i < ordered.length; i++) {
    const h = ordered[i];
    if (tripAccepts(t, h.depart_date, h.observed_at.slice(0, 10))) atual.set(h.depart_date, h.price_per_pax);
    // fecha o ponto quando termina o lote daquela consulta
    if (i === ordered.length - 1 || ordered[i + 1].observed_at !== h.observed_at) {
      const dia = h.observed_at.slice(0, 10);
      const validos = [...atual.entries()].filter(([d]) => d >= dia).map(([, p]) => p);
      if (!validos.length) continue;
      const min = Math.min(...validos);
      if (!out.length || out[out.length - 1].p !== min) out.push({ t: h.observed_at, p: min });
    }
  }
  return out.slice(-60);
}
