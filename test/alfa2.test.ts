/**
 * Alfa, etapa 2: admin só de operação. Quem entra (Access + admin_users, ou senha enquanto o Access
 * não está no Worker), as seções da API e a troca de endereço do painel pessoal. Dados sintéticos.
 */
import { describe, expect, it } from 'vitest';
import { gateVerdict, maskEmail, weekStart } from '../src/admin';
import { handleApi } from '../src/api';
import { handleRequest } from '../src/router';
import { NOW, PASSWORD, testEnv } from './helpers/env';

const req = (path: string, init: RequestInit = {}) => new Request(`https://radar.test${path}`, init);
const admin = (env: any, path: string, actor?: string, init: RequestInit = {}) => handleApi(req(path, init), env, { now: () => NOW, actor });

async function senhaCookie(env: any) {
  const r = await handleApi(req('/api/login', { method: 'POST', body: JSON.stringify({ password: PASSWORD }) }), env, { now: () => NOW });
  return r.headers.get('set-cookie')!.split(';')[0];
}

describe('quem entra no admin', () => {
  it('com o Access configurado: o e-mail do dono (ADMIN_OWNER_EMAIL) vira dono na primeira entrada; outro e-mail recebe 403', async () => {
    const env = testEnv({ ACCESS_TEAM_DOMAIN: 'x.cloudflareaccess.com', ACCESS_AUD_ADMIN: 'aud', ADMIN_OWNER_EMAIL: 'Dono@Raero.com.br' });
    const me: any = await (await admin(env, '/api/admin/me', 'dono@raero.com.br')).json();
    expect(me).toMatchObject({ email: 'dono@raero.com.br', role: 'dono', via: 'access', accessEnforced: true });
    expect((await env.DB.prepare('SELECT role FROM admin_users WHERE email = ?').bind('dono@raero.com.br').first<any>()).role).toBe('dono');
    expect((await admin(env, '/api/admin/me', 'outra@pessoa.com')).status).toBe(403);
    // com o Access no Worker, a senha sozinha não abre o admin
    const cookie = await senhaCookie(env);
    expect((await admin(env, '/api/admin/me', undefined, { headers: { cookie } })).status).toBe(401);
  });

  it('papel "leitura" vê tudo mas não mexe nas fontes; mudanças exigem o cabeçalho anti-CSRF', async () => {
    const env = testEnv({ ACCESS_TEAM_DOMAIN: 'x.cloudflareaccess.com', ACCESS_AUD_ADMIN: 'aud' });
    await env.DB.prepare("INSERT INTO admin_users (email, role, created_at, created_by) VALUES ('leitor@x.com','leitura','t','teste'), ('dono@x.com','dono','t','teste')").run();
    expect((await admin(env, '/api/admin/visao-geral', 'leitor@x.com')).status).toBe(200);
    const post = (actor: string, headers: Record<string, string> = { 'x-radar': '1' }) =>
      admin(env, '/api/admin/fontes/reativar', actor, { method: 'POST', headers, body: JSON.stringify({ source: 'travelpayouts' }) });
    expect((await post('leitor@x.com')).status).toBe(403);
    expect((await post('dono@x.com', {})).status).toBe(403);
    expect((await post('dono@x.com')).status).toBe(200);
    const log = await env.DB.prepare('SELECT actor, action FROM audit_log').all<any>();
    expect(log.results).toContainEqual({ actor: 'dono@x.com', action: 'fonte.reativada' });
  });

  it('sem o Access no Worker: vale a sessão da senha (como hoje); sem sessão, 401', async () => {
    const env = testEnv();
    expect((await admin(env, '/api/admin/me')).status).toBe(401);
    const cookie = await senhaCookie(env);
    const me: any = await (await admin(env, '/api/admin/me', undefined, { headers: { cookie } })).json();
    expect(me).toMatchObject({ role: 'dono', via: 'senha', accessEnforced: false });
  });
});

