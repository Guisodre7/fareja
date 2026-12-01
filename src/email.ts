/**
 * E-mail transacional (ADR 0009). Interface trocável; hoje só a Brevo.
 * A chave fica no secret BREVO_API_KEY; sem ela, o envio fica desligado e quem chama mostra um aviso honesto.
 */
import type { Env } from './env';
import { redact } from './log';

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export interface EmailSender {
  send(msg: EmailMessage): Promise<{ ok: true } | { ok: false; error: string }>;
}

const BREVO_ENDPOINT = 'https://api.brevo.com/v3/smtp/email';
export const DEFAULT_FROM = 'avisos@raero.com.br';

export function emailConfigured(env: Env): boolean {
  return Boolean(env.BREVO_API_KEY);
}

export function brevoSender(env: Env, doFetch: typeof fetch): EmailSender {
  return {
    async send(msg) {
      if (!env.BREVO_API_KEY) return { ok: false, error: 'envio de e-mail não configurado (falta BREVO_API_KEY)' };
      try {
        const res = await doFetch(BREVO_ENDPOINT, {
          method: 'POST',
          headers: { 'api-key': env.BREVO_API_KEY, 'content-type': 'application/json', accept: 'application/json' },
          body: JSON.stringify({
            sender: { name: 'Raero', email: env.EMAIL_FROM || DEFAULT_FROM },
            to: [{ email: msg.to }],
            subject: msg.subject,
            textContent: msg.text,
            htmlContent: msg.html,
            tags: ['transacional'],
          }),
          signal: AbortSignal.timeout(10_000),
        });
        if (!res.ok) return { ok: false, error: `Brevo respondeu HTTP ${res.status}` };
        return { ok: true };
      } catch (e) {
        return { ok: false, error: redact(`falha ao falar com a Brevo: ${(e as Error).message}`, env) };
      }
    },
  };
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** Corpo simples e legível em qualquer cliente de e-mail, com a cor da marca só no botão. */
function layout(paragraphs: string[], button: { href: string; label: string } | null, extra: string | null): string {
  const ps = paragraphs.map((p) => `<p style="margin:0 0 16px;font-size:16px;line-height:1.5;color:#172722">${esc(p)}</p>`).join('');
  const btn = button
    ? `<p style="margin:24px 0"><a href="${esc(button.href)}" style="display:inline-block;background:#176B57;color:#ffffff;text-decoration:none;font-weight:700;padding:12px 20px;border-radius:10px">${esc(button.label)}</a></p>`
    : '';
  const ex = extra ?? '';
  return `<!doctype html><html lang="pt-BR"><body style="margin:0;background:#F7F8F6;font-family:'Nunito Sans',Arial,sans-serif"><div style="max-width:520px;margin:0 auto;padding:32px 20px"><p style="margin:0 0 24px;font-size:22px;font-weight:800;color:#176B57">Raero</p>${ps}${btn}${ex}<p style="margin:32px 0 0;font-size:13px;color:#52635C">Raero, o radar das passagens. Você recebeu este e-mail porque ele foi pedido com este endereço em raero.com.br. Se não foi você, é só ignorar.</p></div></body></html>`;
}

export function loginEmail(link: string, code: string): Omit<EmailMessage, 'to'> {
  return {
    subject: `Seu código de entrada no Raero: ${code}`,
    text: `Para entrar no Raero, toque no link abaixo ou digite o código ${code} no app.\n\n${link}\n\nO link e o código valem por 15 minutos e só uma vez. Se você não pediu, ignore este e-mail.`,
    html: layout(
      ['Para entrar no Raero, toque no botão abaixo ou digite este código no app:'],
      { href: link, label: 'Entrar no Raero' },
      `<p style="margin:0 0 16px;font-size:30px;font-weight:800;letter-spacing:.12em;color:#172722">${esc(code)}</p><p style="margin:0;font-size:14px;color:#52635C">O link e o código valem por 15 minutos e só uma vez.</p>`,
    ),
  };
}

export function inviteEmail(link: string): Omit<EmailMessage, 'to'> {
  return {
    subject: 'Sua vaga no Raero abriu',
    text: `Você entrou na lista de espera do Raero e a sua vaga abriu.\n\nPara criar a sua conta, abra o link abaixo (vale por 7 dias):\n${link}\n\nO Raero acompanha o preço das passagens que você escolher e avisa no celular quando aparece uma oportunidade. A compra é sempre no site oficial.`,
    html: layout(
      ['Você entrou na lista de espera do Raero e a sua vaga abriu.', 'O Raero acompanha o preço das passagens que você escolher e avisa no celular quando aparece uma oportunidade. A compra é sempre no site oficial.'],
      { href: link, label: 'Criar minha conta' },
      '<p style="margin:0;font-size:14px;color:#52635C">O convite vale por 7 dias.</p>',
    ),
  };
}

/** Convite de quem já usa o Raero para outra pessoa acompanhar a mesma viagem. */
export function tripInviteEmail(inviterEmail: string, tripSummary: string, link: string): Omit<EmailMessage, 'to'> {
  return {
    subject: `${inviterEmail} convidou você para acompanhar o preço de uma viagem`,
    text: `${inviterEmail} está acompanhando no Raero o preço da viagem ${tripSummary} e convidou você para acompanhar junto.\n\nO Raero avisa no celular quando o preço cai. É grátis, e a compra é sempre no site oficial.\n\nPara aceitar, abra o link (vale por 7 dias):\n${link}\n\nSe você não conhece quem convidou, é só ignorar: não guardamos o seu e-mail depois de 30 dias.`,
    html: layout(
      [`${inviterEmail} está acompanhando no Raero o preço da viagem ${tripSummary} e convidou você para acompanhar junto.`, 'O Raero avisa no celular quando o preço cai. É grátis, e a compra é sempre no site oficial.'],
      { href: link, label: 'Acompanhar junto' },
      '<p style="margin:0;font-size:14px;color:#52635C">O convite vale por 7 dias. Se você não conhece quem convidou, é só ignorar: não guardamos o seu e-mail depois de 30 dias.</p>',
    ),
  };
}
