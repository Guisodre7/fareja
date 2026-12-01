/**
 * Aquisição: campanha do cadastro (utm_*, gclid/fbclid) e indicação "acompanhar junto".
 * Pessoas, campanhas e códigos de clique são SINTÉTICOS.
 */
import { describe, expect, it } from 'vitest';
import { createInvite, handleAppApi } from '../src/accounts';
import { campaignStats } from '../src/admin';
import { campaignFrom, handleApi } from '../src/api';
import type { EmailMessage, EmailSender } from '../src/email';
import { NOW, testEnv } from './helpers/env';

const caixa: EmailMessage[] = [];
const mailer: EmailSender = { send: async (m) => (caixa.push(m), { ok: true }) };
const falha: EmailSender = { send: async () => ({ ok: false, error: 'teste' }) };

const lista = (env: any, body: unknown, ip = '203.0.113.50') =>
  handleApi(new Request('https://raero.com.br/api/lista', { method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': ip }, body: JSON.stringify(body) }), env, { now: () => NOW });

const app = (env: any, path: string, body?: unknown, cookie = '', m: EmailSender = mailer) =>
  handleAppApi(
    new Request(`https://app.raero.com.br${path}`, { method: body === undefined ? 'GET' : 'POST', headers: { 'content-type': 'application/json', 'x-raero': '1', cookie }, body: body === undefined ? undefined : JSON.stringify(body) }),
    env,
    { now: NOW, fetch, mailer: m },
  );

async function pessoa(env: any, email: string) {
  await env.DB.prepare('INSERT OR IGNORE INTO waitlist (email, created_at) VALUES (?, ?)').bind(email, NOW.toISOString()).run();
  const w = await env.DB.prepare('SELECT id FROM waitlist WHERE email = ?').bind(email).first();
  await createInvite(env, w.id, 'dono@x.com', { now: NOW, fetch, mailer });
  const token = /convite#t=([A-Za-z0-9_-]+)/.exec(caixa.at(-1)!.text)![1];
  const r = await app(env, '/api/app/convite/aceitar', { token, termos: true });
  return r.headers.get('set-cookie')!.split(';')[0];
}

describe('campanha do cadastro', () => {
  it('guarda utm_* limpos e o código de clique; ignora o que não presta', async () => {
    const env = testEnv();
    await lista(env, { email: 'ana@exemplo.com', consent: true, campanha: { utm_source: 'Instagram', utm_medium: 'paid_social', utm_campaign: 'Sao-Joao <script>', utm_content: 'video-1', fbclid: 'IwAR_sintetico_123', gclid: 'x' } });
    const row = await env.DB.prepare('SELECT utm_source, utm_medium, utm_campaign, utm_content, gclid, fbclid FROM waitlist').first<any>();
    expect(row).toEqual({ utm_source: 'instagram', utm_medium: 'paid_social', utm_campaign: 'sao-joaoscript', utm_content: 'video-1', gclid: null, fbclid: 'IwAR_sintetico_123' });
    expect(campaignFrom('lixo')).toEqual({ utm_source: null, utm_medium: null, utm_campaign: null, utm_content: null, gclid: null, fbclid: null });
  });

  it('códigos de clique saem depois de 90 dias', async () => {
    const env = testEnv();
    await env.DB.prepare("INSERT INTO waitlist (email, created_at, gclid) VALUES ('velho@exemplo.com', '2026-07-01T00:00:00Z', 'Cj0KCQ_sintetico')").run();
    await lista(env, { email: 'novo@exemplo.com', consent: true });
    expect((await env.DB.prepare("SELECT gclid FROM waitlist WHERE email = 'velho@exemplo.com'").first<any>()).gclid).toBeNull();
  });

  it('admin vê cadastros, contas e ativados por campanha', async () => {
    const env = testEnv();
    await lista(env, { email: 'bia@exemplo.com', consent: true, campanha: { utm_source: 'instagram', utm_campaign: 'sao-joao' } });
    await lista(env, { email: 'caio@exemplo.com', consent: true, campanha: { utm_source: 'instagram', utm_campaign: 'sao-joao' } }, '203.0.113.51');
    await lista(env, { email: 'dani@exemplo.com', consent: true }, '203.0.113.52');
    const cookie = await pessoa(env, 'bia@exemplo.com');
    await app(env, '/api/app/viagens', { origin: 'SSA', destination: 'SAO', month: '2026-12', adults: 1 }, cookie);
    const uid = (await env.DB.prepare("SELECT id FROM users WHERE email = 'bia@exemplo.com'").first<any>()).id;
    await env.DB.prepare("INSERT INTO push_subscriptions (endpoint, p256dh, auth, created_at, user_id) VALUES ('https://push.exemplo/b', 'k', 'a', 't', ?)").bind(uid).run();
    const d: any = await campaignStats(env.DB);
    expect(d.campanhas[0]).toMatchObject({ source: 'instagram', campaign: 'sao-joao', cadastros: 2, convidados: 1, contas: 1, ativados: 1 });
    expect(d.campanhas[1]).toMatchObject({ source: '', cadastros: 1, contas: 0 });
  });
});

describe('indicação: acompanhar a viagem junto', () => {
  it('convite vinculado à viagem; quem aceita ganha conta, a mesma viagem e já entra', async () => {
    const env = testEnv();
    const cookie = await pessoa(env, 'edu@exemplo.com');
    const { id } = (await (await app(env, '/api/app/viagens', { origin: 'SSA', destination: 'REC', month: '2026-12', dayFrom: 18, dayTo: 24, adults: 2, children: 1 }, cookie)).json()) as any;
    expect((await app(env, `/api/app/viagens/${id}/convidar`, { email: 'edu@exemplo.com' }, cookie)).status).toBe(400);
    expect((await app(env, `/api/app/viagens/${id}/convidar`, { email: 'Fabi@Exemplo.com' }, cookie)).status).toBe(200);
    const msg = caixa.at(-1)!;
    expect(msg.to).toBe('fabi@exemplo.com');
    expect(msg.subject).toBe('edu@exemplo.com convidou você para acompanhar o preço de uma viagem');
    expect(msg.text).toContain('Salvador → Recife, dezembro de 2026, dias 18 a 24');
    expect((await app(env, `/api/app/viagens/${id}/convidar`, { email: 'fabi@exemplo.com' }, cookie)).status).toBe(400); // repetido
    const token = /junto#t=([A-Za-z0-9_-]+)/.exec(msg.text)![1];
    const info: any = await (await app(env, '/api/app/junto/info', { token })).json();
    expect(info).toEqual({ de: 'edu@exemplo.com', viagem: 'Salvador → Recife, dezembro de 2026, dias 18 a 24' });
    expect((await app(env, '/api/app/junto/aceitar', { token, termos: false })).status).toBe(400);
    const r = await app(env, '/api/app/junto/aceitar', { token, termos: true });
    expect(await r.json()).toMatchObject({ ok: true, viagemCopiada: true });
    const novo = r.headers.get('set-cookie')!.split(';')[0];
    const v: any = await (await app(env, '/api/app/viagens', undefined, novo)).json();
    expect(v.viagens[0]).toMatchObject({ origem: { code: 'SSA' }, destino: { code: 'REC' }, diaDe: 18, diaAte: 24, adultos: 2, criancas: 1 });
    // mesma consulta compartilhada: continua um alvo só
    expect((await env.DB.prepare('SELECT COUNT(*) AS n FROM targets').first<any>()).n).toBe(1);
    expect((await app(env, '/api/app/junto/aceitar', { token, termos: true })).status).toBe(400); // uso único
    const minhas: any = await (await app(env, '/api/app/viagens', undefined, cookie)).json();
    expect(minhas.viagens[0].convites).toMatchObject({ enviados: 1, aceitos: 1 });
    const d: any = await campaignStats(env.DB);
    expect(d.indicacao).toMatchObject({ enviados: 1, aceitos: 1, quemConvidou: 1 });
  });

  it('sem e-mail enviado não fica convite; ninguém convida pela viagem de outra pessoa', async () => {
    const env = testEnv();
    const a = await pessoa(env, 'gil@exemplo.com');
    const b = await pessoa(env, 'hel@exemplo.com');
    const { id } = (await (await app(env, '/api/app/viagens', { origin: 'SSA', destination: 'SAO', month: '2026-12', adults: 1 }, a)).json()) as any;
    expect((await app(env, `/api/app/viagens/${id}/convidar`, { email: 'x@exemplo.com' }, a, falha)).status).toBe(503);
    expect((await env.DB.prepare('SELECT COUNT(*) AS n FROM trip_invites').first<any>()).n).toBe(0);
    expect((await app(env, `/api/app/viagens/${id}/convidar`, { email: 'x@exemplo.com' }, b)).status).toBe(404);
  });

  it('excluir a conta de quem convidou apaga os convites (e os e-mails convidados)', async () => {
    const env = testEnv();
    const a = await pessoa(env, 'ivo@exemplo.com');
    const { id } = (await (await app(env, '/api/app/viagens', { origin: 'SSA', destination: 'SAO', month: '2026-12', adults: 1 }, a)).json()) as any;
    await app(env, `/api/app/viagens/${id}/convidar`, { email: 'jo@exemplo.com' }, a);
    await app(env, '/api/app/excluir-conta', { confirmacao: 'ivo@exemplo.com' }, a);
    expect((await env.DB.prepare('SELECT COUNT(*) AS n FROM trip_invites').first<any>()).n).toBe(0);
  });
});
