/** Tema claro por padrão e "quanto mudou desde o aviso". Dados SINTÉTICOS. */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { createInvite, handleAppApi } from '../src/accounts';
import type { EmailMessage, EmailSender } from '../src/email';
import { NOW, testEnv } from './helpers/env';

describe('tema claro por padrão', () => {
  it('nenhuma folha de estilo segue o modo escuro do sistema; o escuro só com escolha', () => {
    for (const f of ['public/app/app.css', 'public/site.css', 'public/styles.css', 'public/admin/admin.css']) {
      const css = readFileSync(f, 'utf8');
      expect(css).not.toMatch(/prefers-color-scheme:\s*dark/);
      expect(css).toContain(':root[data-tema="escuro"]');
    }
    for (const f of ['public/index.html', 'public/app/index.html', 'public/admin/index.html', 'public/painel/index.html', 'public/privacidade.html', 'public/sem-acesso.html']) {
      const html = readFileSync(f, 'utf8');
      expect(html).toContain('<script src="/tema.js"></script>');
      expect(html).not.toMatch(/media="\(prefers-color-scheme: dark\)"/);
    }
    expect(readFileSync('public/tema.js', 'utf8')).toContain("localStorage.getItem('raero-tema') === 'escuro'");
  });
});

const caixa: EmailMessage[] = [];
const mailer: EmailSender = { send: async (m) => (caixa.push(m), { ok: true }) };
const call = (env: any, path: string, body?: unknown, cookie = '') =>
  handleAppApi(
    new Request(`https://app.raero.com.br${path}`, { method: body === undefined ? 'GET' : 'POST', headers: { 'content-type': 'application/json', 'x-raero': '1', cookie }, body: body === undefined ? undefined : JSON.stringify(body) }),
    env,
    { now: NOW, fetch, mailer },
  );

describe('desde o aviso', () => {
  it('compara o preço de agora com o do último aviso, na mesma data', async () => {
    const env = testEnv();
    await env.DB.prepare('INSERT INTO waitlist (email, created_at) VALUES (?, ?)').bind('aviso@exemplo.com', NOW.toISOString()).run();
    const w = await env.DB.prepare('SELECT id FROM waitlist WHERE email = ?').bind('aviso@exemplo.com').first<any>();
    await createInvite(env, w.id, 'dono@x.com', { now: NOW, fetch, mailer });
    const token = /convite#t=([A-Za-z0-9_-]+)/.exec(caixa.at(-1)!.text)![1];
    const cookie = (await call(env, '/api/app/convite/aceitar', { token, termos: true })).headers.get('set-cookie')!.split(';')[0];
    const { id } = (await (await call(env, '/api/app/viagens', { origin: 'SSA', destination: 'SAO', month: '2026-12', adults: 1, children: 0, infants: 0 }, cookie)).json()) as any;
    const t = await env.DB.prepare('SELECT target_key, user_id FROM trips WHERE id = ?').bind(id).first<any>();
    await env.DB.prepare("INSERT INTO target_prices (target_key, depart_date, price_per_pax, observed_at) VALUES (?, '2026-12-10', 355, 't')").bind(t.target_key).run();
    await env.DB.prepare("INSERT INTO trip_alerts (trip_id, user_id, created_at, title, body, depart_date, price_per_pax) VALUES (?, ?, '2026-12-03T14:02:00Z', 'x', 'y', '2026-12-10', 342)").bind(id, t.user_id).run();
    const v: any = await (await call(env, '/api/app/viagens', undefined, cookie)).json();
    expect(v.viagens[0].ultimoAviso).toEqual({ em: '2026-12-03T14:02:00Z', data: '2026-12-10', porPessoa: 342, agoraPorPessoa: 355 });
  });
});
