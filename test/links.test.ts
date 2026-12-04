/**
 * Links de compra (correção urgente de 03/12/2026): nunca a página inicial, sempre rota + data + grupo,
 * o bilhete daquele preço quando a fonte manda, e o marker com SubID. Dados sintéticos.
 */
import { describe, expect, it } from 'vitest';
import { aviasalesLink, emReais, fixLegacyAviasalesLink, officialPartnerLink, paxCode, withSubId } from '../src/links';
import { handleApi } from '../src/api';
import { PASSWORD, NOW, testEnv } from './helpers/env';

/** Regra que nenhum link de compra pode quebrar. */
function linkDeCompraValido(url: string, origem: string, destino: string, data: string) {
  const u = new URL(url);
  expect(u.hostname).toBe('www.aviasales.com');
  expect(u.pathname).not.toBe('/');
  const ddmm = `${data.slice(8, 10)}${data.slice(5, 7)}`;
  expect(u.pathname).toMatch(new RegExp(`^/search/${origem}${ddmm}${destino}\\d{1,3}$`));
}

describe('link de compra da Aviasales', () => {
  it('passageiros: adultos, crianças e bebês', () => {
    expect(paxCode({ adults: 1, children: 0, infants: 0 })).toBe('1');
    expect(paxCode({ adults: 2, children: 1, infants: 0 })).toBe('21');
    expect(paxCode({ adults: 2, children: 0, infants: 1 })).toBe('201');
  });

  it('usa o bilhete daquele preço (t=...) com o grupo da viagem e mantém o marker', () => {
    const url = aviasalesLink({ origin: 'SSA', destination: 'SAO', date: '2026-12-09', pax: { adults: 2, children: 1, infants: 0 }, ticketPath: '/search/SSA0912SAO1?t=G3_sintetico_123', marker: '12345' });
    expect(url).toBe('https://www.aviasales.com/search/SSA0912SAO21?t=G3_sintetico_123&marker=12345');
    linkDeCompraValido(url, 'SSA', 'SAO', '2026-12-09');
    // SubID entra no marker sem perder o bilhete
    const comSub = withSubId(url, '12345', 't7');
    expect(comSub).toContain('t=G3_sintetico_123');
    expect(new URL(comSub).searchParams.get('marker')).toBe('12345.t7');
    linkDeCompraValido(comSub, 'SSA', 'SAO', '2026-12-09');
  });

  it('sem bilhete (ou bilhete de outra rota/data), abre a busca da data exata', () => {
    const sem = aviasalesLink({ origin: 'REC', destination: 'GRU', date: '2027-01-05', pax: { adults: 1, children: 0, infants: 0 } });
    expect(sem).toBe('https://www.aviasales.com/search/REC0501GRU1');
    const outro = aviasalesLink({ origin: 'REC', destination: 'GRU', date: '2027-01-05', pax: { adults: 1, children: 0, infants: 0 }, ticketPath: '/search/REC0601GRU1?t=outro' });
    expect(outro).toBe('https://www.aviasales.com/search/REC0501GRU1');
  });

  it('links antigos gravados no banco são convertidos (o formato antigo abre a página inicial)', () => {
    const velho = 'https://search.aviasales.com/flights/?origin_iata=SSA&destination_iata=GRU&depart_date=2026-12-09&one_way=true&adults=2&children=2&infants=0&trip_class=0&marker=12345';
    const novo = fixLegacyAviasalesLink(velho);
    expect(novo).toBe('https://www.aviasales.com/search/SSA0912GRU22?marker=12345');
    linkDeCompraValido(novo, 'SSA', 'GRU', '2026-12-09');
    expect(fixLegacyAviasalesLink('https://www.google.com/travel/flights?q=x')).toBe('https://www.google.com/travel/flights?q=x');
  });

  it('o clique do painel (/api/go) converte oferta antiga e leva SubID', async () => {
    const env = testEnv({ TRAVELPAYOUTS_MARKER: '12345' });
    await env.DB.prepare(
      `INSERT INTO offers (offer_key, fare_key, source, origin, destination, depart_date, cabin, pax_signature, paying_pax, currency, price_total, price_per_pax, price_basis, fees_status, evidence_level, deep_link, first_seen_at, last_seen_at, last_price_change_at)
       VALUES ('k1','f1','travelpayouts','SSA','GRU','2026-12-09','economy','a2',2,'BRL',700,350,'per_pax_extrapolated','unknown','single_pax_cached',
       'https://search.aviasales.com/flights/?origin_iata=SSA&destination_iata=GRU&depart_date=2026-12-09&one_way=true&adults=2&children=0&infants=0&trip_class=0&marker=12345','t','t','t')`,
    ).run();
    const login = await handleApi(new Request('https://radar.test/api/login', { method: 'POST', body: JSON.stringify({ password: PASSWORD }) }), env, { now: () => NOW });
    const cookie = login.headers.get('set-cookie')!.split(';')[0];
    const r = await handleApi(new Request('https://radar.test/api/go/1?from=alertas', { headers: { cookie } }), env, { now: () => NOW });
    const loc = r.headers.get('location')!;
    linkDeCompraValido(loc, 'SSA', 'GRU', '2026-12-09');
    expect(new URL(loc).searchParams.get('marker')).toBe('12345.o1');
  });
});

