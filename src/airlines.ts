/**
 * Companhias aéreas (ADR 0018). As brasileiras ganham o botão principal "Comprar no site da <companhia>":
 * a família confia, paga em reais, Pix ou parcelado, e o site é em português.
 * Nenhuma das três documenta link com rota e data preenchidas (pesquisado em 03/12/2026), então o site
 * abre na página inicial e a tela diz exatamente o que preencher. Com a Awin aprovada, o clique passa pelo
 * link de afiliado dela (configuração AWIN_AFFILIATE_ID + AWIN_MIDS).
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
export function airlineLink(a: Airline & { site: string }, env: { AWIN_AFFILIATE_ID?: string; AWIN_MIDS?: string }, clickRef?: string): { url: string; via: 'awin' | 'direto' } {
  let mids: Record<string, string> = {};
  try {
    mids = env.AWIN_MIDS ? JSON.parse(env.AWIN_MIDS) : {};
  } catch {
    mids = {};
  }
  const mid = mids[a.code];
  if (!env.AWIN_AFFILIATE_ID || !mid || !/^\d+$/.test(String(mid)) || !/^\d+$/.test(env.AWIN_AFFILIATE_ID)) return { url: a.site, via: 'direto' };
  const q = new URLSearchParams({ awinmid: String(mid), awinaffid: env.AWIN_AFFILIATE_ID, ued: a.site });
  if (clickRef) q.set('clickref', clickRef.replace(/[^A-Za-z0-9_]/g, ''));
  return { url: `https://www.awin1.com/cread.php?${q}`, via: 'awin' };
}
