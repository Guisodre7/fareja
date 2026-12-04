/**
 * Alfa, etapa 1: endereços (workers.dev fechado, app só com Access), validação do token do
 * Cloudflare Access, log de auditoria e prova de consentimento da lista de espera.
 * Chaves e tokens aqui são gerados na hora pelo próprio teste (sintéticos).
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { clearJwksCache, verifyAccessJwt } from '../src/access';
import { WAITLIST_CONSENT_VERSION, handleApi } from '../src/api';
import { handleRequest, hostRole } from '../src/router';
import { NOW, PASSWORD, testEnv } from './helpers/env';

const TEAM = 'raero-teste.cloudflareaccess.com';
const AUD = 'aud-do-admin-teste';

const b64u = (b: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(b as ArrayBuffer)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
const b64uJson = (o: unknown) => b64u(new TextEncoder().encode(JSON.stringify(o)));

async function keyPair() {
  return crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
}

async function makeJwt(priv: CryptoKey, claims: Record<string, unknown>, kid = 'chave-1') {
  const head = b64uJson({ alg: 'RS256', kid, typ: 'JWT' });
  const body = b64uJson(claims);
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', priv, new TextEncoder().encode(`${head}.${body}`));
  return `${head}.${body}.${b64u(sig)}`;
}

const nowS = Math.floor(NOW.getTime() / 1000);
const goodClaims = (over: Record<string, unknown> = {}) => ({ iss: `https://${TEAM}`, aud: [AUD], email: 'Dono@Raero.com.br', sub: 'u1', exp: nowS + 3600, nbf: nowS - 10, ...over });

let pair: CryptoKeyPair;
let jwksFetch: typeof fetch;
let jwksCalls = 0;

beforeEach(async () => {
  clearJwksCache();
  pair = await keyPair();
  const pub = (await crypto.subtle.exportKey('jwk', pair.publicKey)) as JsonWebKey;
  jwksCalls = 0;
  jwksFetch = (async (u: string) => {
    jwksCalls++;
    expect(String(u)).toBe(`https://${TEAM}/cdn-cgi/access/certs`);
    return new Response(JSON.stringify({ keys: [{ kid: 'chave-1', kty: 'RSA', alg: 'RS256', n: pub.n, e: pub.e }] }));
  }) as any;
});

describe('token do Cloudflare Access', () => {
  const verify = (t: string | null) => verifyAccessJwt(t, { team: TEAM, aud: AUD, now: NOW, fetch: jwksFetch });

  it('aceita token válido e devolve o e-mail em minúsculas; guarda as chaves em memória', async () => {
    const who = await verify(await makeJwt(pair.privateKey, goodClaims()));
    expect(who).toEqual({ email: 'dono@raero.com.br', sub: 'u1' });
    await verify(await makeJwt(pair.privateKey, goodClaims()));
    expect(jwksCalls).toBe(1);
  });

  it('recusa token de outra aplicação, de outro emissor, vencido, sem e-mail ou adulterado', async () => {
    expect(await verify(await makeJwt(pair.privateKey, goodClaims({ aud: ['outra-app'] })))).toBeNull();
    expect(await verify(await makeJwt(pair.privateKey, goodClaims({ iss: 'https://outra.cloudflareaccess.com' })))).toBeNull();
    expect(await verify(await makeJwt(pair.privateKey, goodClaims({ exp: nowS - 3600 })))).toBeNull();
    expect(await verify(await makeJwt(pair.privateKey, goodClaims({ email: undefined })))).toBeNull();
    const t = await makeJwt(pair.privateKey, goodClaims());
    const [h, , s] = t.split('.');
    expect(await verify(`${h}.${b64uJson(goodClaims({ email: 'intruso@x.com' }))}.${s}`)).toBeNull();
    expect(await verify(null)).toBeNull();
    expect(await verify('lixo')).toBeNull();
  });

  it('recusa token assinado por outra chave', async () => {
    const other = await keyPair();
    expect(await verify(await makeJwt(other.privateKey, goodClaims()))).toBeNull();
    expect(await verify(await makeJwt(pair.privateKey, goodClaims(), 'chave-desconhecida'))).toBeNull();
  });
});

describe('endereços na Alfa (etapa 1)', () => {
  const assets = { fetch: async (r: Request) => new Response(`asset:${new URL(r.url).pathname}`) };
  const env = (over: any = {}) => ({ ...testEnv(), ASSETS: assets, ...over }) as any;
  const go = (u: string, e = env(), headers: Record<string, string> = {}) => handleRequest(new Request(u, { headers }), e, { now: () => NOW, fetch: jwksFetch });

  it('classifica os endereços', () => {
    expect(hostRole('raero.com.br')).toBe('site');
    expect(hostRole('admin.raero.com.br')).toBe('admin');
    expect(hostRole('app.raero.com.br')).toBe('app');
    expect(hostRole('radar-aereo.radar-aereo.workers.dev')).toBe('reserva');
    expect(hostRole('abc123-radar-aereo.radar-aereo.workers.dev')).toBe('reserva');
    expect(hostRole('localhost')).toBe('local');
  });

  it('workers.dev serve só o site público: painel e API privada não respondem ali', async () => {
    const wd = 'https://radar-aereo.radar-aereo.workers.dev';
    expect(await (await go(`${wd}/`)).text()).toBe('asset:/');
    expect((await go(`${wd}/painel/`)).headers.get('location')).toBe('https://admin.raero.com.br/painel/');
    expect((await go(`${wd}/api/dashboard`)).status).toBe(404);
    expect((await go(`${wd}/api/login`)).status).toBe(404);
    expect((await go(`${wd}/api/health`)).status).toBe(200);
    // link antigo de notificação continua chegando à oferta, agora pelo admin
    expect((await go(`${wd}/api/go/12?from=alertas`)).headers.get('location')).toBe('https://admin.raero.com.br/api/go/12?from=alertas');
  });

  it('site público também não expõe a API privada', async () => {
    expect((await go('https://raero.com.br/api/dashboard')).status).toBe(404);
    expect((await go('https://raero.com.br/api/health')).status).toBe(200);
  });

  it('admin sem Access configurado continua como hoje (senha)', async () => {
    expect(await (await go('https://admin.raero.com.br/painel/')).text()).toBe('asset:/painel/');
    expect((await go('https://admin.raero.com.br/api/dashboard')).status).toBe(401);
  });

  it('admin com Access configurado exige o token; arquivos visuais passam para a página de acesso restrito', async () => {
    const e = env({ ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD_ADMIN: AUD });
    const sem = await go('https://admin.raero.com.br/painel/', e);
    expect(sem.status).toBe(403);
    expect(await sem.text()).toBe('asset:/sem-acesso.html');
    expect((await go('https://admin.raero.com.br/api/dashboard', e)).status).toBe(403);
    expect((await go('https://admin.raero.com.br/site.css', e)).status).toBe(200);
    expect((await go('https://admin.raero.com.br/painel/index.html', e)).status).toBe(403);
    expect((await go('https://admin.raero.com.br/app.js', e)).status).toBe(403);
    const ok = await go('https://admin.raero.com.br/painel/', e, { 'cf-access-jwt-assertion': await makeJwt(pair.privateKey, goodClaims()) });
    expect(await ok.text()).toBe('asset:/painel/');
  });

  it('app.raero.com.br fica fechado sem Access configurado e serve /viagens/ com ele', async () => {
    expect((await go('https://app.raero.com.br/viagens/')).status).toBe(403);
    const e = env({ ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD_APP: AUD });
    const h = { 'cf-access-jwt-assertion': await makeJwt(pair.privateKey, goodClaims()) };
    expect(await (await go('https://app.raero.com.br/viagens/', e, h)).text()).toBe('asset:/painel/');
    expect(await (await go('https://app.raero.com.br/', e, h)).text()).toBe('asset:/app/'); // etapa 3: raiz do app = entrar
    expect((await go('https://app.raero.com.br/painel/', e, h)).headers.get('location')).toBe('https://app.raero.com.br/viagens/');
    expect((await go('https://app.raero.com.br/viagens/api/dashboard', e, h)).status).toBe(401); // ainda pede a senha do painel
  });

  it('a API do admin, da Sala e das contas não passa pelo /viagens/api do app (mesmo com o Access do app)', async () => {
    const e = env({ ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD_APP: AUD, ADMIN_OWNER_EMAIL: goodClaims().email } as any);
    const h = { 'cf-access-jwt-assertion': await makeJwt(pair.privateKey, goodClaims()) };
    for (const p of ['/viagens/api/admin/fase0', '/viagens/api/admin/usuarios', '/viagens/api/admin', '/viagens/api/mesa/agente/cargos', '/viagens/api/app/eu'])
      expect((await go(`https://app.raero.com.br${p}`, e, h)).status, p).toBe(404);
  });
});

describe('log de auditoria', () => {
  it('registra login e alterações com o e-mail do Access como autor, sem a senha', async () => {
    const env = testEnv();
    const r = await handleApi(new Request('https://radar.test/api/login', { method: 'POST', body: JSON.stringify({ password: PASSWORD }) }), env, { now: () => NOW, actor: 'dono@raero.com.br' });
    const cookie = r.headers.get('set-cookie')!.split(';')[0];
    await handleApi(new Request('https://radar.test/api/login', { method: 'POST', body: JSON.stringify({ password: 'errada' }) }), env, { now: () => NOW });
    await handleApi(
      new Request('https://radar.test/api/monitoring', { method: 'POST', headers: { cookie, 'x-radar': '1' }, body: JSON.stringify({ enabled: false }) }),
      env,
      { now: () => NOW, actor: 'dono@raero.com.br' },
    );
    const rows = (await env.DB.prepare("SELECT actor, action, target FROM audit_log WHERE actor <> 'sistema' ORDER BY id").all<any>()).results;
    expect(rows).toEqual([
      { actor: 'dono@raero.com.br', action: 'login.ok', target: null },
      { actor: 'senha', action: 'login.falhou', target: null },
      { actor: 'dono@raero.com.br', action: 'monitoramento.pausado', target: 'config:1' },
    ]);
    const all = JSON.stringify((await env.DB.prepare('SELECT * FROM audit_log').all()).results);
    expect(all).not.toContain(PASSWORD);
  });
});

describe('consentimento da lista de espera', () => {
  it('guarda a versão do texto aceito e quando', async () => {
    const env = testEnv();
    const r = await handleApi(
      new Request('https://radar.test/api/lista', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'pessoa@exemplo.com', consent: true }) }),
      env,
      { now: () => NOW },
    );
    expect(r.status).toBe(200);
    const row = await env.DB.prepare('SELECT consent_version, consent_at FROM waitlist').first<any>();
    expect(row).toEqual({ consent_version: WAITLIST_CONSENT_VERSION, consent_at: NOW.toISOString() });
  });
});

describe('arquivo principal do Worker', () => {
  it('exporta só o handler (o runtime trata cada export nomeado como entrypoint)', async () => {
    const mod = await import('../src/index');
    expect(Object.keys(mod)).toEqual(['default']);
  });
});
