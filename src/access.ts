/**
 * Validação do token do Cloudflare Access (cabeçalho Cf-Access-Jwt-Assertion).
 * Referência: https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/
 *
 * Confere: algoritmo RS256, assinatura com as chaves públicas da equipe (JWKS), emissor (iss),
 * público (aud = AUD da aplicação no Access), validade (exp/nbf). Assinatura válida sozinha não basta:
 * o aud garante que o token foi emitido para ESTA aplicação.
 */

export interface AccessIdentity {
  email: string;
  sub: string;
}

interface Jwk {
  kid: string;
  kty: string;
  n: string;
  e: string;
  alg?: string;
}

const CLOCK_SKEW_S = 60;
const JWKS_TTL_MS = 60 * 60 * 1000;
const jwksCache = new Map<string, { at: number; keys: Jwk[] }>();

/** Só para testes: esquece as chaves guardadas em memória. */
export function clearJwksCache(): void {
  jwksCache.clear();
}

function b64urlDecode(s: string): Uint8Array {
  const pad = s.length % 4 === 0 ? '' : '='.repeat(4 - (s.length % 4));
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function decodeJson(part: string): any {
  return JSON.parse(new TextDecoder().decode(b64urlDecode(part)));
}

/** Domínio da equipe normalizado: aceita "raero.cloudflareaccess.com" ou "https://raero.cloudflareaccess.com/". */
export function teamOrigin(team: string): string {
  const host = team.trim().replace(/^https?:\/\//, '').replace(/\/+$/, '');
  return `https://${host}`;
}

async function getKeys(team: string, doFetch: typeof fetch, now: Date, force = false): Promise<Jwk[]> {
  const origin = teamOrigin(team);
  const hit = jwksCache.get(origin);
  if (!force && hit && now.getTime() - hit.at < JWKS_TTL_MS) return hit.keys;
  const res = await doFetch(`${origin}/cdn-cgi/access/certs`, { signal: AbortSignal.timeout(5000) });
  if (!res.ok) throw new Error(`chaves do Access indisponíveis (HTTP ${res.status})`);
  const body = (await res.json()) as { keys?: Jwk[] };
  const keys = Array.isArray(body.keys) ? body.keys.filter((k) => k.kty === 'RSA' && k.kid) : [];
  jwksCache.set(origin, { at: now.getTime(), keys });
  return keys;
}

/** Devolve a identidade se o token for válido para esta aplicação; senão, null (nunca lança por token ruim). */
export async function verifyAccessJwt(
  token: string | null,
  opts: { team: string; aud: string; now: Date; fetch: typeof fetch },
): Promise<AccessIdentity | null> {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  let header: any;
  let payload: any;
  try {
    header = decodeJson(parts[0]);
    payload = decodeJson(parts[1]);
  } catch {
    return null;
  }
  if (header?.alg !== 'RS256' || typeof header?.kid !== 'string') return null;

  let keys = await getKeys(opts.team, opts.fetch, opts.now);
  let jwk = keys.find((k) => k.kid === header.kid);
  if (!jwk) {
    // a Cloudflare troca as chaves de tempos em tempos: busca de novo antes de recusar
    keys = await getKeys(opts.team, opts.fetch, opts.now, true);
    jwk = keys.find((k) => k.kid === header.kid);
  }
  if (!jwk) return null;

  const key = await crypto.subtle.importKey('jwk', { kty: 'RSA', n: jwk.n, e: jwk.e, alg: 'RS256', ext: true }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64urlDecode(parts[2]), new TextEncoder().encode(`${parts[0]}.${parts[1]}`));
  if (!ok) return null;

  const nowS = Math.floor(opts.now.getTime() / 1000);
  if (payload?.iss !== teamOrigin(opts.team)) return null;
  const auds: unknown[] = Array.isArray(payload?.aud) ? payload.aud : [payload?.aud];
  if (!auds.includes(opts.aud)) return null;
  if (typeof payload?.exp !== 'number' || payload.exp + CLOCK_SKEW_S < nowS) return null;
  if (typeof payload?.nbf === 'number' && payload.nbf - CLOCK_SKEW_S > nowS) return null;
  const email = typeof payload?.email === 'string' ? payload.email.toLowerCase() : '';
  if (!email) return null;
  return { email, sub: String(payload.sub ?? '') };
}
