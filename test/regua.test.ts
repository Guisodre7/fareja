/** Item 10: régua honesta da Fase 0 (por antecedência; selo só com amostra na faixa que o produto atende). SINTÉTICO. */
import { describe, expect, it } from 'vitest';
import { resultRate, type Series } from '../src/metrics';
import { gateVerdict } from '../src/admin';

const NOW = new Date('2026-12-03T15:00:00Z');
const s = (departDate: string, pts: [string, number][]): Series => ({ routeKey: 'SSA-SAO', departDate, points: pts.map(([t, price]) => ({ t, price })) });

describe('régua por antecedência', () => {
  it('última hora (0–6 dias) não entra na taxa do produto nem no selo', () => {
    // partiu ontem; medida 4 dias antes, preço só subiu: tudo 0–6 dias e fechado
    const ultimaHora = Array.from({ length: 40 }, (_, i) => s('2026-12-02', [['2026-11-28T10:00:00Z', 500 + i], ['2026-11-30T10:00:00Z', 700 + i]]));
    const r = resultRate(ultimaHora, NOW, 5);
    expect(r.closed.activations).toBeGreaterThanOrEqual(30);
    expect(r.closed.rate).toBe(0);
    expect(r.byLead.find((b) => b.band === '0-6')!.closed.activations).toBe(r.closed.activations);
    expect(r.atende.closed.activations).toBe(0);
    expect(gateVerdict(r.atende.closed)).toBe('sem_dados'); // antes: "abaixo da meta"
  });

  it('data distante com queda conta na faixa certa, como parcial (piso)', () => {
    // partida em 40 dias; medida há 3 dias; caiu 10% ontem
    const r = resultRate([s('2027-01-12', [['2026-11-30T10:00:00Z', 1000], ['2026-12-02T10:00:00Z', 900]])], NOW, 5);
    const f = r.byLead.find((b) => b.band === '21-60')!;
    expect(f.open.activations).toBe(4); // 30/11, 01/12, 02/12 e 03/12
    expect(f.open.results).toBe(2); // ativações em 30/11 e 01/12 viram a queda; 02/12 e 03/12 começaram já no preço novo
    expect(r.atende.open).toEqual(f.open);
    expect(r.atende.closed.rate).toBeNull();
  });

  it('as faixas somam o total', () => {
    const list = [s('2026-12-02', [['2026-11-10T10:00:00Z', 800], ['2026-11-25T10:00:00Z', 700]]), s('2027-03-01', [['2026-11-20T10:00:00Z', 900]])];
    const r = resultRate(list, NOW, 5);
    const soma = (k: 'closed' | 'open') => r.byLead.reduce((n, b) => n + b[k].activations, 0);
    expect(soma('closed')).toBe(r.closed.activations);
    expect(soma('open')).toBe(r.open.activations);
    expect(r.byLead.find((b) => b.band === '7-20')!.closed.results).toBeGreaterThan(0);
  });
});
