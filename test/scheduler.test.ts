import { describe, expect, it } from 'vitest';
import { validateConfig } from '../src/config';
import { acquireLock, ensureSeed, getActiveConfig, saveConfig } from '../src/db';
import { backoffMinutes, CIRCUIT_THRESHOLD, runCycle } from '../src/scheduler';
import { fakeFetch, jsonRes, serpResponse, tpResponse } from './fixtures/synthetic';
import { NOW, minutesLater, testEnv } from './helpers/env';

const q = (env: any, sql: string, ...args: any[]) => env.DB.raw.prepare(sql).all(...args) as any[];

async function setCfg(env: any, mut: (c: any) => void) {
  await ensureSeed(env.DB, NOW);
  const a = (await getActiveConfig(env.DB))!;
  const c = structuredClone(a.cfg);
  mut(c);
  await saveConfig(env.DB, a.id, a.name, validateConfig(c, { now: NOW }), 'teste', NOW);
}

const tpOk = fakeFetch((url) => (url.hostname === 'api.travelpayouts.com' ? jsonRes(tpResponse(url.searchParams.get('destination')!)) : jsonRes({}, 404)));

describe('agendador', () => {
  it('sem nenhuma API configurada: não chama a rede, não inventa preços e explica', async () => {
    const env = testEnv();
    const f = fakeFetch(() => jsonRes({}));
    const r = await runCycle(env, 'manual', { now: NOW, fetch: f.fn });
    expect(r.status).toBe('skipped');
    expect(r.message).toMatch(/Nenhuma fonte automática/);
    expect(f.calls).toHaveLength(0);
    expect(q(env, 'SELECT * FROM offers')).toHaveLength(0);
  });

  it('busca manual com Travelpayouts grava ofertas INDICATIVAS e envia o token só no cabeçalho', async () => {
    const env = testEnv({ TRAVELPAYOUTS_TOKEN: 'tp-token-secreto-xyz' });
    const f = fakeFetch((url) => jsonRes(tpResponse(url.searchParams.get('destination')!)));
    const r = await runCycle(env, 'manual', { now: NOW, fetch: f.fn });
    expect(r.status).toBe('ok');
    expect(r.tasksRun).toBe(3); // GRU, CGH, VCP (mês 2026-11)
    expect(f.calls.every((c) => !c.url.includes('tp-token-secreto-xyz'))).toBe(true);
    expect(f.calls[0].headers['x-access-token']).toBe('tp-token-secreto-xyz');
    const offers = q(env, 'SELECT * FROM offers');
    expect(offers.length).toBe(9);
    expect(offers.every((o) => o.evidence_level === 'single_pax_cached')).toBe(true);
    expect(r.alertsCreated).toBeGreaterThan(0);
  });

  it('respeita cache/intervalo mínimo: "Pesquisar agora" repetido não duplica consultas', async () => {
    const env = testEnv({ TRAVELPAYOUTS_TOKEN: 'x'.repeat(10) });
    const f = fakeFetch((url) => jsonRes(tpResponse(url.searchParams.get('destination')!)));
    await runCycle(env, 'manual', { now: NOW, fetch: f.fn });
    const r2 = await runCycle(env, 'manual', { now: minutesLater(NOW, 2), fetch: f.fn });
    expect(r2.status).toBe('skipped');
    expect(r2.message).toMatch(/cache/);
    expect(f.calls).toHaveLength(3);
    const r3 = await runCycle(env, 'manual', { now: minutesLater(NOW, 16), fetch: f.fn });
    expect(r3.tasksRun).toBe(3);
  });

  it('cron respeita o máximo de consultas por execução (processamento incremental)', async () => {
    const env = testEnv({ TRAVELPAYOUTS_TOKEN: 'x'.repeat(10) });
    await setCfg(env, (c) => { c.monitoring.maxTasksPerRun = 2; c.research.enabled = false; });
    const f = fakeFetch((url) => jsonRes(tpResponse(url.searchParams.get('destination')!)));
    const r1 = await runCycle(env, 'cron', { now: NOW, fetch: f.fn });
    expect(r1.tasksRun).toBe(2);
    const r2 = await runCycle(env, 'cron', { now: minutesLater(NOW, 5), fetch: f.fn });
    expect(r2.tasksRun).toBe(1); // só a que faltava; as outras estão em cache
    expect(f.calls).toHaveLength(3);
  });

  it('respeita os limites de consulta por fonte (cota)', async () => {
    const env = testEnv({ TRAVELPAYOUTS_TOKEN: 'x'.repeat(10) });
    await setCfg(env, (c) => { c.monitoring.sources.travelpayouts.maxPerHour = 2; });
    const f = fakeFetch((url) => jsonRes(tpResponse(url.searchParams.get('destination')!)));
    const r = await runCycle(env, 'manual', { now: NOW, fetch: f.fn });
    expect(f.calls).toHaveLength(2);
    expect(r.details.some((d) => /limite por hora/.test(d.outcome))).toBe(true);
    const usage = q(env, `SELECT count FROM source_usage WHERE source='travelpayouts' AND window='hour'`);
    expect(usage[0].count).toBe(2);
  });

  it('falha de uma fonte não derruba a outra; backoff e circuit breaker', async () => {
    const env = testEnv({ TRAVELPAYOUTS_TOKEN: 'x'.repeat(10), SERPAPI_KEY: 'serp-key-secreta-123' });
    await setCfg(env, (c) => { c.trip.adults = 1; });
    const f = fakeFetch((url) => {
      if (url.hostname === 'api.travelpayouts.com') return new Response('boom', { status: 503 });
      return jsonRes(serpResponse(url.searchParams.get('outbound_date')!, 1));
    });
    const r = await runCycle(env, 'manual', { now: NOW, fetch: f.fn });
    expect(r.status).toBe('partial');
    const serpOffers = q(env, `SELECT * FROM offers WHERE source='serpapi'`);
    expect(serpOffers.length).toBeGreaterThan(0);
    // após a 1ª falha, a fonte com erro não é consultada de novo na mesma rodada
    expect(f.calls.filter((c) => c.url.includes('travelpayouts')).length).toBe(1);
    const qs = q(env, `SELECT * FROM query_state WHERE source='travelpayouts' AND last_status='error'`);
    expect(qs[0].next_allowed_at > NOW.toISOString()).toBe(true);
    expect(backoffMinutes(1)).toBe(5);
    expect(backoffMinutes(3)).toBe(20);
    expect(backoffMinutes(20)).toBe(360);
    // nenhuma chave aparece nos registros
    const dump = JSON.stringify([q(env, 'SELECT * FROM sources'), q(env, 'SELECT * FROM query_state'), q(env, 'SELECT * FROM run_log')]);
    expect(dump).not.toContain('serp-key-secreta-123');

    let t = NOW;
    for (let i = 0; i < CIRCUIT_THRESHOLD; i++) {
      t = minutesLater(t, 60);
      await runCycle(env, 'manual', { now: t, fetch: f.fn });
    }
    const src = q(env, `SELECT * FROM sources WHERE id='travelpayouts'`)[0];
    expect(src.circuit_open_until > t.toISOString()).toBe(true);
    const alerts = q(env, `SELECT * FROM alerts WHERE type='source_down'`);
    expect(alerts.length).toBe(1); // deduplicado dentro do silêncio
  });

  it('credencial inválida (401) pausa a fonte e registra erro sem vazar a chave', async () => {
    const env = testEnv({ SERPAPI_KEY: 'chave-invalida-999' });
    await setCfg(env, (c) => { c.trip.adults = 1; });
    const f = fakeFetch(() => jsonRes({ error: 'Invalid API key' }, 401));
    const r = await runCycle(env, 'manual', { now: NOW, fetch: f.fn });
    expect(r.status).toBe('partial');
    expect(f.calls).toHaveLength(1);
    const src = q(env, `SELECT * FROM sources WHERE id='serpapi'`)[0];
    expect(src.last_error).toMatch(/credencial/);
    expect(JSON.stringify(src)).not.toContain('chave-invalida-999');
  });

  it('sem resultados: marca a consulta como vazia (INDISPONÍVEL no painel) sem criar ofertas', async () => {
    const env = testEnv({ TRAVELPAYOUTS_TOKEN: 'x'.repeat(10) });
    const f = fakeFetch(() => jsonRes({ success: true, data: [], currency: 'brl' }));
    const r = await runCycle(env, 'manual', { now: NOW, fetch: f.fn });
    expect(r.status).toBe('ok');
    expect(q(env, 'SELECT * FROM offers')).toHaveLength(0);
    expect(q(env, `SELECT * FROM query_state WHERE last_status='empty'`)).toHaveLength(3);
  });

  it('SerpApi calibra o escopo do preço uma única vez e calcula o total para 4', async () => {
    const env = testEnv({ SERPAPI_KEY: 'k'.repeat(12) });
    await setCfg(env, (c) => { c.monitoring.sources.travelpayouts.enabled = false; c.trip.dates = ['2026-11-10']; c.trip.searchMode = 'group'; });
    const f = fakeFetch((url) => jsonRes(serpResponse(url.searchParams.get('outbound_date')!, Number(url.searchParams.get('adults')))));
    await runCycle(env, 'manual', { now: NOW, fetch: f.fn });
    expect(f.calls).toHaveLength(2); // busca + calibração
    expect(JSON.parse(q(env, `SELECT meta FROM sources WHERE id='serpapi'`)[0].meta).priceScope).toBe('total');
    const o = q(env, `SELECT * FROM offers WHERE flight_numbers='LA3300'`)[0];
    expect(o.price_total).toBe(2080);
    expect(o.price_per_pax).toBe(520);
    expect(o.price_basis).toBe('group_total');
    const usage = q(env, `SELECT count FROM source_usage WHERE source='serpapi' AND window='month'`)[0];
    expect(usage.count).toBe(2); // calibração conta na cota
    await runCycle(env, 'manual', { now: minutesLater(NOW, 400), fetch: f.fn });
    expect(f.calls).toHaveLength(3); // sem nova calibração
  });

  it('trava impede execuções concorrentes', async () => {
    const env = testEnv({ TRAVELPAYOUTS_TOKEN: 'x'.repeat(10) });
    await ensureSeed(env.DB, NOW);
    expect(await acquireLock(env.DB, 'outro', NOW)).toBe(true);
    const r = await runCycle(env, 'manual', { now: NOW, fetch: tpOk.fn });
    expect(r.status).toBe('locked');
    // trava expira sozinha (recuperação após falha)
    const r2 = await runCycle(env, 'manual', { now: minutesLater(NOW, 5), fetch: tpOk.fn });
    expect(r2.status).toBe('ok');
  });

  it('cron não consulta com monitoramento pausado ou fora do horário', async () => {
    const env = testEnv({ TRAVELPAYOUTS_TOKEN: 'x'.repeat(10) });
    await setCfg(env, (c) => { c.monitoring.enabled = false; });
    const f = fakeFetch(() => jsonRes({}));
    expect((await runCycle(env, 'cron', { now: NOW, fetch: f.fn })).message).toMatch(/pausado/);
    await setCfg(env, (c) => { c.monitoring.enabled = true; c.monitoring.windowStart = '22:00'; c.monitoring.windowEnd = '23:00'; });
    expect((await runCycle(env, 'cron', { now: NOW, fetch: f.fn })).message).toMatch(/Fora do horário/);
    expect(f.calls).toHaveLength(0);
  });

  it('datas passadas deixam de ser consultadas automaticamente', async () => {
    const env = testEnv({ TRAVELPAYOUTS_TOKEN: 'x'.repeat(10), SERPAPI_KEY: 'k'.repeat(12) });
    await setCfg(env, (c) => { c.trip.adults = 1; });
    const f = fakeFetch((url) => (url.hostname === 'serpapi.com' ? jsonRes(serpResponse(url.searchParams.get('outbound_date')!, 1)) : jsonRes(tpResponse('GRU'))));
    await runCycle(env, 'manual', { now: new Date('2026-11-10T15:00:00Z'), fetch: f.fn });
    const serpDates = f.calls.filter((c) => c.url.includes('serpapi')).map((c) => new URL(c.url).searchParams.get('outbound_date'));
    expect(serpDates.every((d) => d! >= '2026-11-10')).toBe(true);
  });

  it('modo individual (padrão): consulta 1 passageiro, sem calibração, total estimado para o grupo', async () => {
    const env = testEnv({ SERPAPI_KEY: 'k'.repeat(12) });
    await setCfg(env, (c) => { c.monitoring.sources.travelpayouts.enabled = false; c.trip.dates = ['2026-11-10']; });
    const f = fakeFetch((url) => jsonRes(serpResponse(url.searchParams.get('outbound_date')!, 1)));
    await runCycle(env, 'manual', { now: NOW, fetch: f.fn });
    expect(f.calls).toHaveLength(1);
    expect(new URL(f.calls[0].url).searchParams.get('adults')).toBe('1');
    const o = q(env, `SELECT * FROM offers WHERE flight_numbers='LA3300'`)[0];
    expect(o.price_per_pax).toBe(520);
    expect(o.price_total).toBe(2080);
    expect(o.price_basis).toBe('per_pax_extrapolated');
    expect(o.evidence_level).toBe('single_pax_quoted');
  });

  it('avisa o novo menor preço (qualquer valor) e não repete sem melhora', async () => {
    const env = testEnv({ TRAVELPAYOUTS_TOKEN: 'x'.repeat(10) });
    await setCfg(env, (c) => { c.trip.destinations = ['GRU']; c.trip.maxConnections = 0; c.trip.allowRedEye = true; });
    const make = (p: number) => fakeFetch(() => jsonRes({ success: true, currency: 'brl', data: [
      { origin_airport: 'SSA', destination_airport: 'GRU', price: p, airline: 'G3', flight_number: 1601, departure_at: '2026-11-09T06:40:00-03:00', transfers: 0, duration_to: 140 },
    ] }));
    const lows = () => q(env, `SELECT * FROM alerts WHERE type='new_low' ORDER BY id`);
    await runCycle(env, 'manual', { now: NOW, fetch: make(905).fn });
    expect(lows()).toHaveLength(1);
    expect(lows()[0].title).toMatch(/Melhor preço atual/);
    expect(lows()[0].message).toMatch(/Abrir: https:\/\/www\.aviasales\.com\/search\//);
    await runCycle(env, 'manual', { now: minutesLater(NOW, 20), fetch: make(900).fn }); // melhora < R$ 10
    expect(lows()).toHaveLength(1);
    await runCycle(env, 'manual', { now: minutesLater(NOW, 40), fetch: make(850).fn });
    expect(lows()).toHaveLength(2);
    expect(lows()[1].title).toMatch(/Novo menor preço/);
    const o = q(env, 'SELECT arrive_time FROM offers')[0];
    expect(o.arrive_time).toBe('09:00');
  });
});

describe('medição das datas próximas (ADR 0016 passo 2)', () => {
  it('perto cobre o mês atual e o próximo; a de 3 h fica com os seguintes', async () => {
    const { research, researchNear } = await import('../src/sources/research');
    const { defaultConfig } = await import('../src/config');
    const cfg = defaultConfig();
    const now = new Date('2026-12-04T12:00:00Z');
    const meses = (tasks: any[]) => [...new Set(tasks.map((t) => t.params.month))];
    expect(meses(researchNear.planTasks(cfg, now))).toEqual(['2026-12', '2027-01']);
    expect(meses(research.planTasks(cfg, now))).toEqual(['2027-02']);
    expect(cfg.monitoring.sources['pesquisa-perto'].minIntervalMinutes).toBe(60);
    // desligada, a medição de 3 h volta a cobrir tudo
    cfg.monitoring.sources['pesquisa-perto'].enabled = false;
    expect(meses(research.planTasks(cfg, now))).toEqual(['2026-12', '2027-01', '2027-02']);
  });
});

describe('revisão ampla de 04/12/2026', () => {
  it('SerpApi do painel respeita o teto somado com a conferência dos avisos', async () => {
    const env = testEnv({ SERPAPI_KEY: 'k'.repeat(12) });
    const mes = NOW.toISOString().slice(0, 7);
    await env.DB.prepare("INSERT INTO source_usage (source, window, window_key, count) VALUES ('serpapi-confirma', 'month', ?, 230)").bind(mes).run();
    const f = fakeFetch((url) => jsonRes(serpResponse(url.searchParams.get('outbound_date')!, 1)));
    const r = await runCycle(env, 'manual', { now: NOW, fetch: f.fn });
    expect(f.calls.filter((c) => c.url.includes('serpapi.com'))).toHaveLength(0);
    expect(r.details.some((d: any) => /teto mensal da SerpApi/.test(d.outcome))).toBe(true);
  });

  it('com a medição de hora em hora pausada, a de 3 h volta a cobrir o mês atual', async () => {
    const env = testEnv({ TRAVELPAYOUTS_TOKEN: 'tp-x' });
    await setCfg(env, (c) => {
      c.research.enabled = true;
      c.research.routes = ['SSA-REC'];
    });
    const now = new Date('2026-12-04T12:00:00Z');
    await env.DB.prepare("INSERT OR REPLACE INTO sources (id, name, circuit_open_until) VALUES ('pesquisa-perto', 'x', '2099-01-01T00:00:00Z')").run();
    const f = fakeFetch(() => jsonRes({ success: true, data: [] }));
    await runCycle(env, 'cron', { now, fetch: f.fn });
    const meses = f.calls.filter((c) => c.url.includes('travelpayouts')).map((c) => new URL(c.url).searchParams.get('departure_at'));
    expect(meses).toContain('2026-12');
  });

  it('com a cota do dia da medição de hora em hora esgotada, a de 3 h também cobre o mês atual', async () => {
    const env = testEnv({ TRAVELPAYOUTS_TOKEN: 'tp-x' });
    await setCfg(env, (c) => {
      c.research.enabled = true;
      c.research.routes = ['SSA-REC'];
    });
    const now = new Date('2026-12-04T12:00:00Z');
    await env.DB.prepare("INSERT INTO source_usage (source, window, window_key, count) VALUES ('pesquisa-perto', 'day', '2026-12-04', 99999)").run();
    const f = fakeFetch(() => jsonRes({ success: true, data: [] }));
    await runCycle(env, 'cron', { now, fetch: f.fn });
    expect(f.calls.map((c) => new URL(c.url).searchParams.get('departure_at'))).toContain('2026-12');
  });
});
