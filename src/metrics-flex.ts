/**
 * Fase 0, medidas do que o produto faz de verdade (pedido do CEO de 04/12/2026, ADR 0019).
 * Ao lado da régua por data fixa (metrics.ts), duas medidas novas, com as mesmas faixas de antecedência:
 *
 * 1. Taxa com flexibilidade: quem acompanha uma data aceita a janela de ±3 dias em volta dela (o app tem
 *    "mês inteiro" e "dias X a Y"), e a medição já consulta pelo código da cidade (todos os aeroportos dela).
 *    Resultado: o menor preço da janela caiu pelo menos 5% E pelo menos R$ 50 por pessoa abaixo do menor
 *    preço da janela no momento em que a pessoa começaria a acompanhar, antes da partida. O conjunto de datas
 *    fica fixo no momento de começar (só as que já tinham preço): uma data medida pela primeira vez depois
 *    não conta como queda (correção da Receita, 04/12/2026).
 * 2. Acerto da "hora boa": quando o preço de uma data, no momento de começar, está no quartil mais baixo de
 *    tudo o que já medimos para aquela janela (com amostra mínima), o sinal "compre agora" acerta se o preço
 *    daquela data NÃO caiu 5% ou mais depois, até a partida. Sempre ao lado da linha de base sem sinal (o
 *    mesmo acerto para todos os momentos de começar, com ou sem sinal), e só vale com janelas fechadas.
 *
 * Os momentos de começar (um por dia) se sobrepõem; por isso cada medida também conta janelas distintas
 * (rota + data acompanhada), e a economia mediana usa um valor por janela.
 *
 * Nada aqui é estimativa de mercado: só o que a medição registrou (research_observations).
 */
import { LEAD_BANDS, PRODUCT_MIN_LEAD, resultRate, type Rate, type Series } from './metrics';

const DAY = 86_400_000;
const dayMs = (d: string) => Date.parse(`${d}T00:00:00Z`);
const rateOf = (b: { activations: number; results: number }): Rate => ({ ...b, rate: b.activations ? b.results / b.activations : null });

/** Último preço visto até o instante t (pontos em ordem de tempo). */
function priceAt(points: { t: number; price: number }[], t: number): number | null {
  let p: number | null = null;
  for (const x of points) {
    if (x.t <= t) p = x.price;
    else break;
  }
  return p;
}

interface Band {
  closed: { activations: number; results: number };
  open: { activations: number; results: number };
}
const novasFaixas = (): Band[] => LEAD_BANDS.map(() => ({ closed: { activations: 0, results: 0 }, open: { activations: 0, results: 0 } }));
const faixa = (lead: number) => LEAD_BANDS.findIndex((b) => Math.max(0, lead) >= b.min && Math.max(0, lead) <= b.max);

function resumo(bands: Band[]) {
  const soma = (k: 'closed' | 'open') =>
    bands.reduce((acc, b, i) => (LEAD_BANDS[i].min >= PRODUCT_MIN_LEAD ? { activations: acc.activations + b[k].activations, results: acc.results + b[k].results } : acc), { activations: 0, results: 0 });
  return {
    byLead: bands.map((b, i) => ({ band: LEAD_BANDS[i].id, closed: rateOf(b.closed), open: rateOf(b.open) })),
    atende: { closed: rateOf(soma('closed')), open: rateOf(soma('open')) },
  };
}

const mediana = (xs: number[]) => {
  const o = [...xs].sort((a, b) => a - b);
  return o.length ? (o.length % 2 ? o[(o.length - 1) / 2] : (o[o.length / 2 - 1] + o[o.length / 2]) / 2) : null;
};

/** Janelas distintas (rota + data acompanhada), só 7+ dias: quantas tiveram ativação e quantas, acerto. */
interface Janelas {
  closed: { janelas: number; comAcerto: number };
  open: { janelas: number; comAcerto: number };
}
const novasJanelas = (): Janelas => ({ closed: { janelas: 0, comAcerto: 0 }, open: { janelas: 0, comAcerto: 0 } });

