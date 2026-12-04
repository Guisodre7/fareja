/** ADR 0019: taxa com flexibilidade e acerto da "hora boa". Dados SINTÉTICOS. */
import { describe, expect, it } from 'vitest';
import { flexResultRate, horaBoaAccuracy, horizonteDias } from '../src/metrics-flex';
import type { Series } from '../src/metrics';

const NOW = new Date('2026-12-03T15:00:00Z');
const s = (routeKey: string, departDate: string, pts: [string, number][]): Series => ({ routeKey, departDate, points: pts.map(([t, price]) => ({ t, price })) });

describe('taxa com flexibilidade (±3 dias, ≥5% e ≥R$ 50)', () => {
  it('a queda numa data vizinha conta para quem acompanha a janela', () => {
    // dia 10 parado em 1000; dia 12 começa em 1000 e cai para 900 (−10%, −R$ 100) em 02/12
    const series = [s('A-B', '2027-01-10', [['2026-11-30T10:00:00Z', 1000]]), s('A-B', '2027-01-12', [['2026-11-30T10:00:00Z', 1000], ['2026-12-02T10:00:00Z', 900]])];
    const r = flexResultRate(series, NOW);
    const f = r.byLead.find((b) => b.band === '21-60')!;
    // âncora dia 10: janela inclui o 12 → ativações em 30/11 e 01/12 veem a queda (02/12 e 03/12 já começam no preço novo)
    expect(f.open.results).toBeGreaterThanOrEqual(2);
    expect(r.economiaMedianaPorPessoa).toBe(100);
    expect(r.economiaMedianaGrupo4).toBe(400);
  });

  it('queda de 5% mas menor que R$ 50 por pessoa não conta', () => {
    const series = [s('A-B', '2027-01-10', [['2026-11-30T10:00:00Z', 600], ['2026-12-02T10:00:00Z', 565]])]; // −5,8%, −R$ 35
    expect(flexResultRate(series, NOW).atende.open.results).toBe(0);
  });

  it('datas que já partiram saem da janela', () => {
    // data 03/12 (já partiu às 00h de hoje) cai muito, mas para a âncora 05/12 ela não vale depois da partida
    const series = [s('A-B', '2026-12-05', [['2026-11-30T10:00:00Z', 800]]), s('A-B', '2026-12-03', [['2026-11-30T10:00:00Z', 800], ['2026-12-03T10:00:00Z', 300]])];
    const r = flexResultRate(series, NOW);
    expect(r.acertos).toBe(0);
  });
});

describe('acerto da hora boa', () => {
  it('sem amostra mínima não há sinal', () => {
    const r = horaBoaAccuracy([s('A-B', '2027-01-10', [['2026-11-30T10:00:00Z', 500]])], NOW);
    expect(r.atende.open.activations).toBe(0);
    expect(r.semAmostra).toBeGreaterThan(0);
  });

  it('preço no quartil mais baixo: acerta se não cai 5% depois; erra se cai', () => {
    const muitos: [string, number][] = Array.from({ length: 14 }, (_, i) => [`2026-11-2${i % 9}T0${i % 9}:00:00Z`, 900 + i * 10]);
    const vizinha = s('A-B', '2027-01-11', muitos.sort());
    const acerta = s('A-B', '2027-01-10', [['2026-12-01T10:00:00Z', 800]]); // mais baixo que tudo; não cai
    const r1 = horaBoaAccuracy([vizinha, acerta], NOW);
    expect(r1.atende.open.activations).toBeGreaterThan(0);
    expect(r1.atende.open.results).toBe(r1.atende.open.activations); // nunca caiu depois: todos os sinais acertaram
    const erra = s('A-B', '2027-01-10', [['2026-12-01T10:00:00Z', 800], ['2026-12-02T20:00:00Z', 700]]); // depois cai 12,5%
    const r2 = horaBoaAccuracy([vizinha, erra], NOW);
    const d10 = r2.byLead.find((b) => b.band === '21-60')!;
    expect(d10.open.results).toBeLessThan(d10.open.activations);
  });

  it('horizonte em dias', () => {
    expect(horizonteDias([s('A-B', '2027-01-10', [['2026-11-29T15:00:00Z', 500]])], NOW)).toBe(4);
  });
});

describe('correções da Receita (04/12/2026)', () => {
  it('uma data medida pela primeira vez depois não conta como queda', () => {
    // dia 10 parado em 1000 desde 30/11; dia 12 aparece só em 02/12 já a 800
    const series = [s('A-B', '2027-01-10', [['2026-11-30T10:00:00Z', 1000]]), s('A-B', '2027-01-12', [['2026-12-02T10:00:00Z', 800]])];
    const r = flexResultRate(series, NOW);
    expect(r.acertos).toBe(0);
    expect(r.atende.open.results).toBe(0);
  });

  it('conta janelas distintas e usa um valor de economia por janela', () => {
    // uma janela só (rota A-B, dia 10), com 3 momentos de começar que acertam
    const series = [s('A-B', '2027-01-10', [['2026-11-29T10:00:00Z', 1000], ['2026-12-03T10:00:00Z', 900]])];
    const r = flexResultRate(series, NOW);
    expect(r.atende.open.results).toBeGreaterThanOrEqual(3);
    expect(r.janelas.open).toEqual({ janelas: 1, comAcerto: 1 });
    expect(r.acertos).toBe(1);
    expect(r.economiaMedianaPorPessoa).toBe(100);
  });

  it('a hora boa vem com a linha de base sem sinal', () => {
    const series = [s('A-B', '2027-01-10', [['2026-11-30T10:00:00Z', 1000], ['2026-12-02T10:00:00Z', 900]])];
    const r = horaBoaAccuracy(series, NOW);
    // 30/11 e 01/12 caíram depois (erro); 02/12 e 03/12 não
    expect(r.linhaDeBase.atende.open).toMatchObject({ activations: 4, results: 2 });
  });
});
