import type { SearchConfig } from './config';
import type { Env } from './env';
import { getState, setState } from './db';
import { redact } from './log';

/**
 * Web Push nativo (iPhone com iOS 16.4+ via app na Tela de Início, Android e navegadores de desktop).
 * - Autenticação VAPID (RFC 8292) com chave ECDSA P-256.
 * - Conteúdo criptografado com aes128gcm (RFC 8291/8188).
 * Só usa WebCrypto — nenhum serviço pago ou conta extra.
 * A chave VAPID vem do secret VAPID_PRIVATE_JWK se existir; senão é gerada uma vez e guardada no D1.
 */

const enc = new TextEncoder();

export function b64u(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function fromB64u(s: string): Uint8Array {
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
}

function concat(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

export interface Vapid {
  privateKey: CryptoKey;
  /** Chave pública bruta (65 bytes, base64url) — usada pelo navegador ao assinar. */
  publicKey: string;
}

export async function getVapid(env: Env, db: D1Database): Promise<Vapid> {
  let jwk: JsonWebKey | null = null;
  if (env.VAPID_PRIVATE_JWK) jwk = JSON.parse(env.VAPID_PRIVATE_JWK);
  else {
    const stored = await getState(db, 'vapid_private_jwk');
    if (stored) jwk = JSON.parse(stored);
    else {
      const pair = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;
      jwk = (await crypto.subtle.exportKey('jwk', pair.privateKey)) as JsonWebKey;
      await setState(db, 'vapid_private_jwk', JSON.stringify(jwk));
    }
  }
  const { key_ops: _ops, ext: _ext, ...clean } = jwk as JsonWebKey & { key_ops?: unknown; ext?: unknown };
  const privateKey = await crypto.subtle.importKey('jwk', clean, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const publicKey = b64u(concat(new Uint8Array([4]), fromB64u(jwk!.x!), fromB64u(jwk!.y!)));
  return { privateKey, publicKey };
}

/** Cabeçalho Authorization VAPID (JWT ES256 com validade de 12 h). */
export async function vapidAuthorization(endpoint: string, subject: string, vapid: Vapid, now: Date): Promise<string> {
  const header = b64u(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const claims = b64u(enc.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(now.getTime() / 1000) + 12 * 3600, sub: subject })));
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, vapid.privateKey, enc.encode(`${header}.${claims}`));
  return `vapid t=${header}.${claims}.${b64u(sig)}, k=${vapid.publicKey}`;
}

async function hkdf(salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, length: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, length * 8));
}

/** Criptografa o conteúdo para uma assinatura push (aes128gcm, registro único). */
export async function encryptPayload(p256dh: string, auth: string, payload: Uint8Array): Promise<Uint8Array> {
  const uaPublic = fromB64u(p256dh);
  const authSecret = fromB64u(auth);
  const uaKey = await crypto.subtle.importKey('raw', uaPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const as = (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair;
  const asPublic = new Uint8Array((await crypto.subtle.exportKey('raw', as.publicKey)) as ArrayBuffer);
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey } as any, as.privateKey, 256));

  const ikm = await hkdf(authSecret, ecdh, concat(enc.encode('WebPush: info\0'), uaPublic, asPublic), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);

  const aesKey = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aesKey, concat(payload, new Uint8Array([2]))));

  const header = new Uint8Array(21);
  header.set(salt, 0);
  new DataView(header.buffer).setUint32(16, 4096);
  header[20] = asPublic.length;
  return concat(header, asPublic, cipher);
}

export interface PushSubscriptionRow {
  id: number;
  endpoint: string;
  p256dh: string;
  auth: string;
}

export interface PushMessage {
  title: string;
  body: string;
  url: string;
  tag?: string;
}

/** Envia para uma assinatura. `gone` = assinatura expirada (deve ser apagada). */
export async function sendPush(sub: PushSubscriptionRow, msg: PushMessage, vapid: Vapid, subject: string, doFetch: typeof fetch, now: Date) {
  const body = await encryptPayload(sub.p256dh, sub.auth, enc.encode(JSON.stringify(msg)));
  const res = await doFetch(sub.endpoint, {
    method: 'POST',
    headers: {
      Authorization: await vapidAuthorization(sub.endpoint, subject, vapid, now),
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      TTL: '86400',
      Urgency: 'high',
    },
    body,
    signal: AbortSignal.timeout(10_000),
  });
  return { ok: res.status >= 200 && res.status < 300, gone: res.status === 404 || res.status === 410, status: res.status };
}

