import { allOrigins, payingPax, upcomingDates, type SearchConfig } from '../config';
import { fetchJson } from '../http';
import { aviasalesSearchLink } from '../links';
import { SourceError, type FetchContext, type FetchResult, type NormalizedOffer, type SourceAdapter, type SourceTask } from './types';

const ENDPOINT = 'https://api.travelpayouts.com/aviasales/v3/prices_for_dates';

/** Aeroportos brasileiros no fuso UTC-3 (sem horário de verão). Só neles a chegada pode ser calculada com segurança. */
const BR_UTC3 = new Set('SSA GRU CGH VCP SDU GIG CNF PLU BSB REC FOR POA CWB FLN NAT MCZ AJU JPA BEL VIX GYN IOS BPS THE SLZ PMW UDI LDB MGF NVT JOI IGU'.split(' '));

/** Horário local de chegada = partida + duração, apenas quando origem e destino estão no mesmo fuso conhecido. */
export function arrivalTime(departAt: string, durationMin: number | null, origin: string, destination: string): string | null {
  if (durationMin === null || !BR_UTC3.has(origin) || !BR_UTC3.has(destination)) return null;
  const m = /T(\d{2}):(\d{2})/.exec(departAt);
  if (!m) return null;
  const total = (Number(m[1]) * 60 + Number(m[2]) + durationMin) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

/**
 * Travelpayouts / Aviasales Data API (`prices_for_dates`).
 * - Gratuita para parceiros cadastrados no programa de afiliados Travelpayouts (sem cartão).
 * - Os preços vêm do CACHE de buscas feitas por usuários da Aviasales (não é cotação em tempo real),
 *   são para 1 adulto e não garantem assentos para o grupo → sempre INDICATIVO.
 * - Uma chamada cobre um par origem/destino para o MÊS inteiro; filtramos as datas configuradas localmente.
 */
export const travelpayouts: SourceAdapter = {
  id: 'travelpayouts',
  name: 'Aviasales (Travelpayouts Data API)',
  description:
    'Preços em cache das buscas recentes de usuários da Aviasales (até ~48h). Preço de 1 adulto — o total do grupo é estimado. Sempre INDICATIVO.',
  hardMinIntervalMinutes: 10,

  isConfigured(env) {
    return Boolean(env.TRAVELPAYOUTS_TOKEN);
  },

  unsupportedReason(cfg) {
    if (cfg.trip.cabin !== 'economy') return 'A Data API só fornece tarifas em classe econômica.';
    return null;
  },

  planTasks(cfg, now) {
    const dates = upcomingDates(cfg, now);
    const months = [...new Set(dates.map((d) => d.slice(0, 7)))];
    const tasks: SourceTask[] = [];
    for (const origin of allOrigins(cfg)) {
      for (const destination of cfg.trip.destinations) {
        for (const month of months) {
          const first = dates.find((d) => d.startsWith(month))!;
          const direct = cfg.trip.maxConnections === 0;
          tasks.push({
            source: 'travelpayouts',
            key: `tp|${origin}|${destination}|${month}|${direct ? 'direct' : 'any'}`,
            label: `${origin}→${destination} ${month}`,
            departDate: first,
            params: { origin, destination, month, direct },
          });
        }
      }
    }
    return tasks;
  },

  async fetchTask(task, ctx) {
    const { origin, destination, month, direct } = task.params as { origin: string; destination: string; month: string; direct: boolean };
    const qs = new URLSearchParams({
      origin,
      destination,
      departure_at: month,
      one_way: 'true',
      direct: String(direct),
      currency: 'brl',
      market: 'br',
      sorting: 'price',
      unique: 'false',
      limit: '1000',
      page: '1',
    });
    const body = await fetchJson(ctx.fetch, `${ENDPOINT}?${qs}`, {
      headers: { 'X-Access-Token': ctx.env.TRAVELPAYOUTS_TOKEN ?? '', Accept: 'application/json' },
    });
    return parseTravelpayouts(body, ctx.cfg, ctx.env.TRAVELPAYOUTS_MARKER);
  },
};

/** Número informado pela fonte: número ou texto só com dígitos. null, "" e o resto viram null ("não informado"). */
export function numeroDaFonte(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'string' && /^\d+(\.\d+)?$/.test(v.trim())) return Number(v);
  return null;
}

export function parseTravelpayouts(body: any, cfg: SearchConfig, marker?: string): FetchResult {
  if (!body || body.success === false) {
    throw new SourceError(`fonte retornou erro: ${String(body?.error ?? 'desconhecido').slice(0, 120)}`, 'bad_response');
  }
  if (!Array.isArray(body.data)) throw new SourceError('formato de resposta inesperado (sem "data")', 'bad_response');
  const currency = String(body.currency ?? 'brl').toUpperCase();
  const wantedDates = new Set(cfg.trip.dates);
  const origins = new Set([cfg.trip.origin, ...cfg.trip.alternativeOrigins]);
  const dests = new Set(cfg.trip.destinations);
  const pax = payingPax(cfg);
  const offers: NormalizedOffer[] = [];
  let outside = 0;

  for (const row of body.data) {
    const price = Number(row?.price);
    const departAt = typeof row?.departure_at === 'string' ? row.departure_at : null;
    if (!Number.isFinite(price) || price <= 0 || !departAt) continue;
    const departDate = departAt.slice(0, 10);
    const origin = String(row.origin_airport ?? row.origin ?? '').toUpperCase();
    const destination = String(row.destination_airport ?? row.destination ?? '').toUpperCase();
    if (!wantedDates.has(departDate) || !origins.has(origin) || !dests.has(destination)) {
      outside++;
      continue;
    }
    const departTime = /T(\d{2}:\d{2})/.exec(departAt)?.[1] ?? null;
    // só número de verdade: null vira "não informado", nunca "0 escalas" (direto) nem "0 minutos"
    const duration = numeroDaFonte(row.duration_to) ?? numeroDaFonte(row.duration);
    const airline = row.airline ? String(row.airline) : null;
    const flightNumber = row.flight_number != null && row.flight_number !== '' ? `${airline ?? ''}${row.flight_number}` : null;
    const stops = numeroDaFonte(row.transfers);
    offers.push({
      origin,
      destination,
      departDate,
      airline,
      flightNumbers: flightNumber,
      departTime,
      arriveTime: arrivalTime(departAt, duration, origin, destination),
      durationMin: duration,
      stops,
      cabin: 'economy',
      currency,
      pricePerPax: price,
      priceTotal: Math.round(price * pax * 100) / 100,
      priceBasis: 'per_pax_extrapolated',
      feesStatus: 'unknown',
      baggageCabin: 'unknown',
      baggageChecked: 'unknown',
      baggageNote: 'A fonte não informa franquia de bagagem.',
      evidenceLevel: 'single_pax_cached',
      evidenceNote: `Preço de 1 adulto em cache da Aviasales; total = ${pax} × preço unitário (estimativa). Disponibilidade para o grupo não verificada.`,
      // o link do bilhete (row.link, com o parâmetro t) abre aquele voo com aquele preço; sem ele, a busca da data exata
      deepLink: aviasalesSearchLink(cfg, origin, destination, departDate, marker, typeof row.link === 'string' ? row.link : null),
      sourceLink: typeof row.link === 'string' && row.link.startsWith('/') ? `https://www.aviasales.com${row.link}` : null,
    });
  }
  return { offers, note: `${body.data.length} registros recebidos; ${offers.length} nas datas/aeroportos configurados; ${outside} fora.` };
}
