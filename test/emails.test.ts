/** E-mails transacionais (backlog item 3): marca, texto puro, rodapé com contato e motivo, sem HTML injetado. */
import { describe, expect, it } from 'vitest';
import { inviteEmail, loginEmail, renderEmail, tripInviteEmail, verifyEmail, welcomeEmail, LOGO_URL, CONTATO } from '../src/email';
import { handleApi } from '../src/api';
import { NOW, PASSWORD, testEnv } from './helpers/env';

const todos = () => [
  loginEmail('https://app.raero.com.br/entrar#t=X', '123456'),
  verifyEmail('https://app.raero.com.br/entrar#t=X', '654321'),
  inviteEmail('https://app.raero.com.br/convite#t=X'),
  welcomeEmail('https://app.raero.com.br/nova-viagem'),
  tripInviteEmail('ana@exemplo.com', 'Salvador → São Paulo, dezembro de 2026', 'https://app.raero.com.br/junto#t=X'),
];

describe('e-mails transacionais', () => {
  it('todos: sem imagem, um só link clicável (o botão), texto puro, contato e motivo (para cair em Principal)', () => {
    for (const m of todos()) {
      expect(m.html).not.toMatch(/<img/i);
      expect(m.html).not.toContain(LOGO_URL);
      expect((m.html.match(/<a\s/gi) ?? []).length).toBe(1);
      expect(m.html).toContain('bgcolor="#176B57"');
      expect(m.html).toContain(CONTATO);
      expect(m.html).toMatch(/Você recebeu este e-mail porque/);
      expect(m.text).toMatch(/Você recebeu este e-mail porque/);
      expect(m.text).toContain(CONTATO);
      expect(m.text).not.toMatch(/<[a-z]/i);
      expect(m.subject.length).toBeLessThan(90);
    }
  });

  it('o código e o link estão no texto puro', () => {
    const l = loginEmail('https://app.raero.com.br/entrar#t=ABC', '123456');
    expect(l.text).toContain('Código: 123456');
    expect(l.text).toContain('https://app.raero.com.br/entrar#t=ABC');
    expect(l.subject).toContain('123456');
  });

  it('texto vindo de pessoas é escapado no HTML', () => {
    const r = renderEmail({ previa: 'p', titulo: '<b>x</b>', paragrafos: ['<script>alert(1)</script>'], motivo: 'm' });
    expect(r.html).not.toContain('<script>');
    expect(r.html).toContain('&lt;script&gt;');
    const t = tripInviteEmail('a"><img src=x>@exemplo.com', 'Rota', 'https://app.raero.com.br/junto#t=X');
    expect(t.html).not.toContain('<img src=x>');
  });

  it('admin manda os 5 modelos para o dono, no máximo um envio a cada 10 minutos', async () => {
    const enviados: any[] = [];
    const env = testEnv({ BREVO_API_KEY: 'chave-de-teste', ADMIN_OWNER_EMAIL: 'dono@exemplo.com' });
    const login = await handleApi(new Request('https://radar.test/api/login', { method: 'POST', body: JSON.stringify({ password: PASSWORD }) }), env, { now: () => NOW });
    const cookie = login.headers.get('set-cookie')!.split(';')[0];
    const f = (async (_u: string, init: any) => (enviados.push(JSON.parse(init.body)), new Response('{}', { status: 201 }))) as any;
    const post = () => handleApi(new Request('https://radar.test/api/admin/emails/teste', { method: 'POST', headers: { cookie, 'x-radar': '1' } }), env, { now: () => NOW, fetch: f });
    const r: any = await (await post()).json();
    expect(r).toMatchObject({ ok: true, enviados: 5, total: 5, para: 'dono@exemplo.com' });
    expect(enviados.every((e) => e.subject.startsWith('[TESTE] ') && e.to[0].email === 'dono@exemplo.com')).toBe(true);
    expect((await post()).status).toBe(429);
  });
});

describe('envio pela Brevo', () => {
  it('manda Reply-To para contato@ e texto puro junto', async () => {
    const { brevoSender } = await import('../src/email');
    let corpo: any = null;
    const fake = (async (_u: string, init: RequestInit) => ((corpo = JSON.parse(String(init.body))), new Response('{}', { status: 201 }))) as unknown as typeof fetch;
    const r = await brevoSender({ BREVO_API_KEY: 'chave-de-teste' } as any, fake).send({ to: 'x@exemplo.com', ...welcomeEmail('https://app.raero.com.br/nova-viagem') });
    expect(r.ok).toBe(true);
    expect(corpo.replyTo).toEqual({ name: 'Raero', email: CONTATO });
    expect(corpo.textContent).toContain('Boas-vindas');
  });
});
