import type { SearchConfig } from './config';

export interface ManualLink {
  provider: string;
  url: string;
  /** 'documented': formato publicado pelo próprio provedor; 'unofficial': pré-preenchimento sem documentação oficial; 'home': página inicial. */
  kind: 'documented' | 'unofficial' | 'home';
}

const TRIP_CLASS: Record<string, number> = { economy: 0, premium_economy: 0, business: 1, first: 2 };

/** Link de busca da Aviasales no formato documentado pela Travelpayouts (search.aviasales.com/flights/?...). */
export function aviasalesSearchLink(cfg: SearchConfig, origin: string, destination: string, date: string, marker?: string): string {
  const t = cfg.trip;
  const qs = new URLSearchParams({
    origin_iata: origin,
    destination_iata: destination,
    depart_date: date,
    one_way: 'true',
    adults: String(t.adults),
    children: String(t.children),
    infants: String(t.infantsOnLap + t.infantsInSeat),
    trip_class: String(TRIP_CLASS[t.cabin] ?? 0),
  });
  if (marker) qs.set('marker', marker);
  return `https://search.aviasales.com/flights/?${qs}`;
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