describe('link oficial de parceiro (Travelpayouts, ADR 0017)', () => {
  const env = { TRAVELPAYOUTS_TOKEN: 'token-de-teste', TRAVELPAYOUTS_MARKER: '12345', TRAVELPAYOUTS_TRS: '999' };
  const destino = 'https://www.aviasales.com/search/SSA0912SAO21?t=G3_sintetico&currency=brl';

  it('pede o link à API com trs, marker e sub_id, sem marker no destino, e usa o tp.media devolvido', async () => {
    let pedido: any = null;
    const fake = (async (_u: string, init: RequestInit) => {
      pedido = JSON.parse(String(init.body));
      // resposta SINTÉTICA no formato verificado em 03/12/2026
      return new Response(JSON.stringify({ result: { links: [{ code: 'success', partner_url: `https://tp.media/r?marker=12345&sub_id=${pedido.links[0].sub_id}&trs=999&u=${encodeURIComponent(pedido.links[0].url)}` }] }, code: 'success' }));
    }) as unknown as typeof fetch;
    const r = await officialPartnerLink(env, fake, withSubId(destino, '12345', 'x'), 't7');
    expect(pedido).toMatchObject({ trs: 999, marker: 12345, shorten: false });
    expect(pedido.links[0].sub_id).toBe('t7');
    expect(new URL(pedido.links[0].url).searchParams.has('marker')).toBe(false);
    expect(r.via).toBe('oficial');
    const volta = new URL(new URL(r.url).searchParams.get('u')!);
    linkDeCompraValido(volta.toString(), 'SSA', 'SAO', '2026-12-09');
    expect(volta.searchParams.get('t')).toBe('G3_sintetico');
  });

  it('se a API falhar, demorar ou faltar configuração, usa o link direto com marker e SubID', async () => {
    const quebrada = (async () => new Response('erro', { status: 500 })) as unknown as typeof fetch;
    const semRede = (async () => { throw new Error('timeout'); }) as unknown as typeof fetch;
    for (const f of [quebrada, semRede]) {
      const r = await officialPartnerLink(env, f, destino, 't7');
      expect(r.via).toBe('direto');
      linkDeCompraValido(r.url, 'SSA', 'SAO', '2026-12-09');
      expect(new URL(r.url).searchParams.get('marker')).toBe('12345.t7');
    }
    const naoChama = (async () => { throw new Error('não devia chamar'); }) as unknown as typeof fetch;
    expect((await officialPartnerLink({ ...env, TRAVELPAYOUTS_TRS: undefined }, naoChama, destino, 't7')).via).toBe('direto');
    expect((await officialPartnerLink(env, naoChama, 'https://www.google.com/travel/flights?q=x', 'o1')).url).toBe('https://www.google.com/travel/flights?q=x');
  });

  it('pede reais na Aviasales sem apagar o que já existe (português não existe lá)', () => {
    const u = new URL(emReais('https://www.aviasales.com/search/SSA0912SAO1?t=x'));
    expect(u.searchParams.get('currency')).toBe('brl');
    expect(u.searchParams.has('locale')).toBe(false);
    expect(u.searchParams.get('t')).toBe('x');
    expect(emReais('https://www.google.com/x')).toBe('https://www.google.com/x');
  });
});

describe('clique registra o caminho (via)', () => {
  it('/api/go grava via direto sem configuração do rastreador', async () => {
    const env = testEnv({ TRAVELPAYOUTS_MARKER: '12345' });
    await env.DB.prepare(
      `INSERT INTO offers (offer_key, fare_key, source, origin, destination, depart_date, cabin, pax_signature, paying_pax, currency, price_total, price_per_pax, price_basis, fees_status, evidence_level, deep_link, first_seen_at, last_seen_at, last_price_change_at)
       VALUES ('k2','f2','travelpayouts','SSA','GRU','2026-12-09','economy','a1',1,'BRL',350,350,'per_pax','unknown','single_pax_cached','https://www.aviasales.com/search/SSA0912GRU1','t','t','t')`,
    ).run();
    const login = await handleApi(new Request('https://radar.test/api/login', { method: 'POST', body: JSON.stringify({ password: PASSWORD }) }), env, { now: () => NOW });
    const cookie = login.headers.get('set-cookie')!.split(';')[0];
    await handleApi(new Request('https://radar.test/api/go/1?from=painel', { headers: { cookie } }), env, { now: () => NOW });
    expect(await env.DB.prepare('SELECT via, sub_id FROM offer_clicks').first()).toEqual({ via: 'direto', sub_id: 'o1' });
  });
});
