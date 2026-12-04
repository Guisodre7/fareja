import { verifyAccessJwt } from './access';
import { handleAppApi } from './accounts';
import { handleApi } from './api';
import { loginRateLimited } from './auth';
import { handleAgentApi } from './mesa';
import type { Env } from './env';
import { logEvent } from './log';

const SECURITY_HEADERS: Record<string, string> = {
  'content-security-policy':
    "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'x-frame-options': 'DENY',
};

export function withHeaders(res: Response): Response {
  const out = new Response(res.body, res);
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) out.headers.set(k, v);
  // Páginas: "no-transform" pede à Cloudflare que não injete scripts próprios (o beacon do Web Analytics),
  // que a CSP bloquearia e virariam erro no console. A política de privacidade não prevê esse rastreamento.
  if ((out.headers.get('content-type') ?? '').startsWith('text/html')) {
    const cc = out.headers.get('cache-control');
    if (!cc) out.headers.set('cache-control', 'no-transform');
    else if (!/no-transform/i.test(cc)) out.headers.set('cache-control', `${cc}, no-transform`);
  }
  return out;
}

/**
 * Endereços (ver docs/arquitetura/0001 e 0003):
 * - raero.com.br: site público (e /api/lista, /api/health).
 * - admin.raero.com.br: painel do dono, atrás do Cloudflare Access.
 * - app.raero.com.br: app do público. Na etapa 1, só /viagens/ (o painel pessoal do dono), atrás do Access.
 * - *.workers.dev: reserva; serve só o site público. Painel e API privada não respondem aqui.
 * - qualquer outro (localhost no `wrangler dev`, testes): tudo, como antes.
 */
export const PUBLIC_HOSTS = ['raero.com.br', 'www.raero.com.br'];
export const ADMIN_HOST = 'admin.raero.com.br';
export const APP_HOST = 'app.raero.com.br';
/** API dos agentes da companhia (Sala de Gestão): só /api/mesa/agente/*, com token próprio, sem Access. */
export const AGENTS_HOST = 'agentes.raero.com.br';
const PUBLIC_API = ['/api/health', '/api/lista'];
/** Páginas do app do público (uma página só, que decide o que mostrar pelo endereço). */
const APP_PAGES = ['/', '/entrar', '/criar', '/convite', '/junto', '/conta', '/nova-viagem'];

export type HostRole = 'site' | 'admin' | 'app' | 'agentes' | 'reserva' | 'local';

export function hostRole(hostname: string): HostRole {
  if (PUBLIC_HOSTS.includes(hostname)) return 'site';
  if (hostname === ADMIN_HOST) return 'admin';
  if (hostname === APP_HOST) return 'app';
  if (hostname === AGENTS_HOST) return 'agentes';
  if (hostname.endsWith('.workers.dev')) return 'reserva';
  return 'local';
}

const isFile = (path: string) => /\.[a-z0-9]+$/i.test(path);
const redirect = (to: string, status = 302) => Response.redirect(to, status);
const jsonError = (status: number, error: string) =>
  new Response(JSON.stringify({ error }), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });

export interface RequestDeps {
  fetch?: typeof fetch;
  now?: () => Date;
  /** ctx.waitUntil do Worker: trabalho que segue depois da resposta (ex.: e-mail de login). */
  waitUntil?: (p: Promise<unknown>) => void;
}

