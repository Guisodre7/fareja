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
  /** Cabeçalhos extras (ex.: List-Unsubscribe no aviso de preço por e-mail). */
  headers?: Record<string, string>;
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
        const res = await doFetch(env.DEV_UPSTREAM_URL ? `${env.DEV_UPSTREAM_URL}/brevo` : BREVO_ENDPOINT, {
          method: 'POST',
          headers: { 'api-key': env.BREVO_API_KEY, 'content-type': 'application/json', accept: 'application/json' },
          body: JSON.stringify({
            sender: { name: 'Raero', email: env.EMAIL_FROM || DEFAULT_FROM },
            // resposta chega a uma pessoa (sinal de e-mail pessoal, não de campanha)
            replyTo: { name: 'Raero', email: CONTATO },
            to: [{ email: msg.to }],
            subject: msg.subject,
            textContent: msg.text,
            htmlContent: msg.html,
            tags: ['transacional'],
            ...(msg.headers ? { headers: msg.headers } : {}),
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

export const LOGO_URL = 'https://raero.com.br/brand/raero-logo-email.png';
export const CONTATO = 'contato@raero.com.br';

interface Modelo {
  /** Texto curto que aparece na caixa de entrada ao lado do assunto. */
  previa: string;
  titulo: string;
  paragrafos: string[];
  botao?: { href: string; label: string };
  /** Código grande, em destaque (ex.: código de entrada). */
  codigo?: string;
  observacao?: string;
  /** Por que a pessoa recebeu este e-mail (rodapé). */
  motivo: string;
}

/**
 * Base de todos os e-mails, pensada para cair na caixa Principal do Gmail, não em Promoções (ADR 0009):
 * nenhuma imagem (o nome "Raero" vai em texto), um único link clicável (o botão), o endereço alternativo e o
 * rodapé em texto puro, Reply-To de verdade (contato@), versão em texto com o mesmo conteúdo. Tabela simples
 * (funciona no Outlook) e cores que aguentam o modo escuro.
 */
export function renderEmail(m: Modelo): { html: string; text: string } {
  const p = (t: string) => `<p style="margin:0 0 16px;font-size:16px;line-height:1.55;color:#172722">${esc(t)}</p>`;
  const botao = m.botao
    ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 24px"><tr><td bgcolor="#176B57" style="border-radius:10px">
         <a href="${esc(m.botao.href)}" style="display:inline-block;padding:14px 24px;font-size:16px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:10px;font-family:'Nunito Sans',Arial,Helvetica,sans-serif">${esc(m.botao.label)}</a>
       </td></tr></table>`
    : '';
  const codigo = m.codigo
    ? `<p style="margin:8px 0 20px;font-size:34px;line-height:1.2;font-weight:800;letter-spacing:.18em;color:#172722;font-family:'Nunito Sans',Arial,Helvetica,sans-serif">${esc(m.codigo)}</p>`
    : '';
  const obs = m.observacao ? `<p style="margin:0 0 8px;font-size:14px;line-height:1.5;color:#52635C">${esc(m.observacao)}</p>` : '';
  // endereço em texto, sem <a>: um só link clicável no e-mail (o botão)
  const linkTexto = m.botao ? `<p style="margin:0 0 8px;font-size:13px;line-height:1.5;color:#52635C">Se o botão não funcionar, copie este endereço no navegador:<br><span style="word-break:break-all">${esc(m.botao.href)}</span></p>` : '';
  const html = `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>${esc(m.titulo)}</title></head>
<body style="margin:0;padding:0;background:#F7F8F6;font-family:'Nunito Sans',Arial,Helvetica,sans-serif">
<span style="display:none;max-height:0;overflow:hidden;opacity:0;color:#F7F8F6">${esc(m.previa)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#F7F8F6"><tr><td align="center" style="padding:24px 12px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px">
    <tr><td style="padding:8px 8px 16px;font-size:24px;line-height:1;font-weight:800;color:#176B57;font-family:'Nunito Sans',Arial,Helvetica,sans-serif">Raero</td></tr>
    <tr><td bgcolor="#FFFFFF" style="background:#FFFFFF;border:1px solid #DCE4DF;border-radius:14px;padding:28px 24px">
      <h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;font-weight:800;color:#172722">${esc(m.titulo)}</h1>
      ${m.paragrafos.map(p).join('')}
      ${codigo}${botao}${obs}${linkTexto}
    </td></tr>
    <tr><td style="padding:20px 8px 0;font-size:13px;line-height:1.5;color:#52635C">
      <p style="margin:0 0 8px">${esc(m.motivo)}</p>
      <p style="margin:0">Raero, o radar das passagens. Dúvidas: é só responder este e-mail (${CONTATO}). Política de privacidade: raero.com.br/privacidade.</p>
    </td></tr>
  </table>
</td></tr></table>
</body></html>`;
  const text = [
    'Raero',
    '',
    m.titulo,
    '',
    ...m.paragrafos.flatMap((t) => [t, '']),
    ...(m.codigo ? [`Código: ${m.codigo}`, ''] : []),
    ...(m.botao ? [`${m.botao.label}: ${m.botao.href}`, ''] : []),
    ...(m.observacao ? [m.observacao, ''] : []),
    '--',
    m.motivo,
    `Raero, o radar das passagens. Dúvidas: é só responder este e-mail (${CONTATO}). Política de privacidade: raero.com.br/privacidade`,
  ].join('\n');
  return { html, text };
}

export function loginEmail(link: string, code: string): Omit<EmailMessage, 'to'> {
  const r = renderEmail({
    previa: `Seu código é ${code}. Vale por 15 minutos.`,
    titulo: 'Seu código para entrar no Raero',
    paragrafos: ['Toque no botão para entrar, ou digite este código no app:'],
    codigo: code,
    botao: { href: link, label: 'Entrar no Raero' },
    observacao: 'O link e o código valem por 15 minutos e só uma vez. Se você não pediu para entrar, é só ignorar: ninguém entra sem este código.',
    motivo: 'Você recebeu este e-mail porque alguém pediu para entrar no Raero com este endereço.',
  });
  return { subject: `Seu código de entrada no Raero: ${code}`, ...r };
}

export function inviteEmail(link: string): Omit<EmailMessage, 'to'> {
  // tom de mensagem pessoal e transacional (o anterior caiu em Promoções no Gmail): o que a pessoa fez e o próximo passo
  const r = renderEmail({
    previa: 'Você pediu para entrar no Raero. O seu acesso está pronto.',
    titulo: 'Seu acesso ao Raero está pronto',
    paragrafos: [
      'Você deixou o seu e-mail na lista do Raero. O seu acesso foi liberado.',
      'Para começar, crie a sua conta pelo botão abaixo e diga qual viagem quer acompanhar.',
    ],
    botao: { href: link, label: 'Criar minha conta' },
    observacao: 'O link vale por 7 dias.',
    motivo: 'Você recebeu este e-mail porque deixou o seu endereço na lista de espera em raero.com.br.',
  });
  return { subject: 'Seu acesso ao Raero está pronto', ...r };
}

/** Pedido de quem já usa o Raero para outra pessoa acompanhar a mesma viagem. */
export function tripInviteEmail(inviterEmail: string, tripSummary: string, link: string): Omit<EmailMessage, 'to'> {
  const r = renderEmail({
    previa: `${inviterEmail} quer que você veja o preço da viagem ${tripSummary}.`,
    titulo: `${inviterEmail} quer acompanhar esta viagem com você`,
    paragrafos: [
      `${inviterEmail} está de olho no preço da viagem ${tripSummary} pelo Raero e pediu para incluir você.`,
      'Se aceitar, você vê o mesmo preço e recebe os mesmos avisos quando ele cair.',
    ],
    botao: { href: link, label: 'Ver a viagem' },
    observacao: 'O link vale por 7 dias. Se você não conhece quem enviou, é só ignorar: apagamos o seu e-mail em até 30 dias.',
    motivo: `Você recebeu este e-mail porque ${inviterEmail} pediu ao Raero para incluir você nesta viagem. Foi um envio único.`,
  });
  return { subject: `${inviterEmail}: viagem ${tripSummary}`, ...r };
}

/** Boas-vindas, depois que a conta é criada. */
export function welcomeEmail(appLink: string): Omit<EmailMessage, 'to'> {
  const r = renderEmail({
    previa: 'Três passos para o Raero começar a vigiar o preço por você.',
    titulo: 'Boas-vindas ao Raero',
    paragrafos: [
      'Sua conta está pronta. Para o Raero começar a trabalhar:',
      '1. Cadastre a viagem: de onde, para onde, o mês e quem vai.',
      '2. Ligue os avisos no celular. No iPhone, primeiro adicione o Raero à Tela de Início pelo Safari.',
      '3. Quando o preço cair, você recebe o aviso e confere no site de compra.',
      'Os preços que o Raero mostra são indicativos e podem mudar: confira sempre antes de pagar.',
    ],
    botao: { href: appLink, label: 'Cadastrar minha viagem' },
    motivo: 'Você recebeu este e-mail porque criou uma conta no Raero.',
  });
  return { subject: 'Boas-vindas ao Raero', ...r };
}

/** Confirmação de e-mail na criação de conta sem convite (backlog item 4). */
export function verifyEmail(link: string, code: string): Omit<EmailMessage, 'to'> {
  const r = renderEmail({
    previa: `Confirme o seu e-mail com o código ${code}.`,
    titulo: 'Confirme o seu e-mail',
    paragrafos: ['Para criar a sua conta no Raero, confirme que este e-mail é seu. Toque no botão ou digite o código no app:'],
    codigo: code,
    botao: { href: link, label: 'Confirmar meu e-mail' },
    observacao: 'O link e o código valem por 15 minutos e só uma vez. Se você não pediu, é só ignorar: a conta não é criada.',
    motivo: 'Você recebeu este e-mail porque alguém começou a criar uma conta no Raero com este endereço.',
  });
  return { subject: `Confirme o seu e-mail no Raero: ${code}`, ...r };
}
