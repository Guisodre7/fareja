import { describe, expect, it } from 'vitest';
import { handleApi } from '../src/api';
import { validateConfig } from '../src/config';
import { ensureSeed, getActiveConfig, saveConfig } from '../src/db';
import { withSubId } from '../src/links';
import { dropDurations, median, resultRate, type Series } from '../src/metrics';
import { runCycle } from '../src/scheduler';
import { minPriceByDate, recordObservations, researchMonths } from '../src/sources/research';
import { fakeFetch, jsonRes, tpResponse } from './fixtures/synthetic';
import { NOW, PASSWORD, minutesLater, testEnv } from './helpers/env';

const q = (env: any, sql: string, ...args: any[]) => env.DB.raw.prepare(sql).all(...args) as any[];

/** DADOS SINTÉTICOS: séries de preço inventadas só para testar as contas. */
const series = (departDate: string, pts: [string, number][]): Series => ({ routeKey: 'SAO-SSA', departDate, points: pts.map(([t, price]) => ({ t, price })) });

describe('métricas da Fase 0', () => {
  it('taxa de resultado: conta as simulações em que o preço caiu o bastante antes da partida', () => {
    const now = new Date('2026-12-20T00:00:00Z');
    const s = series('2026-12-10', [
      ['2026-12-01T06:00:00Z', 500],
      ['2026-12-04T06:00:00Z', 460], // queda de 8% em relação a 500
      ['2026-12-08T06:00:00Z', 520],
    ]);
    const r5 = resultRate([s], now, 5);
    // ativações de 1/12 a 9/12 (9 dias); resultado só para 1, 2 e 3/12 (a queda é no dia 4)
    expect(r5.closed.activations).toBe(9);
    expect(r5.closed.results).toBe(3);
    expect(r5.closed.rate).toBeCloseTo(3 / 9);
    expect(resultRate([s], now, 10).closed.results).toBe(0);
    expect(r5.open.activations).toBe(0);
  });

  it('partida ainda por vir entra como parcial e nunca conta o futuro', () => {
    const now = new Date('2026-12-03T00:00:00Z');
    const s = series('2027-01-10', [['2026-12-01T06:00:00Z', 500], ['2026-12-05T06:00:00Z', 300]]);
    const r = resultRate([s], now, 5);
    expect(r.closed.activations).toBe(0);
    expect(r.open.activations).toBe(2);
    expect(r.open.results).toBe(0);
  });

  it('duração das quedas: do momento em que caiu até a mudança seguinte; queda atual fica em aberto', () => {
    const now = new Date('2026-12-05T00:00:00Z');
    const s = series('2027-01-10', [
      ['2026-12-01T00:00:00Z', 500],
      ['2026-12-01T12:00:00Z', 450],
      ['2026-12-02T00:00:00Z', 480],
      ['2026-12-03T00:00:00Z', 470],
    ]);
    const d = dropDurations([s], now);
    expect(d.finished).toEqual([12]);
    expect(d.ongoing).toBe(1);
    expect(median([12, 6, 30])).toBe(12);
    expect(median([])).toBeNull();
  });
});

describe('coleta das rotas de medição', () => {
  it('pega o menor preço por data e ignora datas passadas', () => {
    const m = minPriceByDate(tpResponse('GRU'), '2026-11-10');
    expect([...m.keys()].sort()).toEqual(['2026-11-10', '2026-11-11', '2026-11-20']);
    expect(m.get('2026-11-11')).toBe(455);
  });

  it('grava só quando o preço muda', async () => {
    const env = testEnv();
    await ensureSeed(env.DB, NOW);
    const m1 = new Map([['2026-12-10', 500], ['2026-12-11', 600]]);
    expect(await recordObservations(env.DB, 'SAO-SSA', 'SAO', 'SSA', m1, NOW)).toBe(2);
    expect(await recordObservations(env.DB, 'SAO-SSA', 'SAO', 'SSA', m1, minutesLater(NOW, 360))).toBe(0);
    const m2 = new Map([['2026-12-10', 480], ['2026-12-11', 600]]);
    expect(await recordObservations(env.DB, 'SAO-SSA', 'SAO', 'SSA', m2, minutesLater(NOW, 720))).toBe(1);
    expect(q(env, 'SELECT COUNT(*) n FROM research_observations')[0].n).toBe(3);
  });

  it('meses à frente atravessam a virada do ano', () => {
    expect(researchMonths(new Date('2026-11-29T12:00:00Z'), 3)).toEqual(['2026-11', '2026-12', '2027-01']);
  });

  it('o agendador roda a medição depois das viagens do usuário, e "Pesquisar agora" não a dispara', async () => {
    const env = testEnv({ TRAVELPAYOUTS_TOKEN: 'x'.repeat(10) });
    await ensureSeed(env.DB, NOW);
    const a = (await getActiveConfig(env.DB))!;
    const c = structuredClone(a.cfg);
    c.research.routes = ['SAO-SSA'];
    c.research.monthsAhead = 1;
    c.monitoring.maxTasksPerRun = 4;
    await saveConfig(env.DB, a.id, a.name, validateConfig(c, { now: NOW }), 't', NOW);
    const f = fakeFetch((url) => jsonRes(tpResponse(url.searchParams.get('destination')!)));
    await runCycle(env, 'manual', { now: NOW, fetch: f.fn });
    expect(f.calls.some((x) => new URL(x.url).searchParams.get('origin') === 'SAO')).toBe(false);
    const cron = fakeFetch((url) => jsonRes(tpResponse(url.searchParams.get('destination')!)));
    await runCycle(env, 'cron', { now: minutesLater(NOW, 30), fetch: cron.fn });
    const origins = cron.calls.map((x) => new URL(x.url).searchParams.get('origin'));
    expect(origins.at(-1)).toBe('SAO'); // medição por último
    expect(q(env, `SELECT COUNT(*) n FROM offers WHERE origin = 'SAO'`)[0].n).toBe(0); // não vira oferta
  });
});

