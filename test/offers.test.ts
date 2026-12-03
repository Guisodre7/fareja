import { describe, expect, it } from 'vitest';
import { defaultConfig, validateConfig } from '../src/config';
import { classifyOffer, dedupeBatch, evaluateCriteria, loadOffersForConfig, upsertOffers, type OfferRow } from '../src/offers';
import { calibrate, parseSerpApi } from '../src/sources/serpapi';
import { parseTravelpayouts } from '../src/sources/travelpayouts';
import { createTestD1 } from './helpers/d1';
import { NOW, minutesLater } from './helpers/env';
import { serpResponse, tpResponse } from './fixtures/synthetic';

describe('cálculo de preços e totais (dados sintéticos)', () => {
  it('Travelpayouts: total = preço de 1 adulto × 4 passageiros, marcado como estimativa', () => {
    const cfg = defaultConfig();
    const { offers } = parseTravelpayouts(tpResponse('GRU'), cfg);
    const o = offers.find((x) => x.departDate === '2026-11-09')!;
    expect(o.pricePerPax).toBe(489);
    expect(o.priceTotal).toBe(1956);
    expect(o.priceBasis).toBe('per_pax_extrapolated');
    expect(o.evidenceLevel).toBe('single_pax_cached');
    expect(o.baggageChecked).toBe('unknown');
    expect(o.feesStatus).toBe('unknown');
    // data fora da configuração é descartada
    expect(offers.some((x) => x.departDate === '2026-11-20')).toBe(false);
    // abre o bilhete daquele preço (t=...) na data exata, para o grupo de 4
    expect(o.deepLink).toBe('https://www.aviasales.com/search/SSA0911GRU4?t=SYN');
  });

  it('SerpApi: com preço do grupo, divide por 4; com preço por pessoa, multiplica por 4', () => {
    const cfg = defaultConfig();
    const asTotal = parseSerpApi(serpResponse('2026-11-10', 4), cfg, 'total').offers[0];
    expect(asTotal.priceTotal).toBe(2080);
    expect(asTotal.pricePerPax).toBe(520);
    const asPer = parseSerpApi(serpResponse('2026-11-10', 1), cfg, 'per_passenger').offers[0];
    expect(asPer.pricePerPax).toBe(520);
    expect(asPer.priceTotal).toBe(2080);
    const unknown = parseSerpApi(serpResponse('2026-11-10', 4), cfg, 'unknown').offers[0];
    expect(unknown.priceBasis).toBe('unknown_scope');
    expect(unknown.evidenceNote).toMatch(/ATENÇÃO/);
    expect(asTotal.baggageCabin).toBe('included');
    expect(asTotal.baggageChecked).toBe('not_included');
  });

  it('calibração detecta se o preço da fonte é do grupo ou por pessoa', () => {
    expect(calibrate(serpResponse('2026-11-10', 4), serpResponse('2026-11-10', 1), 4)).toBe('total');
    expect(calibrate(serpResponse('2026-11-10', 1), serpResponse('2026-11-10', 1), 4)).toBe('per_passenger');
    expect(calibrate(serpResponse('2026-11-10', 4), { best_flights: [] }, 4)).toBe('unknown');
  });
});

function row(over: Partial<OfferRow> = {}): OfferRow {
  return {
    id: 1, offer_key: 'k', fare_key: 'f', source: 'serpapi', task_key: 't', origin: 'SSA', destination: 'GRU', depart_date: '2026-11-10',
    airline: 'LATAM', flight_numbers: 'LA3300', depart_time: '13:05', arrive_time: '15:30', duration_min: 145, stops: 0, cabin: 'economy',
    pax_signature: '4A0C0S0L', paying_pax: 4, currency: 'BRL', price_total: 2000, price_per_pax: 500, price_basis: 'group_total',
    fees_status: 'included_per_source', baggage_cabin: 'unknown', baggage_checked: 'unknown', baggage_note: null, evidence_level: 'group_quoted',
    evidence_note: null, deep_link: null, source_link: null, first_seen_at: NOW.toISOString(), last_seen_at: NOW.toISOString(),
    last_price_change_at: NOW.toISOString(), manual_confirmed_at: null, manual_confirmed_total: null, manual_note: null, ...over,
  };
}

