/**
 * Alfa, etapa 5: usuários no admin e ambiente de staging. Pessoas sintéticas.
 */
import { describe, expect, it } from 'vitest';
import { handleApi } from '../src/api';
import { handleRequest } from '../src/router';
import { NOW, testEnv } from './helpers/env';

const env5 = () => testEnv({ ACCESS_TEAM_DOMAIN: 'x.cloudflareaccess.com', ACCESS_AUD_ADMIN: 'aud' });
const admin = (env: any, path: string, actor: string, body?: unknown) =>
  handleApi(
    new Request(`https://radar.test${path}`, { method: body === undefined ? 'GET' : 'POST', headers: { 'x-radar': '1' }, body: body === undefined ? undefined : JSON.stringify(body) }),
    env,
    { now: () => NOW, actor },
  );

async function base(env: any) {
  await env.DB.prepare("INSERT INTO admin_users (email, role, created_at, created_by) VALUES ('dono@x.com','dono','t','teste'), ('leitor@x.com','leitura','t','teste')").run();
  await env.DB.prepare("INSERT INTO users (id, email, created_at) VALUES (7, 'gabi@exemplo.com', '2026-10-01T00:00:00Z')").run();
  await env.DB.prepare("INSERT INTO sessions (id_hash, user_id, created_at, last_seen_at, expires_at) VALUES ('h1', 7, 't', 't', '2027-01-01')").run();
  await env.DB.prepare("INSERT INTO waitlist (email, created_at) VALUES ('gabi@exemplo.com', '2026-09-01T00:00:00Z')").run();
}

describe('usuários no admin', () => {
  it('lista com e-mail mascarado; leitura não mexe; dono desconecta e exclui com confirmação', async () => {
    const env = env5();
    await base(env);
    const d: any = await (await admin(env, '/api/admin/usuarios', 'leitor@x.com')).json();
    expect(d.users).toEqual([expect.objectContaining({ id: 7, email: 'g•••@exemplo.com', sessions: 1, trips: 0 })]);
    expect((await admin(env, '/api/admin/usuarios/7/desconectar', 'leitor@x.com', {})).status).toBe(403);
    expect((await admin(env, '/api/admin/usuarios/7/desconectar', 'dono@x.com', {})).status).toBe(200);
    expect((await env.DB.prepare('SELECT COUNT(*) AS n FROM sessions').first<any>()).n).toBe(0);
    expect((await admin(env, '/api/admin/usuarios/7/excluir', 'dono@x.com', { confirmacao: 'sim' })).status).toBe(400);
    expect((await admin(env, '/api/admin/usuarios/7/excluir', 'dono@x.com', { confirmacao: 'EXCLUIR' })).status).toBe(200);
    expect((await env.DB.prepare('SELECT COUNT(*) AS n FROM users').first<any>()).n).toBe(0);
    expect((await env.DB.prepare('SELECT COUNT(*) AS n FROM waitlist').first<any>()).n).toBe(0);
    const log = (await env.DB.prepare('SELECT actor, action FROM audit_log ORDER BY id').all<any>()).results;
    expect(log).toEqual(
      expect.arrayContaining([
        { actor: 'dono@x.com', action: 'conta.desconectada_pelo_admin' },
        { actor: 'dono@x.com', action: 'conta.excluida_pelo_admin' },
      ]),
    );
    expect(JSON.stringify(log)).not.toContain('gabi@');
  });
});

describe('staging', () => {
  const assets = { fetch: async (r: Request) => new Response(`asset:${new URL(r.url).pathname}`) };
  it('no staging o workers.dev serve tudo; em produção, só o site', async () => {
    const u = 'https://radar-aereo-staging.radar-aereo.workers.dev/api/dashboard';
    const prod = await handleRequest(new Request(u), { ...testEnv(), ASSETS: assets } as any, { now: () => NOW });
    expect(prod.status).toBe(404);
    const stg = await handleRequest(new Request(u), { ...testEnv(), ASSETS: assets, STAGING: '1' } as any, { now: () => NOW });
    expect(stg.status).toBe(401); // chegou à API do painel, que pede a senha
  });
});
