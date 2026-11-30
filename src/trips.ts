/**
 * Viagens de cada pessoa no app (ADR 0005, 0006, 0012). Toda consulta filtra pelo user_id da sessão.
 */
import type { AppDeps } from './accounts';
import type { Env } from './env';
import { withSubId } from './links';
import { CITIES, cityName } from './places';
import { getVapid } from './push';
import { bestForTrip, payingPax, pushToUser, targetKey, type TripRow } from './targets';
import { localDate } from './time';

/** Limite de viagens ativas por pessoa na Alfa (ADR 0012, decidido por padrão). */
export const MAX_ACTIVE_TRIPS = 3;
const MONTHS_AHEAD = 11;

const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
const err = (status: number, error: string) => json({ error }, status);

export function allowedMonths(now: Date): string[] {
  const [y, m] = localDate(now).split('-').map(Number);
  return Array.from({ length: MONTHS_AHEAD + 1 }, (_, i) => {
    const t = m - 1 + i;
    return `${y + Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`;
  });
}

const int = (v: unknown, min: number, max: number): number | null => {
  const n = Number(v);
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
};

export interface TripInput {
  origin: string;
  destination: string;
  month: string;
  dayFrom: number | null;
  dayTo: number | null;
  adults: number;
  children: number;
  infants: number;
  directOnly: boolean;
  maxPerPax: number | null;
}

/** Valida o que veio do formulário. Mensagens dizem o que corrigir. */
export function validateTrip(b: any, now: Date): { trip?: TripInput; errors: string[] } {
  const errors: string[] = [];
  const origin = String(b?.origin ?? '').toUpperCase();
  const destination = String(b?.destination ?? '').toUpperCase();
  if (!CITIES[origin]) errors.push('Escolha de onde você sai.');
  if (!CITIES[destination]) errors.push('Escolha para onde você vai.');
  if (origin && origin === destination) errors.push('A origem e o destino precisam ser diferentes.');
  const month = String(b?.month ?? '');
  if (!allowedMonths(now).includes(month)) errors.push('Escolha um mês entre este e os próximos 11.');
  const dayFrom = b?.dayFrom === null || b?.dayFrom === undefined || b?.dayFrom === '' ? null : int(b.dayFrom, 1, 31);
  const dayTo = b?.dayTo === null || b?.dayTo === undefined || b?.dayTo === '' ? null : int(b.dayTo, 1, 31);
  if ((b?.dayFrom ?? '') !== '' && b?.dayFrom !== null && dayFrom === null) errors.push('O dia inicial precisa ser de 1 a 31.');
  if ((b?.dayTo ?? '') !== '' && b?.dayTo !== null && dayTo === null) errors.push('O dia final precisa ser de 1 a 31.');
  if (dayFrom !== null && dayTo !== null && dayFrom > dayTo) errors.push('O dia inicial precisa vir antes do dia final.');
  const adults = int(b?.adults ?? 1, 1, 9);
  const children = int(b?.children ?? 0, 0, 8);
  const infants = int(b?.infants ?? 0, 0, 4);
  if (adults === null) errors.push('Adultos: de 1 a 9.');
  if (children === null) errors.push('Crianças: de 0 a 8.');
  if (infants === null) errors.push('Bebês no colo: de 0 a 4.');
  if (adults !== null && infants !== null && infants > adults) errors.push('Cada bebê no colo precisa de um adulto.');
  let maxPerPax: number | null = null;
  if (b?.maxPerPax !== null && b?.maxPerPax !== undefined && b?.maxPerPax !== '') {
    maxPerPax = Number(b.maxPerPax);
    if (!Number.isFinite(maxPerPax) || maxPerPax < 50 || maxPerPax > 20000) errors.push('O valor máximo por pessoa precisa ser entre R$ 50 e R$ 20.000.');
  }
  if (errors.length) return { errors };
  return { errors, trip: { origin, destination, month, dayFrom, dayTo, adults: adults!, children: children!, infants: infants!, directOnly: b?.directOnly === true, maxPerPax } };
}

/** Link de busca da Aviasales (formato documentado pela Travelpayouts) para a data e o grupo da viagem. */
export function tripSearchLink(t: Pick<TripRow, 'origin' | 'destination' | 'adults' | 'children' | 'infants'>, date: string, marker?: string): string {
  const qs = new URLSearchParams({ origin_iata: t.origin, destination_iata: t.destination, depart_date: date, one_way: 'true', adults: String(t.adults), children: String(t.children), infants: String(t.infants), trip_class: '0' });
  if (marker) qs.set('marker', marker);
  return `https://search.aviasales.com/flights/?${qs}`;
}

