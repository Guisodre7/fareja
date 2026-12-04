/**
 * Evolução diária das taxas da Fase 0 (pedido do CEO, 04/12/2026). O cálculo cresce com dias × dados, então
 * fica no cron e o admin só lê. Cada linha é o que a medição sabia até o fim daquele dia.
 * Por rodada: o dia corrente no máximo uma vez por hora, e no máximo um dia passado (o que falta, o que ficou
 * parado antes do fim do dia ou o que foi calculado com outra versão da conta).
 */
import { loadSeries } from './metrics';
import { retratoDoDia, type DiaEvolucao } from './metrics-flex';

const DAY = 86_400_000;
const HORA = 3_600_000;
/** Suba quando a conta das taxas mudar: as linhas antigas são refeitas, uma por rodada. */
export const VERSAO_EVOLUCAO = 1;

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
  const primeiro = (await db.prepare('SELECT MIN(observed_at) AS t FROM research_observations').first<{ t: string | null }>())?.t;
  if (!primeiro) return [];
  const dias: string[] = [];
  const h = salvos.get(hoje);
  if (!h || h.versao !== VERSAO_EVOLUCAO || now.getTime() - h.em >= HORA) dias.push(hoje);
  for (let d = Date.parse(`${primeiro.slice(0, 10)}T00:00:00Z`); d < Date.parse(`${hoje}T00:00:00Z`); d += DAY) {
    const dia = new Date(d).toISOString().slice(0, 10);
    const r = salvos.get(dia);
    if (!r || r.versao !== VERSAO_EVOLUCAO || r.em < fimDoDia(dia)) {
      dias.push(dia);
      break;
    }
  }
  if (!dias.length) return []; // rodada sem trabalho: nem carrega as séries
  const { series } = await loadSeries(db, now);
  const stmt = db.prepare('INSERT INTO fase0_evolucao (dia, dados, atualizado_em) VALUES (?, ?, ?) ON CONFLICT(dia) DO UPDATE SET dados = excluded.dados, atualizado_em = excluded.atualizado_em');
  await db.batch(
    dias.map((dia) => {
      const ate = dia === hoje ? now : new Date(fimDoDia(dia));
      const { dia: _d, ...taxas } = retratoDoDia(series, ate);
      return stmt.bind(dia, JSON.stringify({ versao: VERSAO_EVOLUCAO, ...taxas }), now.toISOString());
    }),
  );
  return dias;
}

export async function lerEvolucao(db: D1Database, dias = 60): Promise<DiaEvolucao[]> {
  const { results } = await db.prepare('SELECT dia, dados FROM fase0_evolucao ORDER BY dia DESC LIMIT ?').bind(dias).all<{ dia: string; dados: string }>();
  return results.reverse().flatMap((r) => {
    try {
      const { versao: _v, ...taxas } = JSON.parse(r.dados);
      return [{ dia: r.dia, ...taxas }];
    } catch {
      return [];
    }
  });
}
