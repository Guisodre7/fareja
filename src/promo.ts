/**
 * ADR 0021 — promoção fora da janela. Gatilho validado pela Receita com 5 correções (05/12/2026):
 * data da mesma rota, fora das datas da viagem, a até 15 dias delas, com 7+ dias de antecedência, que
 * tinha preço 24 h antes e CAIU 20% ou mais desde então (data nova não "caiu"), e que está
 * 30% ou mais e pelo menos R$ 50 por pessoa abaixo do menor preço das datas da pessoa,
 * OU abaixo do teto da pessoa E abaixo do menor preço das datas dela.
 * Fica desligado até PROMO_FORA_JANELA = "1" (Receita validou os números e o CEO decidiu o padrão).
 */
import type { Env } from './env';
import { tripAccepts, type TripRow } from './targets';

export const PROMO_QUEDA_24H = 0.2;
export const PROMO_ABAIXO_JANELA = 0.3;
export const PROMO_MIN_REAIS = 50;
export const PROMO_DISTANCIA_DIAS = 15;
export const PROMO_INTERVALO_DIAS = 7;
const DAY = 86_400_000;

export interface Promo {
  data: string;
  porPessoa: number;
  antes: number;
  menorDaJanela: number;
}

type Preco = { depart_date: string; price_per_pax: number };
type ViagemPromo = Pick<TripRow, 'month' | 'day_from' | 'day_to' | 'max_per_pax'> & { promo_fora?: number | null; last_promo_at?: string | null };

/** A pessoa quer o aviso? Escolha dela; sem escolha, o padrão (PROMO_PADRAO: "todos" | "janela" | "nenhum"). */
export function promoLigada(t: ViagemPromo, env: Pick<Env, 'PROMO_FORA_JANELA' | 'PROMO_PADRAO'>): boolean {
  if (env.PROMO_FORA_JANELA !== '1') return false;
  if (t.promo_fora === 1) return true;
  if (t.promo_fora === 0) return false;
  const padrao = env.PROMO_PADRAO ?? 'nenhum';
  if (padrao === 'todos') return true;
  // "janela": quem escolheu uma faixa de dias (mais de um dia); data fixa fica de fora
  if (padrao === 'janela') return t.day_from !== null && t.day_to !== null && t.day_to > t.day_from;
  return false;
}

const ms = (d: string) => Date.parse(`${d}T00:00:00Z`);

/**
 * A promoção desta viagem agora, se houver (a de maior economia). `antes` = preço de cada data 24 h atrás
 * (só datas que JÁ tinham preço); `jaAvisadas` = datas que já viraram aviso de promoção (nunca de novo).
 */
export function detectarPromo(t: ViagemPromo, agora: Preco[], antes: Map<string, number>, hoje: string, now: Date, jaAvisadas: Set<string> = new Set()): Promo | null {
  // viagem do mês inteiro: tudo já está "dentro"; não há fora
  if (t.day_from === null && t.day_to === null) return null;
  if (t.last_promo_at && now.getTime() - Date.parse(t.last_promo_at) < PROMO_INTERVALO_DIAS * DAY) return null;
  const dentro = agora.filter((p) => tripAccepts(t, p.depart_date, hoje));
  if (!dentro.length) return null;
  const menor = Math.min(...dentro.map((p) => p.price_per_pax));
  const ini = ms(`${t.month}-${String(t.day_from ?? 1).padStart(2, '0')}`);
  const fim = t.day_to !== null ? ms(`${t.month}-${String(t.day_to).padStart(2, '0')}`) : Infinity;
  let melhor: Promo | null = null;
  for (const p of agora) {
    if (tripAccepts(t, p.depart_date, hoje) || jaAvisadas.has(p.depart_date)) continue;
    const d = ms(p.depart_date);
    const distancia = d < ini ? (ini - d) / DAY : (d - fim) / DAY;
    if (distancia > PROMO_DISTANCIA_DIAS || (d - ms(hoje)) / DAY < 7) continue;
    const b = antes.get(p.depart_date);
    if (b === undefined) continue; // data nova (ou que voltou): não "caiu"
    const preco = p.price_per_pax;
    if (preco > b * (1 - PROMO_QUEDA_24H)) continue;
    const bemAbaixo = preco <= menor * (1 - PROMO_ABAIXO_JANELA) && menor - preco >= PROMO_MIN_REAIS;
    const abaixoDoTeto = t.max_per_pax !== null && preco < t.max_per_pax && preco < menor;
    if (!bemAbaixo && !abaixoDoTeto) continue;
    if (!melhor || preco < melhor.porPessoa) melhor = { data: p.depart_date, porPessoa: preco, antes: b, menorDaJanela: menor };
  }
  return melhor;
}