export async function handleTripsApi(req: Request, env: Env, deps: AppDeps, me: { id: number; email: string }, body: any): Promise<Response> {
  const url = new URL(req.url);
  const path = url.pathname.replace(/\/+$/, '');
  const method = req.method.toUpperCase();
  const db = env.DB;
  const now = deps.now;
  const ts = now.toISOString();
  let m: RegExpExecArray | null;

  if (path === '/api/app/viagens' && method === 'GET') {
    const today = localDate(now);
    const { results: trips } = await db.prepare('SELECT * FROM trips WHERE user_id = ? ORDER BY status, month, id').bind(me.id).all<TripRow & { created_at: string }>();
    const keys = [...new Set(trips.map((t) => t.target_key))];
    const prices = new Map<string, { depart_date: string; price_per_pax: number; airline: string | null; depart_time: string | null; stops: number | null; observed_at: string }[]>();
    const targets = new Map<string, { last_success_at: string | null; last_status: string | null }>();
    if (keys.length) {
      const ph = keys.map(() => '?').join(',');
      const [p, t] = await Promise.all([
        db.prepare(`SELECT target_key, depart_date, price_per_pax, airline, depart_time, stops, observed_at FROM target_prices WHERE target_key IN (${ph})`).bind(...keys).all<any>(),
        db.prepare(`SELECT key, last_success_at, last_status FROM targets WHERE key IN (${ph})`).bind(...keys).all<any>(),
      ]);
      for (const r of p.results) prices.set(r.target_key, [...(prices.get(r.target_key) ?? []), r]);
      for (const r of t.results) targets.set(r.key, r);
    }
    const { results: alerts } = await db
      .prepare('SELECT id, trip_id, created_at, title, body, depart_date, read_at FROM trip_alerts WHERE user_id = ? ORDER BY id DESC LIMIT 20')
      .bind(me.id)
      .all();
    const devices = await db.prepare('SELECT COUNT(*) AS n FROM push_subscriptions WHERE user_id = ?').bind(me.id).first<{ n: number }>();
    return json({
      limite: MAX_ACTIVE_TRIPS,
      meses: allowedMonths(now),
      cidades: Object.entries(CITIES).map(([code, name]) => ({ code, name })),
      aparelhosComAviso: devices?.n ?? 0,
      viagens: trips.map((t) => {
        const list = prices.get(t.target_key) ?? [];
        const best = bestForTrip(t, list, today) as (typeof list)[number] | null;
        const tgt = targets.get(t.target_key);
        const n = payingPax(t);
        return {
          id: t.id,
          origem: { code: t.origin, nome: cityName(t.origin) },
          destino: { code: t.destination, nome: cityName(t.destination) },
          mes: t.month,
          diaDe: t.day_from,
          diaAte: t.day_to,
          adultos: t.adults,
          criancas: t.children,
          bebes: t.infants,
          soDireto: Boolean(t.direct_only),
          maxPorPessoa: t.max_per_pax,
          situacao: t.status,
          pessoasPagantes: n,
          melhor: best
            ? { data: best.depart_date, porPessoa: best.price_per_pax, totalEstimado: Math.round(best.price_per_pax * n), companhia: best.airline, horario: best.depart_time, paradas: best.stops, vistoEm: best.observed_at }
            : null,
          inicioPorPessoa: t.baseline_per_pax,
          ultimaConsulta: tgt?.last_success_at ?? null,
          criadaEm: t.created_at,
        };
      }),
      avisos: alerts,
    });
  }

  if (path === '/api/app/viagens' && method === 'POST') {
    const v = validateTrip(body, now);
    if (!v.trip) return json({ error: 'Confira os campos da viagem.', detalhes: v.errors }, 400);
    const active = await db.prepare("SELECT COUNT(*) AS n FROM trips WHERE user_id = ? AND status = 'ativa'").bind(me.id).first<{ n: number }>();
    if ((active?.n ?? 0) >= MAX_ACTIVE_TRIPS) return err(400, `No teste, cada pessoa acompanha até ${MAX_ACTIVE_TRIPS} viagens ao mesmo tempo. Pause ou apague uma para incluir outra.`);
    const t = v.trip;
    const key = targetKey(t.origin, t.destination, t.month, t.directOnly);
    await db
      .prepare('INSERT OR IGNORE INTO targets (key, origin, destination, month, direct_only, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(key, t.origin, t.destination, t.month, t.directOnly ? 1 : 0, ts)
      .run();
    const r = await db
      .prepare(
        `INSERT INTO trips (user_id, target_key, origin, destination, month, day_from, day_to, adults, children, infants, direct_only, max_per_pax, created_at, updated_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      )
      .bind(me.id, key, t.origin, t.destination, t.month, t.dayFrom, t.dayTo, t.adults, t.children, t.infants, t.directOnly ? 1 : 0, t.maxPerPax, ts, ts)
      .run();
    // se o alvo já tem preços (outra pessoa acompanha), o ponto de partida já fica definido
    const id = Number(r.meta.last_row_id);
    const trip = (await db.prepare('SELECT * FROM trips WHERE id = ?').bind(id).first<TripRow>())!;
    const { results: prices } = await db.prepare('SELECT depart_date, price_per_pax FROM target_prices WHERE target_key = ?').bind(key).all<{ depart_date: string; price_per_pax: number }>();
    const best = bestForTrip(trip, prices, localDate(now));
    if (best) await db.prepare('UPDATE trips SET baseline_per_pax = ? WHERE id = ?').bind(best.price_per_pax, id).run();
    return json({ ok: true, id });
  }

  if ((m = /^\/api\/app\/viagens\/(\d+)\/(pausar|retomar|apagar)$/.exec(path)) && method === 'POST') {
    const id = Number(m[1]);
    const trip = await db.prepare('SELECT id, status FROM trips WHERE id = ? AND user_id = ?').bind(id, me.id).first<{ id: number; status: string }>();
    if (!trip) return err(404, 'Viagem não encontrada.');
    if (m[2] === 'apagar') {
      await db.batch([db.prepare('DELETE FROM trip_alerts WHERE trip_id = ? AND user_id = ?').bind(id, me.id), db.prepare('DELETE FROM trips WHERE id = ? AND user_id = ?').bind(id, me.id)]);
      return json({ ok: true });
    }
    if (m[2] === 'retomar') {
      const active = await db.prepare("SELECT COUNT(*) AS n FROM trips WHERE user_id = ? AND status = 'ativa'").bind(me.id).first<{ n: number }>();
      if (trip.status !== 'ativa' && (active?.n ?? 0) >= MAX_ACTIVE_TRIPS) return err(400, `No teste, cada pessoa acompanha até ${MAX_ACTIVE_TRIPS} viagens ao mesmo tempo.`);
    }
    await db.prepare('UPDATE trips SET status = ?, updated_at = ? WHERE id = ? AND user_id = ?').bind(m[2] === 'pausar' ? 'pausada' : 'ativa', ts, id, me.id).run();
    return json({ ok: true });
  }

  if (path === '/api/app/avisos/lidos' && method === 'POST') {
    await db.prepare('UPDATE trip_alerts SET read_at = ? WHERE user_id = ? AND read_at IS NULL').bind(ts, me.id).run();
    return json({ ok: true });
  }

  // ---------- notificações no celular ----------
  if (path === '/api/app/push/chave' && method === 'GET') return json({ publicKey: (await getVapid(env, db)).publicKey });
  if (path === '/api/app/push/inscrever' && method === 'POST') {
    const s = body?.subscription;
    const endpoint = String(s?.endpoint ?? '');
    const p256dh = String(s?.keys?.p256dh ?? '');
    const auth = String(s?.keys?.auth ?? '');
    if (!/^https:\/\//.test(endpoint) || !p256dh || !auth) return err(400, 'Não foi possível ativar as notificações neste aparelho.');
    await db
      .prepare(
        `INSERT INTO push_subscriptions (endpoint, p256dh, auth, user_agent, created_at, user_id) VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(endpoint) DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth, user_agent = excluded.user_agent, last_error = NULL, user_id = excluded.user_id`,
      )
      .bind(endpoint, p256dh, auth, (req.headers.get('user-agent') ?? '').slice(0, 200), ts, me.id)
      .run();
    return json({ ok: true });
  }
  if (path === '/api/app/push/remover' && method === 'POST') {
    await db.prepare('DELETE FROM push_subscriptions WHERE endpoint = ? AND user_id = ?').bind(String(body?.endpoint ?? ''), me.id).run();
    return json({ ok: true });
  }
  if (path === '/api/app/push/teste' && method === 'POST') {
    const sent = await pushToUser(env, me.id, { title: 'Raero', body: 'Teste: as notificações estão funcionando neste aparelho.', url: '/conta', tag: 'raero-teste' }, deps.fetch, now);
    if (!sent) return err(400, 'Nenhum aparelho recebeu. Toque em "Ativar notificações" de novo neste aparelho.');
    return json({ ok: true, enviados: sent });
  }

  // ---------- ir para o site de compra (registra o clique, com SubID) ----------
  if ((m = /^\/api\/app\/ir\/(\d+)$/.exec(path)) && method === 'GET') {
    const id = Number(m[1]);
    const date = url.searchParams.get('d') ?? '';
    const trip = await db.prepare('SELECT * FROM trips WHERE id = ? AND user_id = ?').bind(id, me.id).first<TripRow>();
    if (!trip || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !date.startsWith(trip.month)) return Response.redirect(`${url.origin}/conta`, 302);
    const subId = `t${trip.id}`;
    const target = withSubId(tripSearchLink(trip, date, env.TRAVELPAYOUTS_MARKER), env.TRAVELPAYOUTS_MARKER, subId);
    await db
      .prepare('INSERT INTO offer_clicks (offer_id, offer_key, source, sub_id, from_page, created_at, user_id) VALUES (?,?,?,?,?,?,?)')
      .bind(0, `${trip.target_key}|${date}`, 'alvos', env.TRAVELPAYOUTS_MARKER ? subId : null, 'app', ts, me.id)
      .run();
    return new Response(null, { status: 302, headers: { location: target, 'cache-control': 'no-store' } });
  }

  return err(404, 'Rota não encontrada.');
}