export async function pushSubject(db: D1Database): Promise<string> {
  return (await getState(db, 'push_subject')) ?? 'https://raero.com.br';
}

/** Envia uma mensagem aos aparelhos do painel pessoal. Remove assinaturas expiradas. */
export async function broadcastPush(env: Env, db: D1Database, msg: PushMessage, doFetch: typeof fetch, now: Date) {
  // só os aparelhos do painel pessoal (sem dono no app); os de usuários recebem por pushToUser (src/targets.ts)
  const { results } = await db.prepare('SELECT id, endpoint, p256dh, auth FROM push_subscriptions WHERE user_id IS NULL').all<PushSubscriptionRow>();
  if (!results.length) return { sent: 0, failed: 0, removed: 0, error: null as string | null };
  let vapid: Awaited<ReturnType<typeof getVapid>>;
  let subject: string;
  try {
    vapid = await getVapid(env, db);
    subject = await pushSubject(db);
  } catch (e) {
    // chave do push com problema: a rodada segue e o erro aparece no painel
    return { sent: 0, failed: results.length, removed: 0, error: `chave do push: ${(e as Error).message.slice(0, 120)}` };
  }
  let sent = 0, failed = 0, removed = 0;
  let error: string | null = null;
  for (const sub of results.slice(0, 10)) {
    try {
      const r = await sendPush(sub, msg, vapid, subject, doFetch, now);
      if (r.ok) {
        sent++;
        await db.prepare('UPDATE push_subscriptions SET last_success_at = ?, last_error = NULL WHERE id = ?').bind(now.toISOString(), sub.id).run();
      } else if (r.gone) {
        removed++;
        await db.prepare('DELETE FROM push_subscriptions WHERE id = ?').bind(sub.id).run();
      } else {
        failed++;
        error = `push HTTP ${r.status}`;
        await db.prepare('UPDATE push_subscriptions SET last_error = ? WHERE id = ?').bind(error, sub.id).run();
      }
    } catch (e) {
      failed++;
      error = redact(`push: ${(e as Error).message}`, env);
    }
  }
  return { sent, failed, removed, error };
}

const SEVERITY_ORDER: Record<string, number> = { alta: 0, media: 1, baixa: 2, aviso: 3 };

/** Uma notificação por rodada com o alerta mais importante; o toque abre a aba de alertas. */
export async function deliverPush(
  env: Env,
  cfg: SearchConfig,
  alerts: { id: number; title: string; message: string; severity?: string; pricePerPax?: number; type?: string }[],
  doFetch: typeof fetch,
  db: D1Database,
  now: Date,
) {
  const relevant = alerts.filter((a) => a.type !== 'stale');
  if (!cfg.alerts.push || relevant.length === 0) return { sent: 0, failed: 0, removed: 0, error: null as string | null };
  const sorted = [...relevant].sort(
    (a, b) => (SEVERITY_ORDER[a.severity ?? 'baixa'] ?? 9) - (SEVERITY_ORDER[b.severity ?? 'baixa'] ?? 9) || (a.pricePerPax ?? Infinity) - (b.pricePerPax ?? Infinity),
  );
  const top = sorted[0];
  const extra = sorted.length > 1 ? ` (+${sorted.length - 1} alerta${sorted.length > 2 ? 's' : ''})` : '';
  const body = top.message.replace(/\s*Abrir: \S+/g, '').slice(0, 170) + extra;
  const r = await broadcastPush(env, db, { title: top.title, body, url: '/painel/#alertas', tag: 'radar-aereo' }, doFetch, now);
  if (r.sent) {
    const ids = sorted.map((a) => a.id);
    await db
      .prepare(`UPDATE alerts SET delivered_channels = delivered_channels || ',push' WHERE id IN (${ids.map(() => '?').join(',')})`)
      .bind(...ids)
      .run();
  }
  return r;
}