/** Página "acesso restrito" com a marca (arquivo estático), com o status pedido. */
async function denied(req: Request, env: Env, path: string): Promise<Response> {
  if (path.startsWith('/api/')) return jsonError(403, 'Acesso restrito: o login de segurança (Cloudflare Access) não foi confirmado.');
  if (env.ASSETS) {
    const page = await env.ASSETS.fetch(new Request(new URL('/sem-acesso.html', req.url)));
    return new Response(page.body, { status: 403, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
  }
  return new Response('Acesso restrito.', { status: 403 });
}

let warnedNoAccess = false;

export async function handleRequest(req: Request, env: Env, deps: RequestDeps = {}): Promise<Response> {
  const url = new URL(req.url);
  const path = url.pathname;
  let baseRole = hostRole(url.hostname);
  // testes de ponta a ponta: o `wrangler dev` reescreve o Host; só ali (endereço local + chave ligada) o cabeçalho escolhe
  if (baseRole === 'local' && env.DEV_HOST_HEADER === '1') {
    const dev = req.headers.get('x-raero-dev-host');
    if (dev) baseRole = hostRole(dev);
  }
  // no staging (só workers.dev, sem dados reais) tudo responde, como no `wrangler dev`
  const role: HostRole = baseRole === 'reserva' && env.STAGING === '1' ? 'local' : baseRole;
  const now = deps.now?.() ?? new Date();
  const doFetch = deps.fetch ?? fetch;

  if (url.hostname === 'www.raero.com.br') return redirect(`https://raero.com.br${path}${url.search}`, 301);

  // ---------- API dos agentes: endereço próprio, só esta API, token conferido aqui ----------
  if (role === 'agentes' || (role === 'local' && path.startsWith('/api/mesa/agente/'))) {
    if (!path.startsWith('/api/mesa/agente/')) return jsonError(404, 'Rota não encontrada.');
    const ip = req.headers.get('cf-connecting-ip') ?? 'local';
    if (await loginRateLimited(env, `agente:${ip}`, now, false)) return jsonError(429, 'Muitas tentativas com token inválido. Aguarde 15 minutos.');
    const res = await handleAgentApi(req, env, now, doFetch);
    if (res.status === 401) await loginRateLimited(env, `agente:${ip}`, now, true);
    return res;
  }
  if (path.startsWith('/api/mesa/agente/')) return jsonError(404, 'Rota não encontrada.');

  // ---------- site público e endereço reserva ----------
  if (role === 'site' || role === 'reserva') {
    if (path.startsWith('/painel')) return redirect(`https://${ADMIN_HOST}/painel/`);
    if (path.startsWith('/api/')) {
      if (PUBLIC_API.includes(path.replace(/\/+$/, ''))) return handleApi(req, env, { now: deps.now, fetch: deps.fetch });
      // links antigos de "Abrir oferta" (notificações recebidas pelo endereço reserva) continuam funcionando
      if (path.startsWith('/api/go/')) return redirect(`https://${ADMIN_HOST}${path}${url.search}`);
      return jsonError(404, 'Este endereço serve só o site público.');
    }
    return env.ASSETS ? env.ASSETS.fetch(req) : new Response('Not found', { status: 404 });
  }

  // ---------- áreas privadas: login de segurança do Cloudflare Access ----------
  let actor: string | undefined;
  // no app, só o painel pessoal provisório (/viagens) fica atrás do Access; entrar, convite e conta têm login próprio
  const privateArea = role === 'admin' || (role === 'app' && (path === '/viagens' || path.startsWith('/viagens/')));
  if (privateArea) {
    const aud = role === 'admin' ? env.ACCESS_AUD_ADMIN : env.ACCESS_AUD_APP;
    if (aud && env.ACCESS_TEAM_DOMAIN) {
      // só arquivos visuais (logo, fonte, CSS, ícones) passam sem o token: a página de acesso restrito precisa deles
      if (!isFile(path) || /\.(html?|js|mjs|json|webmanifest)$/i.test(path)) {
        let who = null;
        try {
          who = await verifyAccessJwt(req.headers.get('cf-access-jwt-assertion'), { team: env.ACCESS_TEAM_DOMAIN, aud, now, fetch: doFetch });
        } catch (e) {
          logEvent(env, 'access_error', { role, msg: (e as Error).message });
        }
        if (!who) return denied(req, env, path);
        actor = who.email;
      }
    } else if (role === 'app') {
      // endereço novo: sem a configuração do Access, fica fechado (nunca abre só com a senha)
      return denied(req, env, path);
    } else if (!warnedNoAccess) {
      warnedNoAccess = true;
      logEvent(env, 'access_not_enforced', { role, note: 'defina ACCESS_TEAM_DOMAIN e ACCESS_AUD_ADMIN' });
    }
  }

  if (role === 'admin') {
    // painel antigo (viagens pessoais): vai para app.raero.com.br/viagens/ assim que o Access dele existir
    if (path.startsWith('/painel') && env.ACCESS_AUD_APP && env.ACCESS_TEAM_DOMAIN) return redirect(`https://${APP_HOST}/viagens/`);
    // páginas (caminho sem extensão, como / ou /privacidade) vão para o admin novo; arquivos (logo, fonte, ícone) passam
    if (!path.startsWith('/painel') && !path.startsWith('/admin/') && !path.startsWith('/api/') && !isFile(path)) return redirect(`https://${ADMIN_HOST}/admin/`);
  }
  // a API do admin só existe no endereço do admin (e no `wrangler dev`)
  if (path.startsWith('/api/admin/') && role !== 'admin' && role !== 'local') return jsonError(404, 'Rota não encontrada.');

  if (role === 'app') {
    if (path === '/viagens' || path.startsWith('/painel')) return redirect(`https://${APP_HOST}/viagens/`);
    if (path.startsWith('/viagens/api/')) {
      // API do painel pessoal provisório, atrás do Access (o app.js usa /viagens/api quando aberto em /viagens).
      // Só a API do painel: admin, Sala e contas têm endereço e porteiro próprios e não passam por aqui.
      if (/^\/viagens\/api\/(admin|mesa|app)(\/|$)/.test(path)) return jsonError(404, 'Rota não encontrada.');
      const inner = new Request(new URL(`/api/${path.slice('/viagens/api/'.length)}${url.search}`, url), req);
      return handleApi(inner, env, { now: deps.now, fetch: deps.fetch, actor });
    }
    if (path.startsWith('/viagens/')) {
      // painel pessoal provisório: os mesmos arquivos de /painel/, servidos em /viagens/
      return env.ASSETS ? env.ASSETS.fetch(new Request(new URL(`/painel/${path.slice('/viagens/'.length)}${url.search}`, url), req)) : new Response('Not found', { status: 404 });
    }
    if (path.startsWith('/api/app/')) return handleAppApi(req, env, { now, fetch: doFetch, waitUntil: deps.waitUntil });
    if (path.startsWith('/api/')) return jsonError(404, 'Rota não encontrada.');
    if (!isFile(path)) {
      if (!APP_PAGES.includes(path.replace(/\/+$/, '') || '/')) return redirect(`https://${APP_HOST}/`);
      return env.ASSETS ? env.ASSETS.fetch(new Request(new URL('/app/', url), req)) : new Response('Not found', { status: 404 });
    }
  }
  // a API das contas só existe no app (e no `wrangler dev`)
  if (path.startsWith('/api/app/')) {
    if (role !== 'local') return jsonError(404, 'Rota não encontrada.');
    return handleAppApi(req, env, { now, fetch: doFetch, waitUntil: deps.waitUntil });
  }

  if (path.startsWith('/api/')) return handleApi(req, env, { now: deps.now, fetch: deps.fetch, actor });
  if (env.ASSETS) return env.ASSETS.fetch(req);
  return new Response('Not found', { status: 404 });
}

