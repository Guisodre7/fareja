/**
 * Evolução diária das taxas da Fase 0 (pedido do CEO, 04/12/2026). O cálculo cresce com dias × dados, então
 * fica no cron e o admin só lê. Cada linha é o que a medição sabia até o fim daquele dia.
 * Por rodada, UM retrato só (o cálculo é pesado e o cron roda a cada 5 min): primeiro o dia corrente, se o
 * último tem mais de 1 h; senão, um dia passado dos últimos DIAS_EVOLUCAO (o que falta, o que foi gravado antes
 * do fim do dia + FOLGA, ou o de outra versão da conta). Só os últimos 30 dias: as séries carregadas cobrem
 * 120 dias, e cada retrato precisa da história de antes dele.
 */
import { loadSeries } from './metrics';
import { retratoDoDia, type DiaEvolucao } from './metrics-flex';

const DAY = 86_400_000;
const HORA = 3_600_000;
/** Suba quando a conta das taxas mudar: as linhas antigas são refeitas, uma por rodada. */
export const VERSAO_EVOLUCAO = 1;

export const DIAS_EVOLUCAO = 30;
/** Um dia passado só fica final quando gravado pelo menos 15 min depois da meia-noite: a rodada que começou
 *  antes da meia-noite grava os preços dela depois. */
const FOLGA = 15 * 60_000;

const fimDoDia = (dia: string) => Date.parse(`${dia}T00:00:00Z`) + DAY - 1;

export async function registrarEvolucao(db: D1Database, now: Date): Promise<string[]> {
  const hoje = now.toISOString().slice(0, 10);
  const salvos = new Map(
    (await db.prepare('SELECT dia, dados, atualizado_em FROM fase0_evolucao').all<{ dia: string; dados: string; atualizado_em: string }>()).results.map((r) => {
      let versao = 0;
      try {
        versao = JSON.parse(r.dados).versao ?? 0;
      } catch {
        /* linha estragada: refaz */
      }
      return [r.dia, { versao, em: Date.parse(r.atualizado_em) || 0 }]; // data ilegível conta como velha
    }),
  );
  // primeira observação: com o índice de observed_at (migration 0021) é uma leitura só
  const primeiro = (await db.prepare('SELECT observed_at AS t FROM research_observations ORDER BY observed_at LIMIT 1').first<{ t: string }>())?.t;
  if (!primeiro) return [];
  let dia: string | null = null;
  const h = salvos.get(hoje);
  if (!h || h.versao !== VERSAO_EVOLUCAO || now.getTime() - h.em >= HORA) dia = hoje;
  else {
    const hojeMs = Date.parse(`${hoje}T00:00:00Z`);
    const inicio = Math.max(Date.parse(`${primeiro.slice(0, 10)}T00:00:00Z`), hojeMs - DIAS_EVOLUCAO * DAY);
    for (let d = inicio; d < hojeMs; d += DAY) {
      const x = new Date(d).toISOString().slice(0, 10);
      const r = salvos.get(x);
      if (!r || r.versao !== VERSAO_EVOLUCAO || r.em < fimDoDia(x) + FOLGA) {
        dia = x;
        break;
      }
    }
  }
  if (!dia) return []; // rodada sem trabalho: nem carrega as séries
  const { series, truncado } = await loadSeries(db, now);
  const stmt = db.prepare('INSERT INTO fase0_evolucao (dia, dados, atualizado_em) VALUES (?, ?, ?) ON CONFLICT(dia) DO UPDATE SET dados = excluded.dados, atualizado_em = excluded.atualizado_em');
  const { dia: _d, ...taxas } = retratoDoDia(series, dia === hoje ? now : new Date(fimDoDia(dia)));
  await stmt.bind(dia, JSON.stringify({ versao: VERSAO_EVOLUCAO, ...taxas, ...(truncado ? { truncado: true } : {}) }), now.toISOString()).run();
  return [dia];
}

export async function lerEvolucao(db: D1Database, dias = DIAS_EVOLUCAO): Promise<(DiaEvolucao & { truncado?: boolean })[]> {
  const { results } = await db.prepare('SELECT dia, dados FROM fase0_evolucao ORDER BY dia DESC LIMIT ?').bind(dias).all<{ dia: string; dados: string }>();
  return results.reverse().flatMap((r) => {
    try {
      const { versao, ...taxas } = JSON.parse(r.dados);
      // linha de outra versão da conta ainda não refeita: fora, para não misturar fórmulas na mesma tabela
      return versao === VERSAO_EVOLUCAO ? [{ dia: r.dia, ...taxas }] : [];
    } catch {
      return [];
    }
  });
}
