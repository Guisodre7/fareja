import { allOrigins, payingPax, paxSignature, upcomingDates, type Cabin, type SearchConfig } from '../config';
import { fetchJson } from '../http';
import { SourceError, type BagStatus, type FetchContext, type FetchResult, type NormalizedOffer, type SourceAdapter, type SourceTask } from './types';

const ENDPOINT = 'https://serpapi.com/search';
const CLASS: Record<Cabin, number> = { economy: 1, premium_economy: 2, business: 3, first: 4 };

export type PriceScope = 'total' | 'per_passenger' | 'unknown';

/**
 * SerpApi — Google Flights API.
 * - Plano gratuito da SerpApi (250 buscas/mês, sem cartão segundo a SerpApi; confira ao se cadastrar).
 * - Consulta para a composição exata do grupo (adultos/crianças/bebês) e classe → evidência "group_quoted".
 *   Ainda assim é INDICATIVO: o Google Flights agrega tarifas, não reserva assentos.
 * - A documentação não deixa claro se `price` é por passageiro ou total do grupo. Por isso o adaptador faz
 *   UMA calibração (busca extra com 1 adulto) e compara os mesmos voos. Até lá, o escopo fica "não verificado".
 * - Uma chamada cobre todas as origens/destinos de uma data (códigos separados por vírgula).
 * - Modo "individual" (padrão): consulta para 1 passageiro. Encontra assentos baratos avulsos que a busca
 *   para o grupo inteiro esconde (a busca de grupo exige N assentos na mesma classe tarifária).
 */
export const serpapi: SourceAdapter = {
  id: 'serpapi',
  name: 'Google Flights (via SerpApi)',
  description:
    'Resultados do Google Flights para o grupo completo, via SerpApi (plano gratuito: ~250 buscas/mês). Cota pequena: consultas espaçadas. INDICATIVO.',
  hardMinIntervalMinutes: 60,

  isConfigured(env) {
    return Boolean(env.SERPAPI_KEY);
  },

  unsupportedReason() {
    return null;
  },

  planTasks(cfg, now) {
    const origins = allOrigins(cfg).join(',');
    const dests = cfg.trip.destinations.join(',');
    const individual = cfg.trip.searchMode === 'individual';
    return upcomingDates(cfg, now).map((date) => ({
      source: 'serpapi',
      key: `serp|${origins}|${dests}|${date}|${individual ? 'individual' : paxSignature(cfg)}|${cfg.trip.cabin}|${stopsParam(cfg)}`,
      label: `${origins}→${dests} ${date}${individual ? ' (1 passageiro)' : ''}`,
      departDate: date,
      params: { origins, dests, date },
    }));
  },

  async fetchTask(task, ctx) {
    const { origins, dests, date } = task.params as { origins: string; dests: string; date: string };
    const individual = ctx.cfg.trip.searchMode === 'individual';
    const body = await fetchJson(ctx.fetch, `${ENDPOINT}?${buildQuery(ctx, origins, dests, date, individual)}`, { timeoutMs: 45_000 });
    if (body?.error && !/hasn't returned any results/i.test(String(body.error))) {
      throw new SourceError(`SerpApi: ${String(body.error).slice(0, 160)}`, /run out|limit/i.test(String(body.error)) ? 'rate_limit' : 'bad_response');
    }

    if (individual) return parseSerpApi(body, ctx.cfg, 'total', true);

    let scope = (ctx.meta.priceScope as PriceScope | undefined) ?? 'unknown';
    const groupSize = payingPax(ctx.cfg);
    if (groupSize === 1) scope = 'total';
    else if (scope === 'unknown' && !ctx.meta.calibrationAttempted) {
      ctx.meta.calibrationAttempted = new Date(ctx.now).toISOString();
      if (await ctx.reserveExtraCall()) {
        try {
          const single = await fetchJson(ctx.fetch, `${ENDPOINT}?${buildQuery(ctx, origins, dests, date, true)}`, { timeoutMs: 45_000 });
          scope = calibrate(body, single, groupSize);
          ctx.meta.priceScope = scope;
          ctx.meta.calibratedAt = new Date(ctx.now).toISOString();
        } catch {
          // calibração falhou: segue com escopo desconhecido; tentará de novo só se o usuário limpar a calibração
        }
      }
    }
    return parseSerpApi(body, ctx.cfg, scope);
  },
};