describe('seções do admin', () => {
  it('respondem com banco vazio, sem quebrar', async () => {
    const env = testEnv();
    const cookie = await senhaCookie(env);
    for (const s of ['visao-geral', 'fase0', 'lista', 'cliques', 'fontes', 'agendador', 'auditoria']) {
      const r = await admin(env, `/api/admin/${s}`, undefined, { headers: { cookie } });
      expect(r.status, s).toBe(200);
    }
    const v: any = await (await admin(env, '/api/admin/visao-geral', undefined, { headers: { cookie } })).json();
    expect(v.goal).toBe(0.15);
    expect(v.thresholds.map((t: any) => t.verdict)).toEqual(['sem_dados', 'sem_dados']);
  });

  it('lista de espera: e-mails mascarados, semanas e rotas mais pedidas (dados sintéticos)', async () => {
    const env = testEnv();
    await env.DB.prepare(
      `INSERT INTO waitlist (email, route, created_at, consent_version, consent_at) VALUES
       ('ana@exemplo.com', 'São Paulo → Recife', '2026-10-28T10:00:00Z', 'lista-v1', '2026-10-28T10:00:00Z'),
       ('bia@exemplo.com', 'são paulo → recife', '2026-10-29T10:00:00Z', 'lista-v1', '2026-10-29T10:00:00Z'),
       ('caio@exemplo.com', NULL, '2026-10-01T10:00:00Z', NULL, NULL)`,
    ).run();
    const cookie = await senhaCookie(env);
    const d: any = await (await admin(env, '/api/admin/lista', undefined, { headers: { cookie } })).json();
    expect(d.total).toBe(3);
    expect(d.last7d).toBe(2);
    expect(d.topRoutes).toEqual([{ route: 'são paulo → recife', count: 2 }]);
    expect(d.recent[0]).toMatchObject({ email: 'b•••@exemplo.com', consentVersion: 'lista-v1' });
    expect(JSON.stringify(d)).not.toContain('ana@exemplo.com');
    expect(d.weeks).toHaveLength(12);
    expect(d.weeks.at(-1)).toEqual({ week: '2026-10-26', count: 2 });
  });

  it('veredito só com amostra suficiente; máscara e semana', () => {
    expect(gateVerdict({ activations: 10, rate: 0.5 })).toBe('sem_dados');
    expect(gateVerdict({ activations: 40, rate: 0.15 })).toBe('acima');
    expect(gateVerdict({ activations: 40, rate: 0.14 })).toBe('abaixo');
    expect(maskEmail('ana.silva@gmail.com')).toBe('a•••@gmail.com');
    expect(weekStart('2026-11-30T02:00:00Z')).toBe('2026-11-30');
    expect(weekStart('2026-11-29T23:00:00Z')).toBe('2026-11-23');
  });
});

describe('endereços na etapa 2', () => {
  const assets = { fetch: async (r: Request) => new Response(`asset:${new URL(r.url).pathname}`) };
  const go = (u: string, over: any = {}) => handleRequest(new Request(u), { ...testEnv(), ASSETS: assets, ...over } as any, { now: () => NOW });

  it('admin abre o admin novo; /painel continua no admin até o app ter Access, depois vai para /viagens/', async () => {
    expect((await go('https://admin.raero.com.br/')).headers.get('location')).toBe('https://admin.raero.com.br/admin/');
    expect(await (await go('https://admin.raero.com.br/admin/')).text()).toBe('asset:/admin/');
    expect(await (await go('https://admin.raero.com.br/painel/')).text()).toBe('asset:/painel/');
    const pronto = { ACCESS_TEAM_DOMAIN: 'x.cloudflareaccess.com', ACCESS_AUD_APP: 'aud-app' };
    expect((await go('https://admin.raero.com.br/painel/', pronto)).headers.get('location')).toBe('https://app.raero.com.br/viagens/');
  });

  it('a API do admin não existe no site público nem no workers.dev', async () => {
    expect((await go('https://raero.com.br/api/admin/me')).status).toBe(404);
    expect((await go('https://radar-aereo.radar-aereo.workers.dev/api/admin/me')).status).toBe(404);
  });
});
