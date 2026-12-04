/** Caminho crítico: preço mostrado, conferência e link de compra (revisão ampla de 04/12/2026). Dados SINTÉTICOS. */
import { describe, expect, it } from 'vitest';
import { defaultConfig } from '../src/config';
import { aviasalesSearchLink } from '../src/links';
import { parseTravelpayouts } from '../src/sources/travelpayouts';
import { minByDate } from '../src/targets';
import { conferenciaDoCartao } from '../src/trips';

const prova = { conferencia: 'confirmado', conferido_em: '2026-12-04T10:00:00Z', google_menor: 470, google_menor_cia: 'Azul', google_br: 475, google_br_cia: 'GOL', preco_por_pessoa: 480 };

describe('caminho do preço', () => {
  it('"confirmado" só aparece para o preço que foi conferido', () => {
    expect(conferenciaDoCartao(prova, 480)).toMatchObject({ situacao: 'confirmado' });
    expect(conferenciaDoCartao(prova, 900)).toBeNull(); // o preço mudou depois da conferência
    expect(conferenciaDoCartao({ ...prova, preco_por_pessoa: null }, 480)).toBeNull(); // prova sem preço legível
  });

  it('link de compra: bebê com assento vai como criança (paga assento); "infants" é só o de colo', () => {
    const cfg = defaultConfig();
    Object.assign(cfg.trip, { adults: 2, children: 0, infantsInSeat: 1, infantsOnLap: 0 });
    expect(aviasalesSearchLink(cfg, 'SSA', 'REC', '2026-12-20')).toContain('/search/SSA2012REC21');
    Object.assign(cfg.trip, { infantsInSeat: 0, infantsOnLap: 1 });
    expect(aviasalesSearchLink(cfg, 'SSA', 'REC', '2026-12-20')).toContain('/search/SSA2012REC201');
  });

  it('escalas e duração não informadas pela fonte ficam "não informado", nunca "direto"', () => {
    const row = { origin: 'SSA', destination: 'REC', price: 400, airline: 'G3', departure_at: '2027-01-10T08:00:00-03:00', transfers: null, duration: null, duration_to: null };
    const [d] = minByDate({ data: [row] }, '2026-12-04');
    expect(d.stops).toBeNull();
    expect(d.durationMin).toBeNull();
    expect(minByDate({ data: [{ ...row, transfers: '1', duration: '145' }] }, '2026-12-04')[0]).toMatchObject({ stops: 1, durationMin: 145 }); // texto com número vale
    const cfg = defaultConfig();
    const r = parseTravelpayouts({ success: true, data: [{ ...row, origin: 'SSA', destination: 'GRU', departure_at: `${cfg.trip.dates[0]}T08:00:00-03:00` }] }, cfg);
    expect(r.offers?.length ?? 0).toBeGreaterThan(0);
    for (const o of r.offers ?? []) expect(o.stops).toBeNull();
  });
});