describe('identificador de afiliado e cliques', () => {
  it('acrescenta o SubID ao marcador só em links da Aviasales', () => {
    const av = 'https://search.aviasales.com/flights/?origin_iata=SSA&destination_iata=GRU&marker=12345';
    expect(new URL(withSubId(av, undefined, 'o7')).searchParams.get('marker')).toBe('12345.o7');
    expect(new URL(withSubId(av.replace('&marker=12345', ''), '999', 'o7')).searchParams.get('marker')).toBe('999.o7');
    expect(withSubId(av.replace('&marker=12345', ''), undefined, 'o7')).not.toContain('marker');
    expect(withSubId('https://www.google.com/travel/flights?q=x', '999', 'o7')).toBe('https://www.google.com/travel/flights?q=x');
  });

  it('"Abrir oferta" registra o clique e redireciona com o SubID; sem sessão vai para o login', async () => {
    const env = testEnv({ TRAVELPAYOUTS_TOKEN: 'x'.repeat(10), TRAVELPAYOUTS_MARKER: '12345' });
    const login = await handleApi(new Request('https://radar.test/api/login', { method: 'POST', body: JSON.stringify({ password: PASSWORD }) }), env, { now: () => NOW });
    const cookie = login.headers.get('set-cookie')!.split(';')[0];
    const f = fakeFetch((url) => jsonRes(tpResponse(url.searchParams.get('destination')!)));
    await handleApi(new Request('https://radar.test/api/search-now', { method: 'POST', headers: { cookie, 'x-radar': '1' } }), env, { now: () => NOW, fetch: f.fn });
    const offer = q(env, 'SELECT id FROM offers LIMIT 1')[0];
    const r = await handleApi(new Request(`https://radar.test/api/go/${offer.id}?from=alertas`, { headers: { cookie } }), env, { now: () => NOW });
    expect(r.status).toBe(302);
    expect(new URL(r.headers.get('location')!).searchParams.get('marker')).toBe(`12345.o${offer.id}`);
    const click = q(env, 'SELECT * FROM offer_clicks')[0];
    expect(click).toMatchObject({ offer_id: offer.id, sub_id: `o${offer.id}`, from_page: 'alertas' });
    const anon = await handleApi(new Request(`https://radar.test/api/go/${offer.id}`), env, { now: () => NOW });
    expect(anon.status).toBe(302);
    expect(anon.headers.get('location')).toBe('https://radar.test/painel/');
    const metrics: any = await (await handleApi(new Request('https://radar.test/api/metrics', { headers: { cookie } }), env, { now: () => NOW })).json();
    expect(metrics.clicks.total).toBe(1);
    expect(metrics.observations).toBe(0);
  });
});

describe('lista de espera (página pública)', () => {
  const post = (env: any, body: unknown, ip = '203.0.113.9') =>
    handleApi(new Request('https://radar.test/api/lista', { method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': ip }, body: JSON.stringify(body) }), env, { now: () => NOW });

  it('grava e-mail válido com consentimento, sem sessão, e não duplica', async () => {
    const env = testEnv();
    expect((await post(env, { email: 'Pessoa@Exemplo.com', route: 'São Paulo → Recife', consent: true })).status).toBe(200);
    expect((await post(env, { email: 'pessoa@exemplo.com', consent: true })).status).toBe(200);
    const rows = await env.DB.prepare('SELECT email, route FROM waitlist').all<any>();
    expect(rows.results).toEqual([{ email: 'pessoa@exemplo.com', route: 'São Paulo → Recife' }]);
  });

  it('recusa e-mail inválido, falta de consentimento e corpo que não é JSON', async () => {
    const env = testEnv();
    expect((await post(env, { email: 'sem-arroba', consent: true })).status).toBe(400);
    expect((await post(env, { email: 'a@b.com' })).status).toBe(400);
    const r = await handleApi(new Request('https://radar.test/api/lista', { method: 'POST', body: 'email=a@b.com' }), env, { now: () => NOW });
    expect(r.status).toBe(415);
    expect((await env.DB.prepare('SELECT COUNT(*) AS n FROM waitlist').first<any>()).n).toBe(0);
  });

  it('campo escondido preenchido finge sucesso e não grava; limita tentativas por IP', async () => {
    const env = testEnv();
    expect((await post(env, { email: 'robo@exemplo.com', consent: true, site: 'x' })).status).toBe(200);
    expect((await env.DB.prepare('SELECT COUNT(*) AS n FROM waitlist').first<any>()).n).toBe(0);
    let last = 200;
    for (let i = 0; i < 12; i++) last = (await post(env, { email: `p${i}@exemplo.com`, consent: true }, '198.51.100.7')).status;
    expect(last).toBe(429);
  });
});
