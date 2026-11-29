import { paxSignature, payingPax, type SearchConfig } from './config';
import { inWindow, minutesBetween } from './time';
import type { NormalizedOffer } from './sources/types';

export type OfferStatus = 'CONFIRMADO' | 'INDICATIVO' | 'DESATUALIZADO' | 'INDISPONIVEL';

export interface OfferRow {
  id: number;
  offer_key: string;
  fare_key: string;
  source: string;
  task_key: string | null;
  origin: string;
  destination: string;
  depart_date: string;
  airline: string | null;
  flight_numbers: string | null;
  depart_time: string | null;
  arrive_time: string | null;
  duration_min: number | null;
  stops: number | null;
  cabin: string;
  pax_signature: string;
  paying_pax: number;
  currency: string;
  price_total: number;
  price_per_pax: number;
  price_basis: string;
  fees_status: string;
  baggage_cabin: string;
  baggage_checked: string;
  baggage_note: string | null;
  evidence_level: string;
  evidence_note: string | null;
  deep_link: string | null;
  source_link: string | null;
  first_seen_at: string;
  last_seen_at: string;
  last_price_change_at: string;
  manual_confirmed_at: string | null;
  manual_confirmed_total: number | null;
  manual_note: string | null;
}

/** Chave de deduplicação: mesmo voo + mesmas condições + mesmo grupo + mesma fonte = mesma oferta. */
export function offerKey(source: string, o: NormalizedOffer, paxSig: string): string {
  return [
    source,
    o.origin,
    o.destination,
    o.departDate,
    o.flightNumbers ?? o.airline ?? '?',
    o.departTime ?? '?',
    o.cabin,
    paxSig,
    `bag:${o.baggageCabin}/${o.baggageChecked}`,
    o.priceBasis,
  ].join('|');
}

/** Chave da série de histórico: data + rota + companhia + condições da tarifa + grupo + fonte. */
export function fareKey(source: string, o: Pick<NormalizedOffer, 'origin' | 'destination' | 'departDate' | 'airline' | 'cabin' | 'baggageCabin' | 'baggageChecked' | 'priceBasis'>, paxSig: string): string {
  return [o.departDate, `${o.origin}-${o.destination}`, o.airline ?? '?', o.cabin, paxSig, `bag:${o.baggageCabin}/${o.baggageChecked}`, o.priceBasis, source].join('|');
}

export interface UpsertResult {
  offerKey: string;
  fareKey: string;
  isNew: boolean;
  priceChanged: boolean;
  previousPerPax: number | null;
  pricePerPax: number;
}

/** Remove duplicatas dentro de um mesmo lote, mantendo o menor preço. */
export function dedupeBatch(source: string, offers: NormalizedOffer[], paxSig: string): Map<string, NormalizedOffer> {
  const map = new Map<string, NormalizedOffer>();
  for (const o of offers) {
    const k = offerKey(source, o, paxSig);
    const prev = map.get(k);
    if (!prev || o.priceTotal < prev.priceTotal) map.set(k, o);
  }
  return map;
}

/**
 * Grava as ofertas (upsert) e o histórico. O histórico recebe um ponto quando a oferta é nova,
 * quando o preço muda ou, no máximo, a cada `historyEveryMinutes` com preço igual.
 */
