/**
 * Companhias aéreas (ADR 0018). As brasileiras ganham o botão principal "Comprar no site da <companhia>":
 * a família confia, paga em reais, Pix ou parcelado, e o site é em português.
 * Nenhuma das três documenta link com rota e data preenchidas. Os formatos abaixo (usados por metabuscadores)
 * NÃO puderam ser verificados daqui: os três sites bloqueiam acesso automatizado (Akamai, 403). Cada um só é
 * usado depois de conferido num navegador de verdade, ligado pela chave CIAS_VERIFICADAS (ex.: "G3,AD").
 * Sem isso, o botão principal é o voo na Aviasales e o site da companhia fica como opção, na página inicial.
 * Com a Awin aprovada, o clique passa pelo link de afiliado dela (AWIN_AFFILIATE_ID + AWIN_MIDS).
 */
export interface Airline {
  code: string;
  nome: string;
  site?: string;
  brasileira?: boolean;
}

const LISTA: Airline[] = [
  { code: 'G3', nome: 'GOL', site: 'https://www.voegol.com.br/', brasileira: true },
  { code: 'AD', nome: 'Azul', site: 'https://www.voeazul.com.br/', brasileira: true },
  { code: 'LA', nome: 'LATAM', site: 'https://www.latamairlines.com/br/pt', brasileira: true },
  { code: 'JJ', nome: 'LATAM', site: 'https://www.latamairlines.com/br/pt', brasileira: true },
  { code: '2Z', nome: 'Voepass', brasileira: false },
  { code: 'TP', nome: 'TAP' },
  { code: 'AR', nome: 'Aerolíneas Argentinas' },
  { code: 'CM', nome: 'Copa Airlines' },
  { code: 'AA', nome: 'American Airlines' },
  { code: 'UA', nome: 'United' },
  { code: 'DL', nome: 'Delta' },
  { code: 'AF', nome: 'Air France' },
  { code: 'KL', nome: 'KLM' },
  { code: 'IB', nome: 'Iberia' },
  { code: 'UX', nome: 'Air Europa' },
  { code: 'AV', nome: 'Avianca' },
  { code: 'H2', nome: 'SKY Airline' },
  { code: 'JA', nome: 'JetSMART' },
];
const POR_CODIGO = new Map(LISTA.map((a) => [a.code, a]));

export const airline = (code: string | null | undefined): Airline | null => (code ? POR_CODIGO.get(code.toUpperCase()) ?? { code, nome: code } : null);

/** Companhia brasileira com site conhecido (recebe o botão principal). */
export function brazilianAirline(code: string | null | undefined): (Airline & { site: string }) | null {
  const a = airline(code);
  return a?.brasileira && a.site ? (a as Airline & { site: string }) : null;
}

/**
 * Link de afiliado da Awin (formato público cread.php: awinmid = anunciante, awinaffid = nós, ued = destino).
 * Só com a Awin aprovada e configurada; senão, o próprio site.
 */
export function airlineLink(a: Airline & { site: string }, env: { AWIN_AFFILIATE_ID?: string; AWIN_MIDS?: string }, clickRef?: string, destino: string = a.site): { url: string; via: 'awin' | 'direto' } {
  let mids: Record<string, string> = {};
  try {
    mids = env.AWIN_MIDS ? JSON.parse(env.AWIN_MIDS) : {};
  } catch {
    mids = {};
  }
  const mid = mids[a.code];
  if (!env.AWIN_AFFILIATE_ID || !mid || !/^\d+$/.test(String(mid)) || !/^\d+$/.test(env.AWIN_AFFILIATE_ID)) return { url: destino, via: 'direto' };
  const q = new URLSearchParams({ awinmid: String(mid), awinaffid: env.AWIN_AFFILIATE_ID, ued: destino });
  if (clickRef) q.set('clickref', clickRef.replace(/[^A-Za-z0-9_]/g, ''));
  return { url: `https://www.awin1.com/cread.php?${q}`, via: 'awin' };
}

export interface BuscaCia {
  origin: string;
  destination: string;
  date: string; // AAAA-MM-DD
  adults: number;
  children: number;
  infants: number;
}

/** Busca preenchida no site da companhia (formato não documentado; só com CIAS_VERIFICADAS). */
export function airlineSearchUrl(code: string, b: BuscaCia): string | null {
  const [y, m, d] = b.date.split('-');
  switch (code.toUpperCase()) {
    case 'AD': {
      const q = new URLSearchParams();
      q.set('c[0].ds', b.origin);
      q.set('c[0].std', `${m}/${d}/${y}`);
      q.set('c[0].as', b.destination);
      let i = 0;
      for (const [t, n] of [['ADT', b.adults], ['CHD', b.children], ['INF', b.infants]] as const) {
        if (!n) continue;
        q.set(`p[${i}].t`, t);
        q.set(`p[${i}].c`, String(n));
        q.set(`p[${i}].cp`, 'false');
        i++;
      }
      q.set('f.dl', '3');
      q.set('f.dr', '3');
      q.set('cc', 'BRL');
      return `https://www.voeazul.com.br/br/pt/home/selecao-voo?${q}`;
    }
    case 'G3':
      return `https://b2c.voegol.com.br/compra/busca-parceiros?${new URLSearchParams({ pv: 'br', tipo: 'DF', de: b.origin, para: b.destination, ida: `${d}-${m}-${y}`, ADT: String(b.adults), CHD: String(b.children), INF: String(b.infants) })}`;
    case 'LA':
    case 'JJ':
      return `https://www.latamairlines.com/br/pt/oferta-voos?${new URLSearchParams({ origin: b.origin, outbound: `${b.date}T12:00:00.000Z`, destination: b.destination, inbound: 'null', adt: String(b.adults), chd: String(b.children), inf: String(b.infants), trip: 'OW', cabin: 'Economy', redemption: 'false', sort: 'RECOMMENDED' })}`;
    default:
      return null;
  }
}

/** A busca preenchida desta companhia já foi conferida num navegador de verdade? */
export function airlineSearchVerified(code: string | null | undefined, env: { CIAS_VERIFICADAS?: string }): boolean {
  if (!code) return false;
  const lista = (env.CIAS_VERIFICADAS ?? '').toUpperCase().split(/[\s,;]+/).filter(Boolean);
  const c = code.toUpperCase();
  return lista.includes(c) || ((c === 'JJ' || c === 'LA') && (lista.includes('LA') || lista.includes('JJ')));
}
