import type { SearchConfig } from './config';

export interface ManualLink {
  provider: string;
  url: string;
  /** 'documented': formato publicado pelo próprio provedor; 'unofficial': pré-preenchimento sem documentação oficial; 'home': página inicial. */
  kind: 'documented' | 'unofficial' | 'home';
}


export interface Pax {
  adults: number;
  children: number;
  infants: number;
}

const AVIASALES = 'https://www.aviasales.com';

/** Passageiros no formato da Aviasales: adultos, crianças e bebês como dígitos ("2", "21", "211"). */
export function paxCode(p: Pax): string {
  const a = Math.min(9, Math.max(1, p.adults));
  const c = Math.min(9, Math.max(0, p.children));
  const i = Math.min(9, Math.max(0, p.infants));
  return i ? `${a}${c}${i}` : c ? `${a}${c}` : `${a}`;
}

/**
 * Link de compra na Aviasales que abre a BUSCA DA DATA EXATA (e, quando a Data API manda, o BILHETE daquele preço,
 * pelo parâmetro t). Formato atual: www.aviasales.com/search/ORIGEMDDMMDESTINO<pax>?t=...&marker=...
 * O formato antigo (search.aviasales.com/flights/?origin_iata=...) redireciona para a página inicial e perde tudo:
 * nunca mais é gerado (correção de 03/12/2026).
 */
export function aviasalesLink(o: { origin: string; destination: string; date: string; pax: Pax; ticketPath?: string | null; marker?: string }): string {
  const ddmm = `${o.date.slice(8, 10)}${o.date.slice(5, 7)}`;
  let path = `/search/${o.origin}${ddmm}${o.destination}${paxCode(o.pax)}`;
  let query = new URLSearchParams();
  const m = o.ticketPath ? /^\/search\/([A-Z]{3})(\d{4})([A-Z]{3})\d{0,3}(\?.*)?$/.exec(o.ticketPath) : null;
  // só usa o link do bilhete se ele for da mesma rota e data (nunca troca o voo da pessoa)
  if (m && m[1] === o.origin && m[2] === ddmm && m[3] === o.destination) {
    path = `/search/${m[1]}${m[2]}${m[3]}${paxCode(o.pax)}`;
    query = new URLSearchParams(m[4] ? m[4].slice(1) : '');
  }
  if (o.marker) query.set('marker', o.marker);
  const qs = query.toString();
  return `${AVIASALES}${path}${qs ? `?${qs}` : ''}`;
}

/** Converte um link antigo (search.aviasales.com/flights/?...) já gravado no banco para o formato atual. */
export function fixLegacyAviasalesLink(url: string): string {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return url;
  }
  if (u.hostname !== 'search.aviasales.com' || !u.pathname.startsWith('/flights')) return url;
  const q = u.searchParams;
  const origin = q.get('origin_iata') ?? '';
  const destination = q.get('destination_iata') ?? '';
  const date = q.get('depart_date') ?? '';
  if (!/^[A-Z]{3}$/.test(origin) || !/^[A-Z]{3}$/.test(destination) || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return url;
  return aviasalesLink({
    origin,
    destination,
    date,
    pax: { adults: Number(q.get('adults') ?? 1) || 1, children: Number(q.get('children') ?? 0) || 0, infants: Number(q.get('infants') ?? 0) || 0 },
    marker: q.get('marker') ?? undefined,
  });
}

/** Link da Aviasales para uma data da configuração do painel pessoal. */
export function aviasalesSearchLink(cfg: SearchConfig, origin: string, destination: string, date: string, marker?: string, ticketPath?: string | null): string {
  const t = cfg.trip;
  // bebê com assento paga assento: na Aviasales vai como criança; "infants" é só o de colo (sem assento)
  return aviasalesLink({ origin, destination, date, pax: { adults: t.adults, children: t.children + t.infantsInSeat, infants: t.infantsOnLap }, ticketPath, marker });
}

/**
 * Links de pesquisa manual para uma data/destino. Não fazem nenhuma consulta automática:
 * servem para o usuário conferir preços e comprar nos sites oficiais.
 */