function stopsParam(cfg: SearchConfig): number {
  // 0 = qualquer, 1 = só direto, 2 = até 1 parada, 3 = até 2 paradas
  if (!cfg.trip.allowConnections || cfg.trip.maxConnections === 0) return 1;
  if (cfg.trip.maxConnections === 1) return 2;
  if (cfg.trip.maxConnections === 2) return 3;
  return 0;
}

function buildQuery(ctx: FetchContext, origins: string, dests: string, date: string, singleAdult = false): URLSearchParams {
  const t = ctx.cfg.trip;
  const qs = new URLSearchParams({
    engine: 'google_flights',
    departure_id: origins,
    arrival_id: dests,
    outbound_date: date,
    type: '2',
    travel_class: String(CLASS[t.cabin]),
    adults: String(singleAdult ? 1 : t.adults),
    children: String(singleAdult ? 0 : t.children),
    infants_in_seat: String(singleAdult ? 0 : t.infantsInSeat),
    infants_on_lap: String(singleAdult ? 0 : t.infantsOnLap),
    stops: String(stopsParam(ctx.cfg)),
    sort_by: '2',
    currency: 'BRL',
    gl: 'br',
    hl: 'en',
    api_key: ctx.env.SERPAPI_KEY ?? '',
  });
  if (t.maxDurationMinutes) qs.set('max_duration', String(t.maxDurationMinutes));
  return qs;
}

function itineraries(body: any): any[] {
  return [...(Array.isArray(body?.best_flights) ? body.best_flights : []), ...(Array.isArray(body?.other_flights) ? body.other_flights : [])];
}

function signature(it: any): string | null {
  const segs = Array.isArray(it?.flights) ? it.flights : [];
  if (!segs.length) return null;
  return segs.map((s: any) => `${s.flight_number ?? '?'}@${s.departure_airport?.time ?? '?'}`).join('+');
}

/** Compara o mesmo voo nas buscas com N passageiros e com 1 adulto para descobrir o escopo do preço. */
export function calibrate(groupBody: any, singleBody: any, groupSize: number): PriceScope {
  const single = new Map<string, number>();
  for (const it of itineraries(singleBody)) {
    const sig = signature(it);
    if (sig && Number.isFinite(Number(it.price))) single.set(sig, Number(it.price));
  }
  let total = 0, perPax = 0;
  for (const it of itineraries(groupBody)) {
    const sig = signature(it);
    const one = sig ? single.get(sig) : undefined;
    const many = Number(it.price);
    if (!one || !Number.isFinite(many)) continue;
    const ratio = many / one;
    if (Math.abs(ratio - groupSize) / groupSize <= 0.12) total++;
    else if (Math.abs(ratio - 1) <= 0.12) perPax++;
  }
  if (total >= 2 && total > perPax * 2) return 'total';
  if (perPax >= 2 && perPax > total * 2) return 'per_passenger';
  return 'unknown';
}

function bagsFrom(extensions: string[]): { cabin: BagStatus; checked: BagStatus; note: string | null } {
  const text = extensions.join(' | ');
  let cabin: BagStatus = 'unknown';
  let checked: BagStatus = 'unknown';
  if (/carry-?on bag[s]? (?:is |are )?not included|no carry-?on/i.test(text)) cabin = 'not_included';
  else if (/carry-?on bag[s]? included|1 carry-?on/i.test(text)) cabin = 'included';
  if (/checked bag[s]? (?:is |are )?not included|no checked bag/i.test(text)) checked = 'not_included';
  else if (/(\d+ )?checked bag[s]? included|1st checked bag free/i.test(text)) checked = 'included';
  const relevant = extensions.filter((e) => /bag/i.test(e));
  return { cabin, checked, note: relevant.length ? `Texto da fonte: ${relevant.join('; ')}` : 'A fonte não informou franquia de bagagem.' };
}

