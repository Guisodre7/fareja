/** Pedido 13: aviso de preço por e-mail, desligado até o sim do CEO. Pessoas e preços SINTÉTICOS. */
import { describe, expect, it } from 'vitest';
import { createInvite, handleAppApi } from '../src/accounts';
import { pararUrl, talvezAvisarPorEmail } from '../src/avisoEmail';
import type { EmailMessage, EmailSender } from '../src/email';
import { NOW, testEnv } from './helpers/env';

const caixa: EmailMessage[] = [];
const mailer: EmailSender = { send: async (m) => (caixa.push(m), { ok: true }) };
const call = (env: any, path: string, body?: unknown, cookie = '', headers: Record<string, string> = { 'x-raero': '1' }) =>
  handleAppApi(
    new Request(`https://app.raero.com.br${path}`, { method: body === undefined ? 'GET' : 'POST', headers: { 'content-type': 'application/json', cookie, ...headers }, body: body === undefined ? undefined : JSON.stringify(body) }),
    env,
    { now: NOW, fetch, mailer },
  );
async function pessoa(env: any, email: string): Promise<{ cookie: string; id: number }> {
  await env.DB.prepare('INSERT INTO waitlist (email, created_at) VALUES (?, ?)').bind(email, NOW.toISOString()).run();
  const w = await env.DB.prepare('SELECT id FROM waitlist WHERE email = ?').bind(email).first();
  await createInvite(env, w.id, 'dono@x.com', { now: NOW, fetch, mailer });
  const token = /convite#t=([A-Za-z0-9_-]+)/.exec(caixa.at(-1)!.text)![1];
  const cookie = (await call(env, '/api/app/convite/aceitar', { token, termos: true })).headers.get('set-cookie')!.split(';')[0];
  return { cookie, id: (await env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(email).first()).id };
}
const aviso = { title: 'Salvador → São Paulo, 10/dez: R$ 342', body: 'R$ 1.026 para 3 pessoas (estimativa).' };

describe('aviso por e-mail', () => {
  it('desligado por padrão: nem a opção nem o envio existem', async () => {
    const env = testEnv();
    const a = await pessoa(env, 'off@exemplo.com');
    expect(((await (await call(env, '/api/app/eu', undefined, a.cookie)).json()) as any).avisoEmailDisponivel).toBe(false);
    expect((await call(env, '/api/app/aviso-email', { ativo: true }, a.cookie)).status).toBe(404);
    expect(await talvezAvisarPorEmail(env, { id: 1, user_id: a.id }, aviso, NOW, fetch, mailer)).toBe(false);
  });

  it('ligado: só com a escolha da pessoa, no máximo 1 por viagem a cada 12 h, com "parar" de um clique', async () => {
    const env = testEnv({ AVISO_EMAIL: '1' });
    const a = await pessoa(env, 'on@exemplo.com');
    await env.DB.prepare("INSERT INTO trips (user_id, target_key, origin, destination, month, adults, children, infants, direct_only, status, created_at, updated_at) VALUES (?, 'k', 'SSA', 'SAO', '2026-12', 1, 0, 0, 0, 'ativa', 't', 't')").bind(a.id).run().catch(() => {});
    const trip = await env.DB.prepare('SELECT id, user_id, last_emailed_at FROM trips WHERE user_id = ?').bind(a.id).first<any>();
    const t = trip ?? { id: 1, user_id: a.id, last_emailed_at: null };
    expect(await talvezAvisarPorEmail(env, t, aviso, NOW, fetch, mailer)).toBe(false); // não escolheu
    expect((await call(env, '/api/app/aviso-email', { ativo: true }, a.cookie)).status).toBe(200);
    const antes = caixa.length;
    expect(await talvezAvisarPorEmail(env, t, aviso, NOW, fetch, mailer)).toBe(true);
    const m = caixa.at(-1)!;
    expect(caixa.length).toBe(antes + 1);
    expect(m.to).toBe('on@exemplo.com');
    expect(m.headers?.['List-Unsubscribe-Post']).toBe('List-Unsubscribe=One-Click');
    expect(m.text).toContain('/api/app/parar-avisos?u=');
    // 12 h de intervalo por viagem
    expect(await talvezAvisarPorEmail(env, { ...t, last_emailed_at: NOW.toISOString() }, aviso, new Date(NOW.getTime() + 11 * 3_600_000), fetch, mailer)).toBe(false);
    // consentimento e auditoria
    expect(await env.DB.prepare("SELECT version FROM consents WHERE user_id = ? AND purpose = 'aviso_email' AND revoked_at IS NULL").bind(a.id).first()).toMatchObject({ version: 'aviso-email-v1' });
    // parar: GET só mostra o botão; POST (sem cabeçalho do app, como o cliente de e-mail) desliga; link adulterado não vale
    const url = new URL((await pararUrl(env, a.id))!);
    const caminho = `${url.pathname}${url.search}`;
    expect((await (await call(env, caminho)).text())).toContain('Parar os avisos por e-mail');
    expect(await env.DB.prepare("SELECT 1 FROM consents WHERE user_id = ? AND purpose = 'aviso_email' AND revoked_at IS NULL").bind(a.id).first()).toBeTruthy();
    expect((await (await call(env, caminho.replace(/t=[^&]+/, 't=' + 'x'.repeat(32)), 'List-Unsubscribe=One-Click', '', {})).text())).toContain('Link inválido');
    expect((await (await call(env, caminho, 'List-Unsubscribe=One-Click', '', {})).text())).toContain('Você não recebe mais avisos');
    expect(await env.DB.prepare("SELECT 1 FROM consents WHERE user_id = ? AND purpose = 'aviso_email' AND revoked_at IS NULL").bind(a.id).first()).toBeNull();
    expect(await env.DB.prepare("SELECT 1 FROM audit_log WHERE action = 'aviso_email.desligado'").first()).toBeTruthy();
  });
});

