/**
 * Conferência do preço antes do aviso (ADR 0018, fase 2): uma busca no Google Flights pela SerpApi, em reais,
 * 1 adulto, só ida, na rota e na data do aviso. Serve de prova do preço e traz o preço da companhia brasileira
 * (GOL, Azul, LATAM) para mostrar os dois preços às claras. Sempre dentro da cota grátis: um teto mensal que
 * soma também o uso antigo da SerpApi e nunca passa dele. Sem cota, o aviso sai sem a conferência e diz isso.
 */
import { getUsage, reserveCall } from './db';
import type { Env } from './env';
import { fetchJson } from './http';
import { PLACES } from './places';

/** Teto mensal somado (SerpApi antiga + conferências): abaixo das 250 buscas grátis por mês. */
export const SERPAPI_MONTHLY_CEILING = 230;
export const CONFIRM_SOURCE = 'serpapi-confirma';
const CONFIRM_LIMITS = { enabled: true, minIntervalMinutes: 0, maxPerHour: 6, maxPerDay: 15, maxPerMonth: SERPAPI_MONTHLY_CEILING, validityMinutes: 180 };
/** Diferença acima da qual o preço do Google é considerado "diferente" do visto na Aviasales. */
const TOLERANCIA = 0.1;
/** Para o mais barato ir para o destaque: economia de 8% ou mais, ou R$ 50 ou mais por pessoa. */
export const DESTAQUE_PCT = 8;
export const DESTAQUE_REAIS = 50;

export type Conferencia = 'confirmado' | 'diferente' | 'sem_cota' | 'sem_dado' | 'erro' | 'desligado';

export interface ConfirmResult {
  conferencia: Conferencia;
  conferidoEm: string | null;
  googleMenor: number | null;
  googleMenorCia: string | null;
  googleBr: number | null;
  googleBrCia: string | null;
  googleLink: string | null;
}

const BR = /^(GOL|Azul|LATAM)/i;

/** Google Flights não usa códigos de cidade: "todos os aeroportos" vira a lista dos aeroportos dela. */
const AEROPORTOS_DA_CIDADE: Record<string, string> = {
  SAO: 'GRU,CGH,VCP',
  RIO: 'GIG,SDU',
  BHZ: 'CNF,PLU',
  BUE: 'EZE,AEP',
  ORL: 'MCO',
  NYC: 'JFK,EWR,LGA',
  PAR: 'CDG,ORY',
  ROM: 'FCO,CIA',
  LON: 'LHR,LGW,STN,LCY',
};
export function googleAirports(code: string): string {
  if (AEROPORTOS_DA_CIDADE[code]) return AEROPORTOS_DA_CIDADE[code];
  const p = PLACES.find((x) => x.code === code);
  return p ? p.code : code;
}

/** Lê o resultado do Google Flights (SerpApi): menor preço geral e menor de companhia brasileira, por pessoa. */
export function parseConfirm(body: any): Pick<ConfirmResult, 'googleMenor' | 'googleMenorCia' | 'googleBr' | 'googleBrCia' | 'googleLink'> {
  const its = [...(Array.isArray(body?.best_flights) ? body.best_flights : []), ...(Array.isArray(body?.other_flights) ? body.other_flights : [])];
  let menor: { p: number; cia: string } | null = null;
  let br: { p: number; cia: string } | null = null;
  for (const it of its) {
    const p = Number(it?.price);
    const segs = Array.isArray(it?.flights) ? it.flights : [];
    if (!Number.isFinite(p) || p <= 0 || !segs.length) continue;
    const cias = [...new Set(segs.map((s: any) => String(s?.airline ?? '')).filter(Boolean))] as string[];
    const cia = cias.join(' + ') || '?';
    if (!menor || p < menor.p) menor = { p, cia };
    if (cias.length === 1 && BR.test(cias[0]) && (!br || p < br.p)) br = { p, cia: cias[0].replace(/^LATAM.*$/i, 'LATAM').replace(/^Azul.*$/i, 'Azul').replace(/^GOL.*$/i, 'GOL') };
  }
  const link = typeof body?.search_metadata?.google_flights_url === 'string' ? body.search_metadata.google_flights_url : null;
  return { googleMenor: menor?.p ?? null, googleMenorCia: menor?.cia ?? null, googleBr: br?.p ?? null, googleBrCia: br?.cia ?? null, googleLink: link };
}

