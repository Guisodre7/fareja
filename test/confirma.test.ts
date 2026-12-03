/** ADR 0018, fase 2: conferência no Google Flights (SerpApi) antes do aviso, prova do preço e os dois preços. SINTÉTICO. */
import { describe, expect, it } from 'vitest';
import { cheapestWins, confirmPrice, googleAirports, ondeEsta, parseConfirm, SERPAPI_MONTHLY_CEILING } from '../src/confirm';
import { NOW, testEnv } from './helpers/env';

/** Resposta SINTÉTICA no formato do Google Flights da SerpApi. */
const google = (voos: [string, number][]) => ({
  search_metadata: { google_flights_url: 'https://www.google.com/travel/flights?sintetico' },
  best_flights: voos.map(([airline, price]) => ({ price, flights: [{ airline }] })),
});

describe('conferência do preço', () => {
  it('lê o menor geral e o menor de companhia brasileira', () => {
    expect(parseConfirm(google([['Wingie Air', 300], ['GOL', 340], ['LATAM Airlines Brasil', 360]]))).toEqual({
      googleMenor: 300, googleMenorCia: 'Wingie Air', googleBr: 340, googleBrCia: 'GOL', googleLink: 'https://www.google.com/travel/flights?sintetico',
    });
    expect(parseConfirm({}).googleMenor).toBeNull();
  });

  it('destaque do mais barato só com economia de 8% ou R$ 50 por pessoa', () => {
    expect(cheapestWins(400, 380)).toBe(false); // 5%, R$ 20
    expect(cheapestWins(400, 368)).toBe(true); // 8%
    expect(cheapestWins(1000, 949)).toBe(true); // R$ 51
    expect(cheapestWins(null, 300)).toBe(true);
  });

  it('cidade com vários aeroportos vira a lista deles', () => {
    expect(googleAirports('SAO')).toBe('GRU,CGH,VCP');
    expect(googleAirports('SSA')).toBe('SSA');
  });

  it('sem chave: desligado; teto somado com o uso antigo: sem cota, e não chama a API', async () => {
    const naoChama = (async () => { throw new Error('não devia chamar'); }) as unknown as typeof fetch;
    expect((await confirmPrice(testEnv(), 'SSA', 'SAO', '2026-12-10', 350, NOW, naoChama)).conferencia).toBe('desligado');
    const env = testEnv({ SERPAPI_KEY: 'chave-de-teste' });
    const mes = NOW.toISOString().slice(0, 7);
    await env.DB.prepare("INSERT INTO source_usage (source, window, window_key, count) VALUES ('serpapi', 'month', ?, ?)").bind(mes, SERPAPI_MONTHLY_CEILING).run();
    expect((await confirmPrice(env, 'SSA', 'SAO', '2026-12-10', 350, NOW, naoChama)).conferencia).toBe('sem_cota');
  });

  it('com cota: confirma em reais, pt-BR, 1 adulto, e conta a chamada', async () => {
    const env = testEnv({ SERPAPI_KEY: 'chave-de-teste' });
    let pedido = '';
    const fake = (async (u: string) => ((pedido = String(u)), new Response(JSON.stringify(google([['GOL', 355], ['Kiwi', 330]]))))) as unknown as typeof fetch;
    const r = await confirmPrice(env, 'SSA', 'SAO', '2026-12-10', 350, NOW, fake);
    const q = new URL(pedido).searchParams;
    expect([q.get('currency'), q.get('gl'), q.get('hl'), q.get('adults'), q.get('arrival_id')]).toEqual(['BRL', 'br', 'pt-BR', '1', 'GRU,CGH,VCP']);
    expect(r).toMatchObject({ conferencia: 'confirmado', googleMenor: 330, googleBr: 355, googleBrCia: 'GOL' });
    const uso = await env.DB.prepare("SELECT count FROM source_usage WHERE source = 'serpapi-confirma' AND window = 'month'").first<any>();
    expect(uso.count).toBe(1);
    // GOL R$ 355 x mais barato R$ 330: economia de 7% e R$ 25 → a GOL fica no destaque, e o aviso diz onde
    expect(ondeEsta(r, 350)).toMatch(/^R\$\s?355 por pessoa no site da GOL, em reais \(conferido no Google Flights às \d{2}:\d{2}\)\.$/);
  });

  it('preço bem acima no Google vira "diferente", e o aviso diz isso; sem conferência, também diz', async () => {
    const env = testEnv({ SERPAPI_KEY: 'chave-de-teste' });
    const fake = (async () => new Response(JSON.stringify(google([['GOL', 520]])))) as unknown as typeof fetch;
    const r = await confirmPrice(env, 'SSA', 'SAO', '2026-12-10', 350, NOW, fake);
    expect(r.conferencia).toBe('diferente');
    expect(ondeEsta(r, 350)).toMatch(/o preço pode ter mudado/);
    expect(ondeEsta({ conferencia: 'sem_cota', conferidoEm: null, googleMenor: null, googleMenorCia: null, googleBr: null, googleBrCia: null, googleLink: null }, 350)).toBe('Preço visto na Aviasales; não deu para conferir em tempo real agora.');
  });
});

describe('onde está o mais barato', () => {
  it('não diz "na Aviasales" quando o mais barato é do Google Flights', () => {
    const c = { conferencia: 'confirmado' as const, conferidoEm: NOW.toISOString(), googleMenor: 300, googleMenorCia: 'Azul', googleBr: 420, googleBrCia: 'GOL', googleLink: null };
    const t = ondeEsta(c, 350);
    expect(t).toMatch(/está no Google Flights \(Azul\)/);
    expect(t).not.toMatch(/na Aviasales/);
    expect(ondeEsta({ ...c, googleMenor: 400 }, 350)).toMatch(/está na Aviasales/);
  });
});