export async function upsertOffers(
  db: D1Database,
  source: string,
  taskKey: string,
  cfg: SearchConfig,
  offers: NormalizedOffer[],
  now: Date,
  historyEveryMinutes = 60,
): Promise<UpsertResult[]> {
  const paxSig = paxSignature(cfg);
  const pax = payingPax(cfg);
  const ts = now.toISOString();
  const batch = dedupeBatch(source, offers, paxSig);
  if (batch.size === 0) return [];
  const keys = [...batch.keys()];

  const existing = new Map<string, { price_per_pax: number; price_total: number }>();
  const lastHist = new Map<string, string>();
  for (let i = 0; i < keys.length; i += 50) {
    const chunk = keys.slice(i, i + 50);
    const ph = chunk.map(() => '?').join(',');
    const [ex, hist] = await db.batch([
      db.prepare(`SELECT offer_key, price_per_pax, price_total FROM offers WHERE offer_key IN (${ph})`).bind(...chunk),
      db.prepare(`SELECT offer_key, MAX(observed_at) AS last FROM price_history WHERE offer_key IN (${ph}) GROUP BY offer_key`).bind(...chunk),
    ]);
    for (const r of ex.results as any[]) existing.set(r.offer_key, r);
    for (const r of hist.results as any[]) lastHist.set(r.offer_key, r.last);
  }

  const stmts: D1PreparedStatement[] = [];
  const results: UpsertResult[] = [];
  for (const [key, o] of batch) {
    const fk = fareKey(source, o, paxSig);
    const prev = existing.get(key);
    const priceChanged = !!prev && Math.abs(prev.price_total - o.priceTotal) >= 0.01;
    stmts.push(
      db
        .prepare(
          `INSERT INTO offers (offer_key, fare_key, source, task_key, origin, destination, depart_date, airline, flight_numbers, depart_time, arrive_time,
             duration_min, stops, cabin, pax_signature, paying_pax, currency, price_total, price_per_pax, price_basis, fees_status, baggage_cabin,
             baggage_checked, baggage_note, evidence_level, evidence_note, deep_link, source_link, first_seen_at, last_seen_at, last_price_change_at)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
           ON CONFLICT(offer_key) DO UPDATE SET
             task_key = excluded.task_key, arrive_time = excluded.arrive_time, duration_min = excluded.duration_min, stops = excluded.stops,
             price_total = excluded.price_total, price_per_pax = excluded.price_per_pax, fees_status = excluded.fees_status,
             baggage_note = excluded.baggage_note, evidence_level = excluded.evidence_level, evidence_note = excluded.evidence_note,
             deep_link = excluded.deep_link, source_link = excluded.source_link, last_seen_at = excluded.last_seen_at,
             last_price_change_at = CASE WHEN ABS(offers.price_total - excluded.price_total) >= 0.01 THEN excluded.last_seen_at ELSE offers.last_price_change_at END,
             manual_confirmed_at = CASE WHEN ABS(offers.price_total - excluded.price_total) >= 0.01 THEN NULL ELSE offers.manual_confirmed_at END`,
        )
        .bind(
          key, fk, source, taskKey, o.origin, o.destination, o.departDate, o.airline, o.flightNumbers, o.departTime, o.arriveTime,
          o.durationMin, o.stops, o.cabin, paxSig, pax, o.currency, o.priceTotal, o.pricePerPax, o.priceBasis, o.feesStatus, o.baggageCabin,
          o.baggageChecked, o.baggageNote, o.evidenceLevel, o.evidenceNote, o.deepLink, o.sourceLink, ts, ts, ts,
        ),
    );
    const last = lastHist.get(key);
    if (!prev || priceChanged || !last || minutesBetween(last, now) >= historyEveryMinutes) {
      stmts.push(
        db
          .prepare('INSERT INTO price_history (offer_key, fare_key, source, observed_at, currency, pax_signature, price_total, price_per_pax) VALUES (?,?,?,?,?,?,?,?)')
          .bind(key, fk, source, ts, o.currency, paxSig, o.priceTotal, o.pricePerPax),
      );
    }
    results.push({ offerKey: key, fareKey: fk, isNew: !prev, priceChanged, previousPerPax: prev?.price_per_pax ?? null, pricePerPax: o.pricePerPax });
  }
  for (let i = 0; i < stmts.length; i += 80) await db.batch(stmts.slice(i, i + 80));
  return results;
}

export interface StatusInfo {
  status: OfferStatus;
  reason: string;
}

/**
 * Estado de confirmação de uma oferta.
 * - DESATUALIZADO: passou do prazo de validade da fonte, ou a consulta mais recente da mesma busca não a retornou.
 * - CONFIRMADO: evidência de companhia aérea para o grupo, ou confirmação manual do usuário dentro da validade.
 * - INDICATIVO: todo o resto (inclui cotações de agregadores).
 */