describe('estado de confirmação', () => {
  it('agregador cotado para o grupo é INDICATIVO, nunca CONFIRMADO automaticamente', () => {
    expect(classifyOffer(row(), NOW, 60).status).toBe('INDICATIVO');
    expect(classifyOffer(row({ evidence_level: 'single_pax_cached' }), NOW, 60).status).toBe('INDICATIVO');
  });
  it('CONFIRMADO só com evidência da companhia ou confirmação manual dentro da validade', () => {
    expect(classifyOffer(row({ evidence_level: 'airline_confirmed' }), NOW, 60).status).toBe('CONFIRMADO');
    const manual = row({ manual_confirmed_at: NOW.toISOString() });
    expect(classifyOffer(manual, minutesLater(NOW, 30), 60).status).toBe('CONFIRMADO');
  });
  it('identifica resultados desatualizados (validade vencida ou ausente na última consulta)', () => {
    expect(classifyOffer(row(), minutesLater(NOW, 61), 60).status).toBe('DESATUALIZADO');
    const later = minutesLater(NOW, 10).toISOString();
    expect(classifyOffer(row(), minutesLater(NOW, 10), 60, later).status).toBe('DESATUALIZADO');
    expect(classifyOffer(row(), minutesLater(NOW, 10), 60, NOW.toISOString()).status).toBe('INDICATIVO');
  });
  it('critérios: conexões, madrugada, orçamento e faixa de preço', () => {
    const cfg = defaultConfig();
    expect(evaluateCriteria(row(), cfg)).toMatchObject({ matches: true, withinBudget: true, tier: 'ideal' });
    expect(evaluateCriteria(row({ stops: 2 }), cfg).matches).toBe(false);
    expect(evaluateCriteria(row({ price_per_pax: 720, price_total: 2880 }), cfg)).toMatchObject({ withinBudget: false, tier: 'acima' });
    const noRedEye = validateConfig({ ...cfg, trip: { ...cfg.trip, allowRedEye: false } });
    expect(evaluateCriteria(row({ depart_time: '05:10' }), noRedEye).issues).toContain('voo de madrugada');
    // orçamento total alterado
    const tight = validateConfig({ ...cfg, price: { ...cfg.price, maxTotal: 1900 } });
    expect(evaluateCriteria(row(), tight).withinBudget).toBe(false);
  });
});

describe('deduplicação de ofertas', () => {
  it('mesmo voo repetido no lote vira uma oferta (menor preço)', () => {
    const cfg = defaultConfig();
    const { offers } = parseTravelpayouts(tpResponse('GRU'), cfg);
    const dup = [...offers, { ...offers[0], priceTotal: offers[0].priceTotal + 100 }];
    const m = dedupeBatch('travelpayouts', dup, '4A0C0S0L');
    expect(m.size).toBe(offers.length);
  });

  it('upsert repetido não duplica linhas; histórico só cresce quando o preço muda', async () => {
    const db = createTestD1();
    const cfg = defaultConfig();
    const { offers } = parseTravelpayouts(tpResponse('GRU'), cfg);
    await upsertOffers(db, 'travelpayouts', 't1', cfg, offers, NOW);
    await upsertOffers(db, 'travelpayouts', 't1', cfg, offers, minutesLater(NOW, 15));
    const count = (db.raw.prepare('SELECT COUNT(*) n FROM offers').get() as any).n;
    expect(count).toBe(offers.length);
    let hist = (db.raw.prepare('SELECT COUNT(*) n FROM price_history').get() as any).n;
    expect(hist).toBe(offers.length);
    const cheaper = offers.map((o, i) => (i === 0 ? { ...o, pricePerPax: 450, priceTotal: 1800 } : o));
    const res = await upsertOffers(db, 'travelpayouts', 't1', cfg, cheaper, minutesLater(NOW, 30));
    expect(res.find((r) => r.priceChanged)?.previousPerPax).toBe(489);
    hist = (db.raw.prepare('SELECT COUNT(*) n FROM price_history').get() as any).n;
    expect(hist).toBe(offers.length + 1);
  });

  it('grupos com quantidades diferentes de passageiros nunca são misturados', async () => {
    const db = createTestD1();
    const cfg4 = defaultConfig();
    const cfg2 = validateConfig({ ...cfg4, trip: { ...cfg4.trip, adults: 2 } });
    await upsertOffers(db, 'travelpayouts', 't', cfg4, parseTravelpayouts(tpResponse('GRU'), cfg4).offers, NOW);
    await upsertOffers(db, 'travelpayouts', 't', cfg2, parseTravelpayouts(tpResponse('GRU'), cfg2).offers, NOW);
    const for4 = await loadOffersForConfig(db, cfg4);
    const for2 = await loadOffersForConfig(db, cfg2);
    expect(for4.every((o) => o.pax_signature === '4A0C0S0L')).toBe(true);
    expect(for2.every((o) => o.pax_signature === '2A0C0S0L')).toBe(true);
    expect(for4[0].price_total).toBe(for4[0].price_per_pax * 4);
    expect(for2[0].price_total).toBe(for2[0].price_per_pax * 2);
    const fareKeys = new Set([...for4, ...for2].map((o) => o.fare_key));
    expect(fareKeys.size).toBe(for4.length + for2.length);
  });
});
