/** Item 6: viagens internacionais (ADR 0015). Preços SINTÉTICOS. */
import { describe, expect, it } from 'vitest';
import { PLACES, isInternational } from '../src/places';
import { runTargets } from '../src/targets';
import { validateTrip } from '../src/trips';
import { aviasalesLink } from '../src/links';
import { createInvite, handleAppApi } from '../src/accounts';
import type { EmailMessage, EmailSender } from '../src/email';
import { NOW, testEnv } from './helpers/env';

const caixa: EmailMessage[] = [];
const mailer: EmailSender = { send: async (m) => (caixa.push(m), { ok: true }) };
const call = (env: any, path: string, body?: unknown, cookie = '') =>
  handleAppApi(
    new Request(`https://app.raero.com.br${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { 'content-type': 'application/json', 'x-raero': '1', cookie },
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
    env,
    { now: NOW, fetch, mailer },
  );
async function pessoa(env: any, email: string): Promise<string> {
  await env.DB.prepare('INSERT INTO waitlist (email, created_at) VALUES (?, ?)').bind(email, NOW.toISOString()).run();
  const w = await env.DB.prepare('SELECT id FROM waitlist WHERE email = ?').bind(email).first();
  await createInvite(env, w.id, 'dono@x.com', { now: NOW, fetch, mailer });
  const token = /convite#t=([A-Za-z0-9_-]+)/.exec(caixa.at(-1)!.text)![1];
  const r = await call(env, '/api/app/convite/aceitar', { token, termos: true });
  return r.headers.get('set-cookie')!.split(';')[0];
}

describe('viagens internacionais', () => {
  it('lista tem destinos fora do Brasil, com país, sem código repetido', () => {
    const fora = PLACES.filter((p) => p.internacional);
    expect(fora.length).toBeGreaterThanOrEqual(15);
    expect(fora.every((p) => p.uf.length > 2)).toBe(true); // país por extenso, não UF
    expect(new Set(PLACES.map((p) => p.code)).size).toBe(PLACES.length);
    expect(isInternational('LIS')).toBe(true);
    expect(isInternational('SSA')).toBe(false);
  });

  it('aceita Brasil ↔ exterior e recusa exterior ↔ exterior', () => {
    const base = { month: '2026-12', adults: 2, children: 1, infants: 0 };
    expect(validateTrip({ ...base, origin: 'GRU', destination: 'LIS' }, NOW).errors).toEqual([]);
    expect(validateTrip({ ...base, origin: 'BUE', destination: 'SSA' }, NOW).errors).toEqual([]);
    expect(validateTrip({ ...base, origin: 'LIS', destination: 'MAD' }, NOW).errors).toContain('Um dos lados da viagem precisa ser no Brasil.');
  });

  it('consulta internacional pede preço em reais no mercado brasileiro', async () => {
    const env = testEnv({ TRAVELPAYOUTS_TOKEN: 'token-de-teste' });
    const cookie = await pessoa(env, 'fe@exemplo.com');
    const criada = await call(env, '/api/app/viagens', { origin: 'GRU', destination: 'LIS', month: '2026-12', adults: 2, children: 1, infants: 0 }, cookie);
    expect(criada.status).toBe(200);
    const pedidos: string[] = [];
    const fake = (async (u: string) => {
      pedidos.push(String(u));
      return new Response(JSON.stringify({ success: true, currency: 'brl', data: [] }));
    }) as unknown as typeof fetch;
    await runTargets(env, NOW, fake);
    expect(pedidos.some((x) => x.includes('origin=GRU') && x.includes('destination=LIS'))).toBe(true);
    for (const u of pedidos.filter((x) => x.includes('prices_for_dates'))) {
      const q = new URL(u).searchParams;
      expect(q.get('currency')).toBe('brl');
      expect(q.get('market')).toBe('br');
    }
  });

  it('link de compra internacional abre a rota e a data', () => {
    const url = aviasalesLink({ origin: 'GRU', destination: 'LIS', date: '2027-01-05', pax: { adults: 2, children: 1, infants: 0 } });
    expect(url).toBe('https://www.aviasales.com/search/GRU0501LIS21');
  });
});
