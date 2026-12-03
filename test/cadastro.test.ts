/** Backlog item 4: criar conta com confirmação de e-mail, atrás da chave CADASTRO_ABERTO. E-mails sintéticos. */
import { describe, expect, it } from 'vitest';
import { LOGIN_MAX_ATTEMPTS, handleAppApi } from '../src/accounts';
import type { EmailMessage, EmailSender } from '../src/email';
import { NOW, testEnv } from './helpers/env';

function carteiro() {
  const caixa: EmailMessage[] = [];
  return { caixa, mailer: { send: async (m) => (caixa.push(m), { ok: true as const }) } as EmailSender };
}
const call = (env: any, mailer: EmailSender, path: string, body?: unknown, cookie = '') =>
  handleAppApi(
    new Request(`https://app.raero.com.br${path}`, { method: body === undefined ? 'GET' : 'POST', headers: { 'content-type': 'application/json', 'x-raero': '1', cookie, 'cf-connecting-ip': '198.51.100.30' }, body: body === undefined ? undefined : JSON.stringify(body) }),
    env,
    { now: NOW, fetch, mailer },
  );

describe('cadastro com e-mail confirmado', () => {
  it('fechado por padrão: a Alfa continua só por convite', async () => {
    const env = testEnv();
    const { mailer, caixa } = carteiro();
    expect(((await (await call(env, mailer, '/api/app/estado')).json()) as any).cadastroAberto).toBe(false);
    expect((await call(env, mailer, '/api/app/criar-conta', { email: 'ana@exemplo.com', termos: true })).status).toBe(403);
    expect(caixa).toHaveLength(0);
  });

  it('aberto: confirma pelo código, cria a conta com consentimento, manda boas-vindas e entra', async () => {
    const env = testEnv({ CADASTRO_ABERTO: '1' });
    const { mailer, caixa } = carteiro();
    expect((await call(env, mailer, '/api/app/criar-conta', { email: 'bia@exemplo.com', termos: false })).status).toBe(400);
    expect((await call(env, mailer, '/api/app/criar-conta', { email: 'Bia@Exemplo.com', termos: true, novidades: true })).status).toBe(200);
    expect(caixa[0].subject).toMatch(/^Confirme o seu e-mail no Raero: \d{6}$/);
    // nada é criado antes de confirmar
    expect((await env.DB.prepare('SELECT COUNT(*) AS n FROM users').first<any>()).n).toBe(0);
    const code = /Código: (\d{6})/.exec(caixa[0].text)![1];
    const r = await call(env, mailer, '/api/app/criar-conta/confirmar', { email: 'bia@exemplo.com', code });
    expect(await r.json()).toMatchObject({ ok: true, novaConta: true });
    const cookie = r.headers.get('set-cookie')!.split(';')[0];
    expect(((await (await call(env, mailer, '/api/app/eu', undefined, cookie)).json()) as any)).toMatchObject({ email: 'bia@exemplo.com', novidades: true });
    expect(caixa.at(-1)!.subject).toBe('Boas-vindas ao Raero');
    expect((await call(env, mailer, '/api/app/criar-conta/confirmar', { email: 'bia@exemplo.com', code })).status).toBe(400); // uso único
  });

  it('link funciona; código errado conta tentativas; e-mail que já tem conta só entra (sem conta nova)', async () => {
    const env = testEnv({ CADASTRO_ABERTO: '1' });
    const { mailer, caixa } = carteiro();
    await call(env, mailer, '/api/app/criar-conta', { email: 'caio@exemplo.com', termos: true });
    const token = /criar#t=([A-Za-z0-9_-]+)/.exec(caixa[0].text)![1];
    expect(await (await call(env, mailer, '/api/app/criar-conta/confirmar', { token })).json()).toMatchObject({ novaConta: true });
    await call(env, mailer, '/api/app/criar-conta', { email: 'caio@exemplo.com', termos: true });
    const msg = caixa.at(-1)!;
    const code = /Código: (\d{6})/.exec(msg.text)![1];
    const errado = code === '000000' ? '111111' : '000000';
    for (let i = 0; i < LOGIN_MAX_ATTEMPTS; i++) await call(env, mailer, '/api/app/criar-conta/confirmar', { email: 'caio@exemplo.com', code: errado });
    expect((await call(env, mailer, '/api/app/criar-conta/confirmar', { email: 'caio@exemplo.com', code })).status).toBe(400);
    await call(env, mailer, '/api/app/criar-conta', { email: 'caio@exemplo.com', termos: true });
    const c2 = /Código: (\d{6})/.exec(caixa.at(-1)!.text)![1];
    expect(await (await call(env, mailer, '/api/app/criar-conta/confirmar', { email: 'caio@exemplo.com', code: c2 })).json()).toMatchObject({ ok: true, novaConta: false });
    expect((await env.DB.prepare('SELECT COUNT(*) AS n FROM users').first<any>()).n).toBe(1);
  });
});
