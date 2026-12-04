/** Evolução diária da Fase 0 (pedido do CEO de 04/12/2026). Dados SINTÉTICOS. */
import { describe, expect, it } from 'vitest';
import { lerEvolucao, registrarEvolucao } from '../src/evolucao';
import { retratoDoDia } from '../src/metrics-flex';
import type { Series } from '../src/metrics';
import { testEnv } from './helpers/env';

const s = (departDate: string, pts: [string, number][]): Series => ({ routeKey: 'A-B', departDate, points: pts.map(([t, price]) => ({ t, price })) });
// cai 10% em 03/12 às 10h: quem começou de 30/11 a 02/12 (às 12h) viu a queda
const serie = s('2027-01-10', [['2026-11-30T10:00:00Z', 1000], ['2026-12-03T10:00:00Z', 900]]);

async function comSerie() {
  const env = testEnv();
  const ins = env.DB.prepare('INSERT INTO research_observations (route_key, origin, destination, depart_date, observed_at, price_per_pax, currency) VALUES (?,?,?,?,?,?,?)');
  for (const p of serie.points) await ins.bind('A-B', 'A', 'B', serie.departDate, p.t, p.price, 'BRL').run();
  return env;
}

describe('evolução diária', () => {
  it('o retrato de um dia usa só o que tinha sido medido até o fim dele', () => {
    const d2 = retratoDoDia([serie], new Date('2026-12-02T23:59:59.999Z'));
    expect(d2.fixa5).toMatchObject({ activations: 3, results: 0 }); // 30/11, 01 e 02/12; a queda ainda não existia
    const d4 = retratoDoDia([serie], new Date('2026-12-04T15:00:00Z'));
    expect(d4.fixa5).toMatchObject({ activations: 5, results: 3 }); // 03 e 04/12 já começam no preço novo
    expect(d4.fixa10.results).toBe(3);
    expect(d4.flex10.results).toBe(3);
  });

  it('o cron grava um retrato por rodada: hoje de hora em hora, depois os dias passados; o admin lê', async () => {
    const env = await comSerie();
    const at = (iso: string) => registrarEvolucao(env.DB, new Date(iso));
    expect(await at('2026-12-04T15:00:00Z')).toEqual(['2026-12-04']);
    expect(await at('2026-12-04T15:05:00Z')).toEqual(['2026-11-30']);
    expect(await at('2026-12-04T15:10:00Z')).toEqual(['2026-12-01']);
    expect(await at('2026-12-04T15:15:00Z')).toEqual(['2026-12-02']);
    expect(await at('2026-12-04T15:20:00Z')).toEqual(['2026-12-03']);
    expect(await at('2026-12-04T15:25:00Z')).toEqual([]); // nada a fazer
    expect(await at('2026-12-04T16:01:00Z')).toEqual(['2026-12-04']);
    const lidos = await lerEvolucao(env.DB);
    expect(lidos.map((d) => d.dia)).toEqual(['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04']);
    expect(lidos[2].fixa5.results).toBe(0);
    expect(lidos.at(-1)!.fixa5).toEqual(retratoDoDia([serie], new Date('2026-12-04T16:01:00Z')).fixa5);
    expect(lidos.at(-1)).not.toHaveProperty('versao');
  });

  it('o dia gravado antes da meia-noite (ou logo depois) é refeito com o fim do dia', async () => {
    const env = await comSerie();
    const at = (iso: string) => registrarEvolucao(env.DB, new Date(iso));
    await at('2026-12-02T23:05:00Z'); // hoje = 02/12
    for (const m of ['10', '15', '20']) await at(`2026-12-02T23:${m}:00Z`); // 30/11 e 01/12
    expect(await at('2026-12-03T00:05:00Z')).toEqual(['2026-12-03']);
    expect(await at('2026-12-03T00:10:00Z')).toEqual(['2026-12-02']); // gravado às 00:10: ainda na folga de 15 min
    expect(await at('2026-12-03T00:20:00Z')).toEqual(['2026-12-02']); // agora sim fica final
    expect(await at('2026-12-03T00:25:00Z')).toEqual([]);
  });

  it('só os últimos 30 dias entram', async () => {
    const env = await comSerie();
    const at = (iso: string) => registrarEvolucao(env.DB, new Date(iso));
    const feitos = new Set<string>();
    for (let i = 0; i < 40; i++) for (const d of await at(new Date(Date.parse('2027-01-09T10:00:00Z') + i * 300_000).toISOString())) feitos.add(d);
    expect([...feitos].sort()[0]).toBe('2026-12-10');
  });

  it('linha de versão antiga ou estragada fica fora da leitura e é refeita', async () => {
    const env = await comSerie();
    await env.DB.prepare("INSERT INTO fase0_evolucao (dia, dados, atualizado_em) VALUES ('2026-11-30', '{\"versao\":0}', '2026-12-04T00:00:00Z'), ('2026-12-01', 'xx', '2026-12-04T00:00:00Z')").run();
    expect(await lerEvolucao(env.DB)).toHaveLength(0);
    expect(await registrarEvolucao(env.DB, new Date('2026-12-04T15:00:00Z'))).toEqual(['2026-12-04']);
    expect(await registrarEvolucao(env.DB, new Date('2026-12-04T15:05:00Z'))).toEqual(['2026-11-30']);
    expect(await registrarEvolucao(env.DB, new Date('2026-12-04T15:10:00Z'))).toEqual(['2026-12-01']);
  });
});
