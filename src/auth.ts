import type { Env } from './env';

const COOKIE = 'ra_session';
const SESSION_DAYS = 30;
export const LOGIN_MAX_ATTEMPTS = 10;
const LOGIN_WINDOW_MIN = 15;

const enc = new TextEncoder();

function b64url(buf: ArrayBuffer): string {
  return btoa(String.fromCharCode(...new Uint8Array(buf)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

async function hmac(key: string, msg: string): Promise<string> {
  const k = await crypto.subtle.importKey('raw', enc.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64url(await crypto.subtle.sign('HMAC', k, enc.encode(msg)));
}

function sessionKey(env: Env): string {
  return env.SESSION_SECRET || `ra:${env.ADMIN_PASSWORD}`;
}

/** Comparação em tempo constante (compara HMACs de tamanho fixo). */
async function safeEqual(a: string, b: string, key: string): Promise<boolean> {
  const [ha, hb] = await Promise.all([hmac(key, a), hmac(key, b)]);
  let diff = ha.length ^ hb.length;
  for (let i = 0; i < Math.min(ha.length, hb.length); i++) diff |= ha.charCodeAt(i) ^ hb.charCodeAt(i);
  return diff === 0;
}

export function authConfigured(env: Env): boolean {
  return typeof env.ADMIN_PASSWORD === 'string' && env.ADMIN_PASSWORD.length >= 8;
}

export async function checkPassword(env: Env, given: string): Promise<boolean> {
  if (!authConfigured(env)) return false;
  return safeEqual(given, env.ADMIN_PASSWORD!, sessionKey(env));
}

export async function createSessionCookie(env: Env, now: Date, secure: boolean): Promise<string> {
  const exp = now.getTime() + SESSION_DAYS * 86_400_000;
  const payload = `v1.${exp}`;
  const sig = await hmac(sessionKey(env), payload);
  return `${COOKIE}=${payload}.${sig}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${SESSION_DAYS * 86400}${secure ? '; Secure' : ''}`;
}

export function clearSessionCookie(secure: boolean): string {
  return `${COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${secure ? '; Secure' : ''}`;
}

export async function verifySession(env: Env, cookieHeader: string | null, now: Date): Promise<boolean> {
  if (!authConfigured(env) || !cookieHeader) return false;
  const m = new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`).exec(cookieHeader);
  if (!m) return false;
  const parts = m[1].split('.');
  if (parts.length !== 3 || parts[0] !== 'v1') return false;
  const exp = Number(parts[1]);
  if (!Number.isFinite(exp) || exp < now.getTime()) return false;
  return safeEqual(parts[2], await hmac(sessionKey(env), `v1.${exp}`), sessionKey(env));
}

/** Conta tentativas de login por IP (hash) em janelas de 15 minutos. Retorna true se bloqueado. */
export async function loginRateLimited(env: Env, ip: string, now: Date, register: boolean): Promise<boolean> {
  const ipHash = (await hmac(sessionKey(env), `ip:${ip}`)).slice(0, 22);
  const windowKey = String(Math.floor(now.getTime() / (LOGIN_WINDOW_MIN * 60_000)));
  if (register) {
    // apaga janelas com mais de 1 dia: o hash do IP não fica guardado além disso
    const oldest = String(Number(windowKey) - Math.ceil((24 * 60) / LOGIN_WINDOW_MIN));
    await env.DB.prepare('DELETE FROM login_attempts WHERE CAST(window_key AS INTEGER) < ?').bind(Number(oldest)).run();
    await env.DB.prepare(
      'INSERT INTO login_attempts (ip_hash, window_key, count) VALUES (?, ?, 1) ON CONFLICT(ip_hash, window_key) DO UPDATE SET count = count + 1',
    )
      .bind(ipHash, windowKey)
      .run();
  }
  const r = await env.DB.prepare('SELECT count FROM login_attempts WHERE ip_hash = ? AND window_key = ?').bind(ipHash, windowKey).first<{ count: number }>();
  return (r?.count ?? 0) >= LOGIN_MAX_ATTEMPTS;
}
