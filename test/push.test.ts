import { createDecipheriv, createECDH, hkdfSync, randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { handleApi } from '../src/api';
import { validateConfig } from '../src/config';
import { ensureSeed, getActiveConfig, saveConfig } from '../src/db';
import { b64u, encryptPayload, fromB64u, getVapid, vapidAuthorization } from '../src/push';
import { runCycle } from '../src/scheduler';
import { fakeFetch, jsonRes, tpResponse } from './fixtures/synthetic';
import { NOW, PASSWORD, testEnv } from './helpers/env';

/** Decifra com node:crypto (implementação independente da RFC 8291) para validar a cifragem. */
function decrypt(body: Uint8Array, uaEcdh: ReturnType<typeof createECDH>, auth: Buffer): string {
  const buf = Buffer.from(body);
  const salt = buf.subarray(0, 16);
  expect(buf.readUInt32BE(16)).toBe(4096);
  const idlen = buf[20];
  const asPublic = buf.subarray(21, 21 + idlen);
  const ct = buf.subarray(21 + idlen);
  const uaPublic = uaEcdh.getPublicKey();
  const ecdh = uaEcdh.computeSecret(asPublic);
  const ikm = Buffer.from(hkdfSync('sha256', ecdh, auth, Buffer.concat([Buffer.from('WebPush: info\0'), uaPublic, asPublic]), 32));
  const cek = Buffer.from(hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16));
  const nonce = Buffer.from(hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: nonce\0'), 12));
  const d = createDecipheriv('aes-128-gcm', cek, nonce);
  d.setAuthTag(ct.subarray(ct.length - 16));
  const plain = Buffer.concat([d.update(ct.subarray(0, ct.length - 16)), d.final()]);
  expect(plain[plain.length - 1]).toBe(2);
  return plain.subarray(0, plain.length - 1).toString('utf8');
}

function device() {
  const ua = createECDH('prime256v1');
  ua.generateKeys();
  const auth = randomBytes(16);
  return { ua, auth, keys: { p256dh: b64u(ua.getPublicKey()), auth: b64u(auth) } };
}

describe('Web Push', () => {
  it('cifra o conteúdo no formato aes128gcm (RFC 8291) — verificado por decifragem independente', async () => {
    const d = device();
    const body = await encryptPayload(d.keys.p256dh, d.keys.auth, new TextEncoder().encode('{"title":"teste ✈️"}'));
    expect(decrypt(body, d.ua, d.auth)).toBe('{"title":"teste ✈️"}');
  });

  it('gera a chave VAPID uma vez, guarda no D1 e assina um JWT ES256 válido', async () => {
    const env = testEnv();
    await ensureSeed(env.DB, NOW);
    const v1 = await getVapid(env, env.DB);
    const v2 = await getVapid(env, env.DB);
    expect(v1.publicKey).toBe(v2.publicKey);
    expect(fromB64u(v1.publicKey)).toHaveLength(65);
    const auth = await vapidAuthorization('https://web.push.apple.com/abc', 'https://radar.test', v1, NOW);
    const m = /^vapid t=([^.]+)\.([^.]+)\.([^,]+), k=(.+)$/.exec(auth)!;
    const claims = JSON.parse(new TextDecoder().decode(fromB64u(m[2])));
    expect(claims.aud).toBe('https://web.push.apple.com');
    expect(claims.sub).toBe('https://radar.test');
    const pub = await crypto.subtle.importKey('raw', fromB64u(m[4]), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    const ok = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pub, fromB64u(m[3]), new TextEncoder().encode(`${m[1]}.${m[2]}`));
    expect(ok).toBe(true);
  });

  it('inscreve o aparelho, envia um push por rodada com alertas e remove assinatura expirada', async () => {
    const env = testEnv({ TRAVELPAYOUTS_TOKEN: 'x'.repeat(10) });
    const login = await handleApi(new Request('https://radar.test/api/login', { method: 'POST', body: JSON.stringify({ password: PASSWORD }) }), env, { now: () => NOW });
    const cookie = login.headers.get('set-cookie')!.split(';')[0];
    const call = (path: string, body?: unknown, f?: typeof fetch) =>
      handleApi(new Request(`https://radar.test${path}`, { method: body ? 'POST' : 'GET', headers: { cookie, 'x-radar': '1' }, body: body ? JSON.stringify(body) : undefined }), env, { now: () => NOW, fetch: f });

    const key: any = await (await call('/api/push/key')).json();
    expect(fromB64u(key.publicKey)).toHaveLength(65);
    const d = device();
    const endpoint = 'https://web.push.apple.com/SYNTHETIC-DEVICE';
    expect((await call('/api/push/subscribe', { subscription: { endpoint, keys: d.keys } })).status).toBe(200);
    const dash: any = await (await call('/api/dashboard')).json();
    expect(dash.pushDevices).toBe(1);
    expect(JSON.stringify(dash)).not.toContain('vapid_private_jwk');

    const pushes: { headers: Record<string, string>; body: Uint8Array }[] = [];
    const f = fakeFetch(async (url, init) => {
      if (url.hostname === 'web.push.apple.com') {
        pushes.push({ headers: Object.fromEntries(new Headers(init?.headers).entries()), body: new Uint8Array(init!.body as ArrayBuffer) });
        return new Response(null, { status: 201 });
      }
      return jsonRes(tpResponse(url.searchParams.get('destination')!));
    });
    const r = await runCycle(env, 'manual', { now: NOW, fetch: f.fn });
    expect(r.alertsCreated).toBeGreaterThan(1);
    expect(pushes).toHaveLength(1); // uma notificação por rodada, não uma por alerta
    expect(pushes[0].headers['content-encoding']).toBe('aes128gcm');
    expect(pushes[0].headers['authorization']).toMatch(/^vapid t=.+, k=/);
    const msg = JSON.parse(decrypt(pushes[0].body, d.ua, d.auth));
    expect(msg.url).toBe('/painel/#alertas');
    expect(msg.title).toMatch(/R\$/);
    expect(msg.body).not.toMatch(/Abrir:/);

    // teste manual + assinatura expirada (410) é removida
    const gone = fakeFetch(() => new Response(null, { status: 410 }));
    expect((await call('/api/push/test', {}, gone.fn)).status).toBe(400); // sem envio bem-sucedido: assinatura removida
    const left = (env.DB as any).raw.prepare('SELECT COUNT(*) n FROM push_subscriptions').get() as any;
    expect(left.n).toBe(0);
  });

  it('push desligado na configuração: nada é enviado', async () => {
    const env = testEnv({ TRAVELPAYOUTS_TOKEN: 'x'.repeat(10) });
    await ensureSeed(env.DB, NOW);
    const a = (await getActiveConfig(env.DB))!;
    const c = structuredClone(a.cfg);
    c.alerts.push = false;
    await saveConfig(env.DB, a.id, a.name, validateConfig(c, { now: NOW }), 't', NOW);
    const d = device();
    (env.DB as any).raw.prepare('INSERT INTO push_subscriptions (endpoint, p256dh, auth, created_at) VALUES (?,?,?,?)').run('https://web.push.apple.com/X', d.keys.p256dh, d.keys.auth, NOW.toISOString());
    const f = fakeFetch((url) => (url.hostname === 'web.push.apple.com' ? new Response(null, { status: 201 }) : jsonRes(tpResponse('GRU'))));
    await runCycle(env, 'manual', { now: NOW, fetch: f.fn });
    expect(f.calls.filter((c) => c.url.includes('web.push.apple.com'))).toHaveLength(0);
  });
});