describe('aviso da mudança na política', () => {
  it('manda uma vez a quem tem conta, registra e nunca repete; desligado não manda', async () => {
    const { avisarMudancaPolitica } = await import('../src/avisoEmail');
    const off = testEnv();
    expect(await avisarMudancaPolitica(off, NOW, fetch, mailer)).toBe(0);
    const env = testEnv({ AVISO_EMAIL: '1' });
    await pessoa(env, 'p1@exemplo.com');
    await pessoa(env, 'p2@exemplo.com');
    const antes = caixa.length;
    expect(await avisarMudancaPolitica(env, NOW, fetch, mailer)).toBe(2);
    expect(caixa.slice(antes).map((m) => m.to).sort()).toEqual(['p1@exemplo.com', 'p2@exemplo.com']);
    expect(caixa.at(-1)!.subject).toBe('Mudamos a política de privacidade do Raero');
    expect(await avisarMudancaPolitica(env, NOW, fetch, mailer)).toBe(0); // ninguém mais: conclui
    expect(await avisarMudancaPolitica(env, NOW, fetch, mailer)).toBe(0); // concluído: não repete
    expect(caixa.length).toBe(antes + 2);
    expect(await env.DB.prepare("SELECT detail FROM audit_log WHERE action = 'politica.aviso_enviado'").first()).toMatchObject({ detail: '2 de 2 contas nesta rodada' });
    expect(await env.DB.prepare("SELECT 1 FROM audit_log WHERE action = 'politica.aviso_concluido'").first()).toBeTruthy();
    // falha de rede num envio não para os outros
    const env2 = testEnv({ AVISO_EMAIL: '1' });
    await pessoa(env2, 'q1@exemplo.com');
    await pessoa(env2, 'q2@exemplo.com');
    let n = 0;
    const instavel: EmailSender = { send: async () => { if (n++ === 0) throw new Error('rede'); return { ok: true }; } };
    expect(await avisarMudancaPolitica(env2, NOW, fetch, instavel)).toBe(1);
  });
});