export async function confirmPrice(env: Env, origin: string, destination: string, date: string, aviasalesPerPax: number, now: Date, doFetch: typeof fetch): Promise<ConfirmResult> {
  const vazio = { conferidoEm: null, googleMenor: null, googleMenorCia: null, googleBr: null, googleBrCia: null, googleLink: null };
  if (!env.SERPAPI_KEY) return { conferencia: 'desligado', ...vazio };
  const db = env.DB;
  // teto somado: o uso antigo da SerpApi (painel) também conta
  const antigo = await getUsage(db, 'serpapi', now);
  const meu = await getUsage(db, CONFIRM_SOURCE, now);
  if (antigo.month + meu.month >= SERPAPI_MONTHLY_CEILING) return { conferencia: 'sem_cota', ...vazio };
  if (await reserveCall(db, CONFIRM_SOURCE, CONFIRM_LIMITS, now)) return { conferencia: 'sem_cota', ...vazio };
  const qs = new URLSearchParams({
    engine: 'google_flights',
    departure_id: googleAirports(origin),
    arrival_id: googleAirports(destination),
    outbound_date: date,
    type: '2',
    travel_class: '1',
    adults: '1',
    currency: 'BRL',
    gl: 'br',
    hl: 'pt-BR',
    sort_by: '2',
    api_key: env.SERPAPI_KEY,
  });
  try {
    const body = await fetchJson(doFetch, `${env.DEV_UPSTREAM_URL ? `${env.DEV_UPSTREAM_URL}/serpapi` : 'https://serpapi.com/search.json'}?${qs}`, { timeoutMs: 8000 });
    const r = parseConfirm(body);
    const conferidoEm = now.toISOString();
    if (r.googleMenor === null) return { conferencia: 'sem_dado', ...r, conferidoEm };
    const perto = r.googleMenor <= aviasalesPerPax * (1 + TOLERANCIA) || (r.googleBr !== null && r.googleBr <= aviasalesPerPax * (1 + TOLERANCIA));
    return { conferencia: perto ? 'confirmado' : 'diferente', ...r, conferidoEm };
  } catch {
    return { conferencia: 'erro', ...vazio };
  }
}

/** O mais barato vai para o destaque? Economia de 8% ou mais, ou R$ 50 ou mais por pessoa, frente à companhia brasileira. */
export function cheapestWins(brPerPax: number | null, cheapestPerPax: number): boolean {
  if (brPerPax === null) return true;
  const economia = brPerPax - cheapestPerPax;
  return economia >= DESTAQUE_REAIS || economia >= brPerPax * (DESTAQUE_PCT / 100);
}

const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
const hora = (iso: string) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });

/** Uma frase para o aviso dizendo onde está o preço e se foi conferido (nunca esconde o mais barato). */
export function ondeEsta(c: ConfirmResult, aviasalesPerPax: number): string {
  if (c.conferencia === 'confirmado' && c.conferidoEm) {
    const menor = Math.min(aviasalesPerPax, c.googleMenor ?? Infinity);
    if (c.googleBr !== null && c.googleBrCia && !cheapestWins(c.googleBr, menor)) {
      return `${brl(c.googleBr)} por pessoa no site da ${c.googleBrCia}, em reais (conferido no Google Flights às ${hora(c.conferidoEm)}).`;
    }
    const br = c.googleBr !== null && c.googleBrCia ? ` No site da ${c.googleBrCia}: ${brl(c.googleBr)}.` : '';
    // diz onde o mais barato está de verdade: na Aviasales ou no Google Flights (com a companhia)
    const onde = aviasalesPerPax <= (c.googleMenor ?? Infinity)
      ? 'está na Aviasales, em que alguns vendedores cobram em dólar'
      : `está no Google Flights${c.googleMenorCia ? ` (${c.googleMenorCia})` : ''}`;
    return `Conferido no Google Flights às ${hora(c.conferidoEm)}. O mais barato (${brl(menor)}) ${onde}.${br}`;
  }
  if (c.conferencia === 'diferente' && c.conferidoEm && c.googleMenor !== null) {
    return `No Google Flights às ${hora(c.conferidoEm)}, a partir de ${brl(c.googleMenor)}: o preço pode ter mudado.`;
  }
  return 'Preço visto na Aviasales; não deu para conferir em tempo real agora.';
}
