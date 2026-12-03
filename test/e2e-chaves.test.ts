/** As chaves dos testes de ponta a ponta nunca valem em produção. */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { handleRequest } from '../src/router';
import { NOW, testEnv } from './helpers/env';

const assets = { fetch: async (r: Request) => new Response(`asset:${new URL(r.url).pathname}`) };
const go = (u: string, over: any = {}, headers: Record<string, string> = {}) =>
  handleRequest(new Request(u, { headers }), { ...testEnv(), ASSETS: assets, ...over } as any, { now: () => NOW });

describe('chaves só de teste (DEV_HOST_HEADER, DEV_UPSTREAM_URL)', () => {
  it('em endereço real, o cabeçalho de teste é ignorado', async () => {
    // site público não vira admin nem com a chave ligada
    const r = await go('https://raero.com.br/api/admin/lista', { DEV_HOST_HEADER: '1' }, { 'x-raero-dev-host': 'localhost' });
    expect(r.status).toBe(404);
    const app = await go('https://raero.com.br/conta', { DEV_HOST_HEADER: '1' }, { 'x-raero-dev-host': 'app.raero.com.br' });
    expect(await app.text()).toBe('asset:/conta');
  });

  it('no endereço local, só com a chave ligada o cabeçalho escolhe o papel', async () => {
    const sem = await go('http://localhost:8787/conta', {}, { 'x-raero-dev-host': 'app.raero.com.br' });
    expect(await sem.text()).not.toBe('asset:/app/');
    const com = await go('http://localhost:8787/conta', { DEV_HOST_HEADER: '1' }, { 'x-raero-dev-host': 'app.raero.com.br' });
    expect(await com.text()).toBe('asset:/app/');
  });

  it('a configuração publicada não liga nenhuma das duas', () => {
    const cfg = readFileSync('wrangler.jsonc', 'utf8');
    expect(cfg).not.toMatch(/DEV_HOST_HEADER|DEV_UPSTREAM_URL/);
  });
});