export function manualLinks(cfg: SearchConfig, origin: string, destination: string, date: string, marker?: string): ManualLink[] {
  const t = cfg.trip;
  const [y, m, d] = date.split('-');
  const yymmdd = `${y.slice(2)}${m}${d}`;
  const cabinSky = cfg.trip.cabin === 'premium_economy' ? 'premiumeconomy' : cfg.trip.cabin;
  const childAges = Array(t.children).fill('8').concat(Array(t.infantsInSeat + t.infantsOnLap).fill('1'));
  const kayakPax = `${t.adults}adults${t.children ? `/children-${Array(t.children).fill('11').join('-')}` : ''}`;
  const q = `Flights to ${destination} from ${origin} on ${date} one way ${t.adults} adults`;
  return [
    { provider: 'Google Flights', url: `https://www.google.com/travel/flights?hl=pt-BR&curr=BRL&q=${encodeURIComponent(q)}`, kind: 'unofficial' },
    { provider: 'Aviasales', url: aviasalesSearchLink(cfg, origin, destination, date, marker), kind: 'documented' },
    {
      provider: 'Skyscanner',
      url: `https://www.skyscanner.com.br/transporte/passagens-aereas/${origin.toLowerCase()}/${destination.toLowerCase()}/${yymmdd}/?adultsv2=${t.adults}${childAges.length ? `&childrenv2=${childAges.join('|')}` : ''}&cabinclass=${cabinSky}&rtn=0`,
      kind: 'unofficial',
    },
    { provider: 'Kayak', url: `https://www.kayak.com.br/flights/${origin}-${destination}/${date}/${kayakPax}?sort=price_a`, kind: 'unofficial' },
    { provider: 'Decolar', url: `https://www.decolar.com/shop/flights/results/oneway/${origin}/${destination}/${date}/${t.adults}/${t.children}/${t.infantsOnLap}`, kind: 'unofficial' },
    { provider: 'LATAM', url: 'https://www.latamairlines.com/br/pt', kind: 'home' },
    { provider: 'GOL', url: 'https://www.voegol.com.br', kind: 'home' },
    { provider: 'Azul', url: 'https://www.voeazul.com.br', kind: 'home' },
  ];
}

/**
 * Acrescenta o SubID ao marcador de afiliado num link da Aviasales (formato da Travelpayouts: marker=ID.SUBID).
 * Outros links voltam sem alteração. Sem marcador configurado, não há o que identificar.
 */
export function withSubId(url: string, marker: string | undefined, subId: string): string {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return url;
  }
  if (!/(^|\.)aviasales\.com$/.test(u.hostname)) return url;
  const base = (u.searchParams.get('marker') ?? marker ?? '').split('.')[0];
  if (!base) return url;
  u.searchParams.set('marker', `${base}.${subId.replace(/[^A-Za-z0-9_]/g, '')}`);
  return u.toString();
}

/** Moeda em reais na Aviasales (o servidor dela reconhece currency=brl; português não existe lá: só inglês e russo). */
export function emReais(url: string): string {
  try {
    const u = new URL(url);
    if (!/(^|\.)aviasales\.com$/.test(u.hostname)) return url;
    if (!u.searchParams.has('currency')) u.searchParams.set('currency', 'brl');
    return u.toString();
  } catch {
    return url;
  }
}

const LINKS_API = 'https://api.travelpayouts.com/links/v1/create';

/**
 * Link oficial de parceiro (ADR 0017): passa pelo rastreador da Travelpayouts (tp.media), que registra o clique
 * e devolve a pessoa ao mesmo endereço com o marker e o identificador do clique. Conferido em 03/12/2026:
 * o destino final mantém o caminho, o bilhete (t=), a moeda e o idioma.
 * Se faltar configuração ou a API falhar/demorar, usa o link direto com marker e SubID (o formato anterior).
 */
export async function officialPartnerLink(
  env: { TRAVELPAYOUTS_TOKEN?: string; TRAVELPAYOUTS_MARKER?: string; TRAVELPAYOUTS_TRS?: string; DEV_UPSTREAM_URL?: string },
  doFetch: typeof fetch,
  destination: string,
  subId: string,
): Promise<{ url: string; via: 'oficial' | 'direto' }> {
  const clean = subId.replace(/[^A-Za-z0-9_]/g, '');
  const direto = { url: withSubId(destination, env.TRAVELPAYOUTS_MARKER, clean), via: 'direto' as const };
  const marker = Number(env.TRAVELPAYOUTS_MARKER?.split('.')[0]);
  const trs = Number(env.TRAVELPAYOUTS_TRS);
  if (!env.TRAVELPAYOUTS_TOKEN || !Number.isInteger(marker) || marker <= 0 || !Number.isInteger(trs) || trs <= 0) return direto;
  // o rastreador põe o marker sozinho: o destino vai sem ele
  let dest: URL;
  try {
    dest = new URL(destination);
  } catch {
    return direto;
  }
  if (!/(^|\.)aviasales\.com$/.test(dest.hostname)) return direto;
  dest.searchParams.delete('marker');
  try {
    const res = await doFetch(env.DEV_UPSTREAM_URL ? `${env.DEV_UPSTREAM_URL}/links` : LINKS_API, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'X-Access-Token': env.TRAVELPAYOUTS_TOKEN },
      body: JSON.stringify({ trs, marker, shorten: false, links: [{ url: dest.toString(), sub_id: clean }] }),
      signal: AbortSignal.timeout(1500),
    });
    if (!res.ok) return direto;
    const body = (await res.json()) as { result?: { links?: { code?: string; partner_url?: string }[] } };
    const link = body.result?.links?.[0];
    if (link?.code === 'success' && typeof link.partner_url === 'string' && link.partner_url.startsWith('https://tp.media/r?')) {
      return { url: link.partner_url, via: 'oficial' };
    }
  } catch {
    // timeout ou rede: segue com o link direto
  }
  return direto;
}