export function parseSerpApi(body: any, cfg: SearchConfig, scope: PriceScope, individual = false): FetchResult {
  const pax = payingPax(cfg);
  const googleUrl: string | null = typeof body?.search_metadata?.google_flights_url === 'string' ? body.search_metadata.google_flights_url : null;
  const offers: NormalizedOffer[] = [];
  for (const it of itineraries(body)) {
    const segs = Array.isArray(it.flights) ? it.flights : [];
    const price = Number(it.price);
    if (!segs.length || !Number.isFinite(price) || price <= 0) continue;
    const first = segs[0];
    const last = segs[segs.length - 1];
    const depart = String(first.departure_airport?.time ?? '');
    const arrive = String(last.arrival_airport?.time ?? '');
    const departDate = depart.slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(departDate)) continue;
    const airlines = [...new Set(segs.map((s: any) => s.airline).filter(Boolean))].join(' + ') || null;
    const flightNumbers = segs.map((s: any) => String(s.flight_number ?? '').replace(/\s+/g, '')).filter(Boolean).join('+') || null;
    const extensions: string[] = [...(it.extensions ?? []), ...segs.flatMap((s: any) => s.extensions ?? [])].map(String);
    const bags = bagsFrom(extensions);

    let total: number, perPax: number;
    if (individual) {
      perPax = price;
      total = Math.round(price * pax * 100) / 100;
    } else if (scope === 'per_passenger') {
      perPax = price;
      total = Math.round(price * pax * 100) / 100;
    } else {
      total = price;
      perPax = Math.round((price / pax) * 100) / 100;
    }
    const scopeNote =
      scope === 'unknown'
        ? ' ATENÇÃO: ainda não foi verificado se o valor da fonte é por pessoa ou do grupo; tratado como total do grupo.'
        : '';
    offers.push({
      origin: String(first.departure_airport?.id ?? '').toUpperCase(),
      destination: String(last.arrival_airport?.id ?? '').toUpperCase(),
      departDate,
      airline: airlines,
      flightNumbers,
      departTime: /\d{2}:\d{2}$/.exec(depart)?.[0] ?? null,
      arriveTime: /\d{2}:\d{2}$/.exec(arrive)?.[0] ?? null,
      durationMin: Number.isFinite(Number(it.total_duration)) ? Number(it.total_duration) : null,
      stops: segs.length - 1,
      cabin: cfg.trip.cabin,
      currency: 'BRL',
      priceTotal: total,
      pricePerPax: perPax,
      priceBasis: individual ? 'per_pax_extrapolated' : scope === 'unknown' ? 'unknown_scope' : 'group_total',
      feesStatus: 'included_per_source',
      baggageCabin: bags.cabin,
      baggageChecked: bags.checked,
      baggageNote: bags.note,
      evidenceLevel: individual ? 'single_pax_quoted' : 'group_quoted',
      evidenceNote: individual
        ? `Cotado agora no Google Flights para 1 passageiro. Pode haver menos de ${pax} assentos nesse preço: compre um por vez. Total = ${pax} × preço unitário (estimativa).`
        : `Cotado no Google Flights para ${paxSignature(cfg)} (adultos/crianças/bebês). Assentos e tarifa só são garantidos na compra.${scopeNote}`,
      deepLink: googleUrl,
      sourceLink: googleUrl,
    });
  }
  return { offers, note: `${offers.length} itinerários recebidos (${individual ? 'modo individual, 1 passageiro' : `escopo do preço: ${scope}`}).` };
}
