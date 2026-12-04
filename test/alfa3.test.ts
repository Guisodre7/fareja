/**
 * Alfa, etapa 3: contas do público. E-mails e pessoas são sintéticos; o "carteiro" do teste
 * guarda as mensagens em vez de enviar.
 */
import { describe, expect, it } from 'vitest';
import { LOGIN_MAX_ATTEMPTS, SESSION_COOKIE, createInvite, handleAppApi, sha256 } from '../src/accounts';
import type { EmailMessage, EmailSender } from '../src/email';
import { handleApi } from '../src/api';
import { handleRequest } from '../src/router';
import { NOW, PASSWORD, testEnv } from './helpers/env';

function carteiro() {
  const caixa: EmailMessage[] = [];
  const mailer: EmailSender = { send: async (m) => (caixa.push(m), { ok: true }) };
  return { caixa, mailer };
}

const call = (env: any, mailer: EmailSender, path: string, body?: unknown, cookie = '', now = NOW) =>
  handleAppApi(
    new Request(`https://app.raero.com.br${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { 'content-type': 'application/json', 'x-raero': '1', cookie, 'cf-connecting-ip': '198.51.100.20' },
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
    env,
    { now, fetch: (async () => new Response('{}')) as any, mailer },
  );

const cookieDe = (r: Response) => {
  const c = r.headers.get('set-cookie')!;
  expect(c).toMatch(/HttpOnly/);
  expect(c).toMatch(/Secure/);
  expect(c).toMatch(/SameSite=Lax/);
  return c.split(';')[0];
};
const tokenDe = (m: EmailMessage, rota: string) => new RegExp(`${rota}#t=([A-Za-z0-9_-]+)`).exec(m.text)![1];

async function pessoaComConta(env: any, email: string) {
  const { caixa, mailer } = carteiro();
  await env.DB.prepare('INSERT INTO waitlist (email, created_at, consent_version, consent_at) VALUES (?, ?, ?, ?)').bind(email, NOW.toISOString(), 'lista-v1', NOW.toISOString()).run();
  const w = await env.DB.prepare('SELECT id FROM waitlist WHERE email = ?').bind(email).first();
  expect((await createInvite(env, w.id, 'dono@x.com', { now: NOW, fetch: fetch, mailer })).sent).toBe(true);
  const r = await call(env, mailer, '/api/app/convite/aceitar', { token: tokenDe(caixa[0], '/convite'), termos: true });
  expect(r.status).toBe(200);
  return { cookie: cookieDe(r), mailer, caixa };
}

describe('convite e criação de conta', () => {
  it('convite da lista vira conta com consentimento registrado; o link vale uma vez só', async () => {
    const env = testEnv();
    const { caixa, mailer } = carteiro();
    await env.DB.prepare("INSERT INTO waitlist (email, created_at) VALUES ('ana@exemplo.com', '2026-10-01T00:00:00Z')").run();
    const r0 = await createInvite(env, 1, 'dono@x.com', { now: NOW, fetch, mailer });
    expect(r0).toMatchObject({ ok: true, sent: true });
    expect(caixa[0].to).toBe('ana@exemplo.com');
    expect(caixa[0].subject).toBe('Seu acesso ao Raero está pronto');
    const token = tokenDe(caixa[0], '/convite');
    // o banco guarda só o hash do link
    const inv = await env.DB.prepare('SELECT token_hash FROM invites').first<any>();
    expect(inv.token_hash).toBe(await sha256(token));
    expect((await call(env, mailer, '/api/app/convite/aceitar', { token, termos: false })).status).toBe(400);
    const ok = await call(env, mailer, '/api/app/convite/aceitar', { token, termos: true, novidades: true });
    expect(ok.status).toBe(200);
    const cookie = cookieDe(ok);
    expect(cookie.startsWith(`${SESSION_COOKIE}=`)).toBe(true);
    const eu: any = await (await call(env, mailer, '/api/app/eu', undefined, cookie)).json();
    expect(eu).toMatchObject({ email: 'ana@exemplo.com', novidades: true });
    const consents = await env.DB.prepare('SELECT purpose, version FROM consents ORDER BY purpose').all<any>();
    expect(consents.results).toEqual([
      { purpose: 'novidades', version: 'novidades-v1' },
      { purpose: 'termos', version: 'termos-alfa-v1' },
    ]);
    expect((await call(env, mailer, '/api/app/convite/aceitar', { token, termos: true })).status).toBe(400);
    expect((await createInvite(env, 1, 'dono@x.com', { now: NOW, fetch, mailer })).error).toBe('Essa pessoa já tem conta.');
  });

  it('convite vencido (mais de 7 dias) não vale', async () => {
    const env = testEnv();
    const { caixa, mailer } = carteiro();
    await env.DB.prepare("INSERT INTO waitlist (email, created_at) VALUES ('bia@exemplo.com', '2026-10-01T00:00:00Z')").run();
    await createInvite(env, 1, 'dono@x.com', { now: NOW, fetch, mailer });
    const depois = new Date(NOW.getTime() + 8 * 86_400_000);
    expect((await call(env, mailer, '/api/app/convite/aceitar', { token: tokenDe(caixa[0], '/convite'), termos: true }, '', depois)).status).toBe(400);
  });

  it('pelo admin, sem a chave da Brevo, o convite fica registrado como "não enviado"', async () => {
    const env = testEnv();
    await env.DB.prepare("INSERT INTO waitlist (email, created_at) VALUES ('caio@exemplo.com', '2026-10-01T00:00:00Z')").run();
    const login = await handleApi(new Request('https://radar.test/api/login', { method: 'POST', body: JSON.stringify({ password: PASSWORD }) }), env, { now: () => NOW });
    const cookie = login.headers.get('set-cookie')!.split(';')[0];
    const r = await handleApi(
      new Request('https://radar.test/api/admin/convites', { method: 'POST', headers: { cookie, 'x-radar': '1' }, body: JSON.stringify({ waitlistId: 1 }) }),
      env,
      { now: () => NOW },
    );
    expect(await r.json()).toMatchObject({ ok: true, enviado: false });
    const d: any = await (await handleApi(new Request('https://radar.test/api/admin/convites', { headers: { cookie } }), env, { now: () => NOW })).json();
    expect(d.invites[0]).toMatchObject({ email: 'c•••@exemplo.com', status: 'nao_enviado' });
  });
});

describe('entrar por link ou código', () => {
  it('quem não tem conta recebe a mesma resposta e nenhum e-mail', async () => {
    const env = testEnv();
    const { caixa, mailer } = carteiro();
    const r: any = await (await call(env, mailer, '/api/app/entrar', { email: 'ninguem@exemplo.com' })).json();
    expect(r.mensagem).toMatch(/Se este e-mail tiver uma conta/);
    expect(caixa).toHaveLength(0);
  });

  it('entra com o código; erros contam tentativas e travam o pedido', async () => {
    const env = testEnv();
    const { mailer, caixa } = await pessoaComConta(env, 'dani@exemplo.com');
    await call(env, mailer, '/api/app/entrar', { email: 'DANI@exemplo.com' });
    const msg = caixa.at(-1)!;
    const code = /Código: (\d{6})/.exec(msg.text)![1];
    expect(msg.subject).toContain(code);
    const errado = code === '000000' ? '111111' : '000000';
    for (let i = 0; i < LOGIN_MAX_ATTEMPTS; i++) expect((await call(env, mailer, '/api/app/entrar/confirmar', { email: 'dani@exemplo.com', code: errado })).status).toBe(400);
    // depois de 5 erros, nem o código certo vale
    expect((await call(env, mailer, '/api/app/entrar/confirmar', { email: 'dani@exemplo.com', code })).status).toBe(400);
  });

  it('o pedido de login responde antes do e-mail (mesmo tempo com ou sem conta); o e-mail sai depois', async () => {
    const env = testEnv();
    const { caixa } = await pessoaComConta(env, 'gui@exemplo.com');
    let soltar!: () => void;
    const portao = new Promise<void>((r) => (soltar = r));
    const lento: EmailSender = { send: async (m) => (await portao, caixa.push(m), { ok: true }) };
    const pendentes: Promise<unknown>[] = [];
    const pedir = (email: string) =>
      handleAppApi(
        new Request('https://app.raero.com.br/api/app/entrar', { method: 'POST', headers: { 'content-type': 'application/json', 'x-raero': '1', 'cf-connecting-ip': '198.51.100.21' }, body: JSON.stringify({ email }) }),
        env,
        { now: NOW, fetch, mailer: lento, waitUntil: (p) => pendentes.push(p) },
      );
    const antes = caixa.length;
    const [com, sem] = await Promise.all([pedir('gui@exemplo.com'), pedir('ninguem@exemplo.com')]);
    expect(await com.json()).toEqual(await sem.json());
    expect(caixa.length).toBe(antes); // respondeu sem esperar o e-mail
    soltar();
    await Promise.all(pendentes);
    expect(caixa.length).toBe(antes + 1);
    expect(caixa.at(-1)!.to).toBe('gui@exemplo.com');
  });

  it('tentativas simultâneas não passam de 5 por código', async () => {
    const env = testEnv();
    const { mailer, caixa } = await pessoaComConta(env, 'ema@exemplo.com');
    await call(env, mailer, '/api/app/entrar', { email: 'ema@exemplo.com' });
    const code = /Código: (\d{6})/.exec(caixa.at(-1)!.text)![1];
    const errados = Array.from({ length: 20 }, (_, i) => String((Number(code) + 1 + i) % 1_000_000).padStart(6, '0'));
    await Promise.all(errados.map((c) => call(env, mailer, '/api/app/entrar/confirmar', { email: 'ema@exemplo.com', code: c })));
    expect((await env.DB.prepare('SELECT MAX(attempts) AS n FROM login_tokens').first<any>()).n).toBe(LOGIN_MAX_ATTEMPTS);
    // nem o código certo entra depois disso (400 pelo pedido travado ou 429 pelo limite por IP)
    expect([400, 429]).toContain((await call(env, mailer, '/api/app/entrar/confirmar', { email: 'ema@exemplo.com', code })).status);
  });

  it('entra com o link uma vez só; o link vence em 15 minutos', async () => {
    const env = testEnv();
    const { mailer, caixa } = await pessoaComConta(env, 'edu@exemplo.com');
    await call(env, mailer, '/api/app/entrar', { email: 'edu@exemplo.com' });
    const token = tokenDe(caixa.at(-1)!, '/entrar');
    const r = await call(env, mailer, '/api/app/entrar/confirmar', { token });
    expect(r.status).toBe(200);
    expect((await call(env, mailer, '/api/app/entrar/confirmar', { token })).status).toBe(400);
    await call(env, mailer, '/api/app/entrar', { email: 'edu@exemplo.com' });
    const t2 = tokenDe(caixa.at(-1)!, '/entrar');
    expect((await call(env, mailer, '/api/app/entrar/confirmar', { token: t2 }, '', new Date(NOW.getTime() + 16 * 60_000))).status).toBe(400);
  });

  it('pedidos sem o cabeçalho anti-CSRF são recusados', async () => {
    const env = testEnv();
    const r = await handleAppApi(new Request('https://app.raero.com.br/api/app/entrar', { method: 'POST', body: '{}' }), env, { now: NOW, fetch });
    expect(r.status).toBe(403);
  });
});

describe('isolamento, sessões e LGPD', () => {
  it('cada pessoa só vê os próprios dados; cookie inventado não entra', async () => {
    const env = testEnv();
    const a = await pessoaComConta(env, 'fabi@exemplo.com');
    const b = await pessoaComConta(env, 'gil@exemplo.com');
    expect(((await (await call(env, a.mailer, '/api/app/eu', undefined, a.cookie)).json()) as any).email).toBe('fabi@exemplo.com');
    expect(((await (await call(env, b.mailer, '/api/app/eu', undefined, b.cookie)).json()) as any).email).toBe('gil@exemplo.com');
    expect((await call(env, a.mailer, '/api/app/eu', undefined, `${SESSION_COOKIE}=inventado-inventado-inventado`)).status).toBe(401);
  });

  it('sessão vence com 30 dias sem uso; "sair de todos" derruba todos os aparelhos', async () => {
    const env = testEnv();
    const a = await pessoaComConta(env, 'hel@exemplo.com');
    expect((await call(env, a.mailer, '/api/app/eu', undefined, a.cookie, new Date(NOW.getTime() + 31 * 86_400_000))).status).toBe(401);
    const b = await pessoaComConta(env, 'ian@exemplo.com');
    await call(env, b.mailer, '/api/app/entrar', { email: 'ian@exemplo.com' });
    const segundo = cookieDe(await call(env, b.mailer, '/api/app/entrar/confirmar', { token: tokenDe(b.caixa.at(-1)!, '/entrar') }));
    expect((await call(env, b.mailer, '/api/app/sair-de-todos', {}, b.cookie)).status).toBe(200);
    expect((await call(env, b.mailer, '/api/app/eu', undefined, segundo)).status).toBe(401);
  });

  it('baixar meus dados não expõe hashes; excluir apaga conta, sessões, consentimentos, convite e lista de espera', async () => {
    const env = testEnv();
    const a = await pessoaComConta(env, 'ju@exemplo.com');
    const dump = await (await call(env, a.mailer, '/api/app/meus-dados', undefined, a.cookie)).text();
    expect(dump).toContain('ju@exemplo.com');
    expect(dump).not.toMatch(/id_hash|token_hash|code_hash/);
    expect((await call(env, a.mailer, '/api/app/excluir-conta', { confirmacao: 'outro@exemplo.com' }, a.cookie)).status).toBe(400);
    // cadastro pendente com o mesmo e-mail (dado SINTÉTICO): sai junto
    await env.DB.prepare("INSERT INTO signups (token_hash, code_hash, email, created_at, expires_at) VALUES ('t', 'c', 'ju@exemplo.com', '2026-01-01T00:00:00Z', '2099-01-01T00:00:00Z')").run();
    expect((await call(env, a.mailer, '/api/app/excluir-conta', { confirmacao: 'JU@exemplo.com' }, a.cookie)).status).toBe(200);
    for (const t of ['users', 'sessions', 'consents', 'invites', 'waitlist', 'login_tokens', 'signups']) {
      expect((await env.DB.prepare(`SELECT COUNT(*) AS n FROM ${t}`).first<any>()).n, t).toBe(0);
    }
    const log = JSON.stringify((await env.DB.prepare('SELECT * FROM audit_log').all()).results);
    expect(log).toContain('conta.excluida');
    expect(log).not.toContain('ju@exemplo.com');
  });
});

describe('endereços do app', () => {
  const assets = { fetch: async (r: Request) => new Response(`asset:${new URL(r.url).pathname}`) };
  const go = (u: string, over: any = {}, init: RequestInit = {}) => handleRequest(new Request(u, init), { ...testEnv(), ASSETS: assets, ...over } as any, { now: () => NOW });

  it('entrar, convite e conta são públicos; /viagens continua atrás do Access', async () => {
    for (const p of ['/', '/entrar', '/convite', '/conta']) expect(await (await go(`https://app.raero.com.br${p}`)).text(), p).toBe('asset:/app/');
    expect((await go('https://app.raero.com.br/qualquer')).headers.get('location')).toBe('https://app.raero.com.br/');
    expect((await go('https://app.raero.com.br/viagens/')).status).toBe(403);
    expect((await go('https://app.raero.com.br/viagens/api/dashboard')).status).toBe(403);
    expect((await go('https://app.raero.com.br/api/dashboard')).status).toBe(404);
    expect((await go('https://app.raero.com.br/painel/')).headers.get('location')).toBe('https://app.raero.com.br/viagens/');
    expect((await go('https://app.raero.com.br/api/app/estado')).status).toBe(200);
  });

  it('a API das contas não existe no admin nem no site', async () => {
    expect((await go('https://admin.raero.com.br/api/app/estado')).status).toBe(404);
    expect((await go('https://raero.com.br/api/app/estado')).status).toBe(404);
  });
});
