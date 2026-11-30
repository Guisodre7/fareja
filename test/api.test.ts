import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { handleApi } from '../src/api';
import worker from '../src/index';
import { LOGIN_MAX_ATTEMPTS } from '../src/auth';
import { fakeFetch, jsonRes, tpResponse } from './fixtures/synthetic';
import { NOW, PASSWORD, testEnv } from './helpers/env';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

async function login(env: any) {
  const r = await handleApi(new Request('https://radar.test/api/login', { method: 'POST', body: JSON.stringify({ password: PASSWORD }) }), env, { now: () => NOW });
  expect(r.status).toBe(200);
  const cookie = r.headers.get('set-cookie')!;
  expect(cookie).toMatch(/HttpOnly/);
  expect(cookie).toMatch(/SameSite=Strict/);
  expect(cookie).toMatch(/Secure/);
  return cookie.split(';')[0];
}

function call(env: any, cookie: string, path: string, method = 'GET', body?: unknown, fetchFn?: typeof fetch) {
  return handleApi(
    new Request(`https://radar.test${path}`, { method, headers: { cookie, 'x-radar': '1' }, body: body ? JSON.stringify(body) : undefined }),
    env,
    { now: () => NOW, fetch: fetchFn },
  );
}

describe('API e segurança', () => {
  it('sem ADMIN_PASSWORD o painel fica bloqueado (fail-closed)', async () => {
    const env = testEnv({ ADMIN_PASSWORD: undefined });
    const r = await handleApi(new Request('https://radar.test/api/dashboard'), env, { now: () => NOW });
    expect(r.status).toBe(503);
  });

  it('exige autenticação; senha errada é recusada e há limite de tentativas', async () => {
    const env = testEnv();
    expect((await handleApi(new Request('https://radar.test/api/dashboard'), env, { now: () => NOW })).status).toBe(401);
    const bad = () => handleApi(new Request('https://radar.test/api/login', { method: 'POST', body: JSON.stringify({ password: 'errada' }) }), env, { now: () => NOW });
    for (let i = 0; i < LOGIN_MAX_ATTEMPTS; i++) expect((await bad()).status).toBe(401);
    expect((await bad()).status).toBe(429);
  });

  it('cookie adulterado não autentica; mutações exigem cabeçalho anti-CSRF', async () => {
    const env = testEnv();
    const cookie = await login(env);
    expect((await call(env, cookie.replace(/.$/, 'x'), '/api/dashboard')).status).toBe(401);
    const noHeader = await handleApi(new Request('https://radar.test/api/search-now', { method: 'POST', headers: { cookie } }), env, { now: () => NOW });
    expect(noHeader.status).toBe(403);
  });

  it('painel funciona sem nenhuma API configurada e oferece links manuais', async () => {
    const env = testEnv();
    const cookie = await login(env);
    const d: any = await (await call(env, cookie, '/api/dashboard')).json();
    expect(d.config.name).toBe('Salvador → São Paulo — Novembro 2026');
    expect(d.offers).toHaveLength(0);
    expect(d.summary.sourcesAutomated).toBe(0);
    expect(d.summary.scheduler.message).toMatch(/Nenhuma fonte automática/);
    expect(d.sources.every((s: any) => s.state === 'sem_credencial')).toBe(true);
    expect(d.manualLinks).toHaveLength(12); // 4 datas × 3 destinos
    expect(d.manualLinks[0].links.map((l: any) => l.provider)).toEqual(expect.arrayContaining(['LATAM', 'GOL', 'Azul', 'Google Flights']));
    const s: any = await (await call(env, cookie, '/api/search-now', 'POST')).json();
    expect(s.status).toBe('skipped');
  });

  it('adiciona 13/11/2026 e remove uma data pelo painel; configuração persiste', async () => {
    const env = testEnv();
    const cookie = await login(env);
    const d: any = await (await call(env, cookie, '/api/dashboard')).json();
    const id = d.config.id;
    const add: any = await (await call(env, cookie, `/api/configs/${id}/dates`, 'POST', { date: '2026-11-13' })).json();
    expect(add.dates).toContain('2026-11-13');
    expect((await call(env, cookie, `/api/configs/${id}/dates`, 'POST', { date: '2026-10-01' })).status).toBe(400);
    const del: any = await (await call(env, cookie, `/api/configs/${id}/dates/2026-11-09`, 'DELETE')).json();
    expect(del.dates).toEqual(['2026-11-10', '2026-11-11', '2026-11-12', '2026-11-13']);

    // salvar pela edição completa (passageiros/orçamento) e reler em "nova sessão"
    const cfg = (await (await call(env, cookie, `/api/configs/${id}`)).json() as any).cfg;
    cfg.trip.adults = 5;
    cfg.price.maxTotal = 3500;
    expect((await call(env, cookie, `/api/configs/${id}`, 'PUT', { name: 'Minha busca', config: cfg })).status).toBe(200);
    const cookie2 = await login(env);
    const again: any = await (await call(env, cookie2, `/api/configs/${id}`)).json();
    expect(again.name).toBe('Minha busca');
    expect(again.cfg.trip.adults).toBe(5);
    expect(again.cfg.price.maxTotal).toBe(3500);

    // configuração inválida é recusada com detalhes
    cfg.trip.destinations = [];
    const bad: any = await (await call(env, cookie, `/api/configs/${id}`, 'PUT', { config: cfg })).json();
    expect(bad.details.join(' ')).toMatch(/Destinos/);

    // restaurar valores iniciais
    expect((await call(env, cookie, `/api/configs/${id}/restore`, 'POST', { versionId: 'default' })).status).toBe(200);
    const restored: any = await (await call(env, cookie, `/api/configs/${id}`)).json();
    expect(restored.cfg.trip.adults).toBe(4);
    const versions: any = await (await call(env, cookie, `/api/configs/${id}/versions`)).json();
    expect(versions.versions.length).toBeGreaterThanOrEqual(4);
  });

  it('pesquisar agora + confirmação manual + histórico; resposta não expõe secrets', async () => {
    const env = testEnv({ TRAVELPAYOUTS_TOKEN: 'tp-segredo-abcdef', SERPAPI_KEY: 'serp-segredo-ghijkl' });
    const cookie = await login(env);
    const f = fakeFetch((url) => (url.hostname === 'api.travelpayouts.com' ? jsonRes(tpResponse(url.searchParams.get('destination')!)) : jsonRes({ error: 'x' }, 500)));
    const s: any = await (await call(env, cookie, '/api/search-now', 'POST', undefined, f.fn)).json();
    expect(s.tasksRun).toBeGreaterThan(0);
    const raw = await (await call(env, cookie, '/api/dashboard')).text();
    for (const secret of ['tp-segredo-abcdef', 'serp-segredo-ghijkl', PASSWORD, 'segredo-de-sessao-teste']) expect(raw).not.toContain(secret);
    const d = JSON.parse(raw);
    expect(d.offers.length).toBeGreaterThan(0);
    expect(d.offers.every((o: any) => o.status === 'INDICATIVO')).toBe(true);
    expect(d.summary.bestConfirmed).toBeNull();
    const o = d.offers[0];
    expect(o.deep_link).toMatch(/^https:\/\/search\.aviasales\.com\/flights\//);
    expect((await call(env, cookie, `/api/offers/${o.id}/confirm`, 'POST', { total: o.price_total, note: 'conferido no site' })).status).toBe(200);
    const d2: any = await (await call(env, cookie, '/api/dashboard')).json();
    expect(d2.summary.bestConfirmed.id).toBe(o.id);
    expect(d2.alerts.some((a: any) => a.type === 'confirmed')).toBe(true);
    const h: any = await (await call(env, cookie, `/api/history?fare_key=${encodeURIComponent(o.fare_key)}`)).json();
    expect(h.points.length).toBe(1);
    expect(h.points[0].observed_at).toBe(NOW.toISOString());
  });

  it('respostas do Worker incluem cabeçalhos de segurança', async () => {
    const env = testEnv();
    const r = await worker.fetch(new Request('https://radar.test/api/health'), env);
    expect(r.headers.get('content-security-policy')).toMatch(/default-src 'self'/);
    expect(r.headers.get('x-frame-options')).toBe('DENY');
  });
});

describe('proteção das credenciais no repositório', () => {
  it('.gitignore cobre .env e .dev.vars', () => {
    const gi = readFileSync(join(ROOT, '.gitignore'), 'utf8');
    expect(gi).toMatch(/^\.env$/m);
    expect(gi).toMatch(/^\.dev\.vars$/m);
  });
  it('.env.example não contém valores reais', () => {
    const ex = readFileSync(join(ROOT, '.env.example'), 'utf8');
    for (const line of ex.split('\n').filter((l) => /^[A-Z_]+=/.test(l))) expect(line.split('=')[1]).toBe('');
  });
  it('frontend não referencia secrets nem chaves', () => {
    for (const f of readdirSync(join(ROOT, 'public'), { recursive: true }) as string[]) {
      if (!/\.(html|js|css|webmanifest|txt)$/.test(f)) continue;
      const txt = readFileSync(join(ROOT, 'public', f), 'utf8');
      expect(txt).not.toMatch(/api_key=|X-Access-Token|ADMIN_PASSWORD=|bot\d{6,}:/);
    }
  });
});

describe('endereços (site público x painel)', () => {
  const env = () => ({ ...testEnv(), ASSETS: { fetch: async () => new Response('asset') } }) as any;
  const go = (u: string) => worker.fetch(new Request(u), env(), {} as any);
  it('site público manda /painel para o admin; www vai para o domínio principal', async () => {
    expect((await go('https://raero.com.br/painel/')).headers.get('location')).toBe('https://admin.raero.com.br/painel/');
    const www = await go('https://www.raero.com.br/privacidade');
    expect(www.status).toBe(301);
    expect(www.headers.get('location')).toBe('https://raero.com.br/privacidade');
    expect(await (await go('https://raero.com.br/')).text()).toBe('asset');
  });
  it('admin abre direto no painel e serve os arquivos dele; workers.dev continua igual', async () => {
    expect((await go('https://admin.raero.com.br/')).headers.get('location')).toBe('https://admin.raero.com.br/painel/');
    expect(await (await go('https://admin.raero.com.br/app.js')).text()).toBe('asset');
    expect(await (await go('https://admin.raero.com.br/brand/raero-logo.svg')).text()).toBe('asset');
    expect(await (await go('https://admin.raero.com.br/fonts/nunito-sans-latin-800-normal.woff2')).text()).toBe('asset');
    expect((await go('https://admin.raero.com.br/privacidade')).headers.get('location')).toBe('https://admin.raero.com.br/painel/');
    expect(await (await go('https://admin.raero.com.br/painel/')).text()).toBe('asset');
    expect(await (await go('https://radar-aereo.radar-aereo.workers.dev/painel/')).text()).toBe('asset');
  });
});
