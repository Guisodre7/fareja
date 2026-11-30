import { handleApi } from './api';
import type { Env } from './env';
import { runCycle } from './scheduler';

const SECURITY_HEADERS: Record<string, string> = {
  'content-security-policy':
    "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'x-frame-options': 'DENY',
};

function withHeaders(res: Response): Response {
  const out = new Response(res.body, res);
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) out.headers.set(k, v);
  return out;
}

/** Site público em raero.com.br; painel do dono só em admin.raero.com.br (o workers.dev continua servindo tudo, como reserva). */
export const PUBLIC_HOSTS = ['raero.com.br', 'www.raero.com.br'];
export const ADMIN_HOST = 'admin.raero.com.br';

function hostRedirect(url: URL): Response | null {
  if (url.hostname === 'www.raero.com.br') return Response.redirect(`https://raero.com.br${url.pathname}${url.search}`, 301);
  if (PUBLIC_HOSTS.includes(url.hostname) && url.pathname.startsWith('/painel')) return Response.redirect(`https://${ADMIN_HOST}/painel/`, 302);
  // no admin, só páginas (caminho sem extensão, como / ou /privacidade) vão para o painel; arquivos (logo, fonte, ícone) passam
  if (url.hostname === ADMIN_HOST && !url.pathname.startsWith('/painel') && !url.pathname.startsWith('/api/') && !/\.[a-z0-9]+$/i.test(url.pathname)) {
    return Response.redirect(`https://${ADMIN_HOST}/painel/`, 302);
  }
  return null;
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    const moved = hostRedirect(url);
    if (moved) return withHeaders(moved);
    if (url.pathname.startsWith('/api/')) return withHeaders(await handleApi(req, env));
    if (env.ASSETS) return withHeaders(await env.ASSETS.fetch(req));
    return new Response('Not found', { status: 404 });
  },

  async scheduled(_controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(runCycle(env, 'cron'));
  },
} satisfies ExportedHandler<Env>;