function porRota(series: Series[]) {
  const rotas = new Map<string, Map<string, { t: number; price: number }[]>>();
  for (const s of series) {
    if (!s.points.length) continue;
    const m = rotas.get(s.routeKey) ?? new Map();
    m.set(s.departDate, s.points.map((p) => ({ t: Date.parse(p.t), price: p.price })).sort((a, b) => a.t - b.t));
    rotas.set(s.routeKey, m);
  }
  return rotas;
}

export interface FlexOptions {
  windowDays?: number;
  minPct?: number;
  minReais?: number;
}

/** Taxa com flexibilidade (janela de ±3 dias), por antecedência. Também a economia mediana por pessoa nos acertos. */
export function flexResultRate(series: Series[], now: Date, opts: FlexOptions = {}) {
  const w = opts.windowDays ?? 3;
  const fator = 1 - (opts.minPct ?? 5) / 100;
  const minReais = opts.minReais ?? 50;
  const nowMs = now.getTime();
  const hoje = dayMs(now.toISOString().slice(0, 10));
  const bands = novasFaixas();
  const janelas = novasJanelas();
  const economias: number[] = []; // um valor por janela distinta: a mediana das economias dos seus acertos
  for (const datas of porRota(series).values()) {
    const lista = [...datas.keys()].sort();
    for (const d of lista) {
      const dMs = dayMs(d);
      const janela = lista.filter((x) => Math.abs(dayMs(x) - dMs) <= w * DAY);
      const ultimo = Math.max(...janela.map(dayMs));
      const fechada = ultimo <= hoje;
      // menor preço no instante t, só entre as datas do conjunto que ainda não partiram
      const menor = (conjunto: string[], t: number) => {
        let m: number | null = null;
        for (const x of conjunto) {
          if (dayMs(x) <= t) continue;
          const p = priceAt(datas.get(x)!, t);
          if (p !== null && (m === null || p < m)) m = p;
        }
        return m;
      };
      const mudancas = [...new Set(janela.flatMap((x) => datas.get(x)!.map((p) => p.t)))].sort((a, b) => a - b);
      const primeiro = Date.parse(`${new Date(Math.min(...mudancas)).toISOString().slice(0, 10)}T12:00:00Z`);
      const daJanela: number[] = [];
      let ativada = false;
      for (let act = primeiro; act < dMs && act <= nowMs; act += DAY) {
        // conjunto fixo: as datas da janela que já tinham preço no momento de começar
        const conjunto = janela.filter((x) => dayMs(x) > act && priceAt(datas.get(x)!, act) !== null);
        const base = menor(conjunto, act);
        if (base === null) continue;
        const lead = Math.floor((dMs - act) / DAY);
        const b = bands[faixa(lead)];
        const alvo = fechada ? b.closed : b.open;
        alvo.activations++;
        let melhor = 0;
        for (const t of mudancas) {
          if (t <= act || t > nowMs || t >= ultimo) continue;
          const m = menor(conjunto, t);
          if (m !== null && m <= base * fator && base - m >= minReais) melhor = Math.max(melhor, base - m);
        }
        if (melhor > 0) alvo.results++;
        if (lead >= PRODUCT_MIN_LEAD) {
          ativada = true;
          if (melhor > 0) daJanela.push(melhor);
        }
      }
      if (ativada) {
        const j = fechada ? janelas.closed : janelas.open;
        j.janelas++;
        if (daJanela.length) {
          j.comAcerto++;
          economias.push(mediana(daJanela)!);
        }
      }
    }
  }
  const med = mediana(economias);
  return { ...resumo(bands), janelas, economiaMedianaPorPessoa: med, economiaMedianaGrupo4: med === null ? null : med * 4, acertos: economias.length };
}

export interface HoraBoaOptions {
  windowDays?: number;
  minAmostra?: number;
  quartil?: number;
  minPct?: number;
}