export function classifyOffer(o: OfferRow, now: Date, validityMinutes: number, taskLastSuccessAt?: string | null): StatusInfo {
  const age = minutesBetween(o.last_seen_at, now);
  if (age > validityMinutes) return { status: 'DESATUALIZADO', reason: `visto há ${Math.round(age)} min (validade ${validityMinutes} min)` };
  if (taskLastSuccessAt && taskLastSuccessAt > o.last_seen_at) {
    return { status: 'DESATUALIZADO', reason: 'não apareceu na consulta mais recente desta busca' };
  }
  if (o.evidence_level === 'airline_confirmed') return { status: 'CONFIRMADO', reason: 'preço e disponibilidade verificados pela fonte para o grupo' };
  if (o.manual_confirmed_at && minutesBetween(o.manual_confirmed_at, now) <= validityMinutes) {
    return { status: 'CONFIRMADO', reason: `confirmado manualmente pelo usuário em ${o.manual_confirmed_at}` };
  }
  if (o.evidence_level === 'group_quoted') return { status: 'INDICATIVO', reason: 'cotado para o grupo em agregador; sujeito a confirmação na compra' };
  if (o.evidence_level === 'single_pax_quoted') return { status: 'INDICATIVO', reason: 'cotado agora para 1 passageiro; pode haver poucos assentos nesse preço — compre um por vez' };
  return { status: 'INDICATIVO', reason: 'preço de referência (1 adulto, cache); total do grupo estimado' };
}

export type PriceTier = 'ideal' | 'desejado' | 'maximo' | 'acima';

export interface CriteriaResult {
  matches: boolean;
  withinBudget: boolean;
  tier: PriceTier;
  issues: string[];
}

/** Compara a oferta com as preferências da configuração (não descarta: apenas sinaliza). */
export function evaluateCriteria(o: OfferRow, cfg: SearchConfig): CriteriaResult {
  const t = cfg.trip;
  const issues: string[] = [];
  if (o.stops !== null) {
    if (!t.allowConnections && o.stops > 0) issues.push('tem conexão');
    else if (o.stops > t.maxConnections) issues.push(`${o.stops} conexões (máx. ${t.maxConnections})`);
  }
  if (t.maxDurationMinutes && o.duration_min !== null && o.duration_min > t.maxDurationMinutes) issues.push('duração acima do limite');
  if (o.depart_time) {
    if (!inWindow(o.depart_time, t.departureWindow.start, t.departureWindow.end)) issues.push('fora da faixa de horário');
    if (!t.allowRedEye && o.depart_time < '06:00') issues.push('voo de madrugada');
  }
  if (cfg.baggage.checkedBag && !cfg.baggage.acceptNoCheckedBag && o.baggage_checked !== 'included') {
    issues.push('bagagem despachada não confirmada');
  }
  if (cfg.price.requireMandatoryFees && o.fees_status !== 'included_per_source') issues.push('taxas não confirmadas pela fonte');
  const per = o.price_per_pax;
  const tier: PriceTier = per <= cfg.price.idealPerPax ? 'ideal' : per <= cfg.price.desiredPerPax ? 'desejado' : per <= cfg.price.maxPerPax ? 'maximo' : 'acima';
  const withinBudget = per <= cfg.price.maxPerPax && o.price_total <= cfg.price.maxTotal;
  // "taxas não confirmadas" é aviso, não critério eliminatório
  const blocking = issues.filter((i) => i !== 'taxas não confirmadas pela fonte');
  return { matches: blocking.length === 0, withinBudget, tier, issues };
}

/** Ofertas relevantes para a configuração atual (mesmo grupo, classe, rotas e datas). */
export async function loadOffersForConfig(db: D1Database, cfg: SearchConfig): Promise<OfferRow[]> {
  const origins = [cfg.trip.origin, ...cfg.trip.alternativeOrigins];
  const dests = cfg.trip.destinations;
  const dates = cfg.trip.dates;
  const ph = (n: number) => Array(n).fill('?').join(',');
  const { results } = await db
    .prepare(
      `SELECT * FROM offers WHERE pax_signature = ? AND cabin = ? AND origin IN (${ph(origins.length)}) AND destination IN (${ph(dests.length)})
       AND depart_date IN (${ph(dates.length)}) ORDER BY price_per_pax ASC LIMIT 1000`,
    )
    .bind(paxSignature(cfg), cfg.trip.cabin, ...origins, ...dests, ...dates)
    .all<OfferRow>();
  return results;
}