/** Acerto do sinal "hora boa de comprar", por antecedência: sinais dados e quantos acertaram. */
export function horaBoaAccuracy(series: Series[], now: Date, opts: HoraBoaOptions = {}) {
  const w = opts.windowDays ?? 3;
  const minAmostra = opts.minAmostra ?? 12;
  const q = opts.quartil ?? 0.25;
  const fator = 1 - (opts.minPct ?? 5) / 100;
  const nowMs = now.getTime();
  const hoje = dayMs(now.toISOString().slice(0, 10));
  const bands = novasFaixas();
  const base0 = novasFaixas(); // linha de base sem sinal: todo momento de começar, com ou sem sinal
  const janelas = novasJanelas();
  let semAmostra = 0;
  for (const datas of porRota(series).values()) {
    const lista = [...datas.keys()].sort();
    for (const d of lista) {
      const dMs = dayMs(d);
      const pts = datas.get(d)!;
      const janela = lista.filter((x) => Math.abs(dayMs(x) - dMs) <= w * DAY);
      const primeiro = Date.parse(`${new Date(pts[0].t).toISOString().slice(0, 10)}T12:00:00Z`);
      const fechada = dMs <= hoje;
      let sinais = 0;
      let acertos = 0;
      for (let act = primeiro; act < dMs && act <= nowMs; act += DAY) {
        const base = priceAt(pts, act);
        if (base === null) continue;
        const lead = Math.floor((dMs - act) / DAY);
        const caiuDepois = pts.some((p) => p.t > act && p.t < dMs && p.t <= nowMs && p.price <= base * fator);
        const b0 = base0[faixa(lead)];
        const alvo0 = fechada ? b0.closed : b0.open;
        alvo0.activations++;
        if (!caiuDepois) alvo0.results++;
        // tudo o que medimos na janela até agora (cada mudança de preço é uma observação)
        const hist = janela.flatMap((x) => datas.get(x)!.filter((p) => p.t <= act).map((p) => p.price)).sort((a, b) => a - b);
        if (hist.length < minAmostra) {
          semAmostra++;
          continue;
        }
        const corte = hist[Math.floor((hist.length - 1) * q)];
        if (base > corte) continue; // não é hora boa: sem sinal
        const b = bands[faixa(lead)];
        const alvo = fechada ? b.closed : b.open;
        alvo.activations++;
        if (!caiuDepois) alvo.results++;
        if (lead >= PRODUCT_MIN_LEAD) {
          sinais++;
          if (!caiuDepois) acertos++;
        }
      }
      if (sinais) {
        const j = fechada ? janelas.closed : janelas.open;
        j.janelas++;
        if (acertos * 2 > sinais) j.comAcerto++; // a janela acerta quando a maioria dos seus sinais acertou
      }
    }
  }
  return { ...resumo(bands), linhaDeBase: resumo(base0), janelas, semAmostra };
}

/** Horizonte de observação disponível (dias desde a primeira medição), para não comparar com a meta antes da hora. */
export function horizonteDias(series: Series[], now: Date): number {
  const primeiro = Math.min(...series.flatMap((s) => s.points.map((p) => Date.parse(p.t))));
  return Number.isFinite(primeiro) ? Math.floor((now.getTime() - primeiro) / DAY) : 0;
}

/**
 * Evolução diária (pedido do CEO, 04/12/2026): para cada dia, as taxas 7+ dias (fechadas e parciais somadas)
 * recalculadas só com o que tinha sido medido até o fim daquele dia. Data fixa e com flexibilidade, 5% e 10%.
 */
export interface DiaEvolucao {
  dia: string;
  fixa5: Rate;
  fixa10: Rate;
  flex5: Rate;
  flex10: Rate;
}

/** Retrato de um dia: as quatro taxas com o que tinha sido medido até `ate`. */
export function retratoDoDia(series: Series[], ate: Date): DiaEvolucao {
  const iso = ate.toISOString();
  const parcial = series.map((s) => ({ ...s, points: s.points.filter((p) => p.t <= iso) })).filter((s) => s.points.length);
  const total = (a: { closed: Rate; open: Rate }): Rate => rateOf({ activations: a.closed.activations + a.open.activations, results: a.closed.results + a.open.results });
  return {
    dia: iso.slice(0, 10),
    fixa5: total(resultRate(parcial, ate, 5).atende),
    fixa10: total(resultRate(parcial, ate, 10).atende),
    flex5: total(flexResultRate(parcial, ate, { minPct: 5 }).atende),
    flex10: total(flexResultRate(parcial, ate, { minPct: 10 }).atende),
  };
}
