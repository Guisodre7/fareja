/** ADR 0018: companhia brasileira em primeiro, sem esconder o preço da Aviasales. Dados SINTÉTICOS. */
import { describe, expect, it } from 'vitest';
import { airlineLink, airlineSearchUrl, airlineSearchVerified, brazilianAirline } from '../src/airlines';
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
  return (await call(env, '/api/app/convite/aceitar', { token, termos: true })).headers.get('set-cookie')!.split(';')[0];
}

describe('companhias brasileiras', () => {
  it('reconhece GOL, Azul e LATAM; estrangeira não ganha botão próprio', () => {
    expect(brazilianAirline('G3')?.nome).toBe('GOL');
    expect(brazilianAirline('AD')?.nome).toBe('Azul');
    expect(brazilianAirline('JJ')?.nome).toBe('LATAM');
    expect(brazilianAirline('TP')).toBeNull();
    expect(brazilianAirline(null)).toBeNull();
  });

  it('Awin só com configuração completa; senão, o site da companhia', () => {
    const gol = brazilianAirline('G3')!;
    expect(airlineLink(gol, {})).toEqual({ url: 'https://www.voegol.com.br/', via: 'direto' });
    expect(airlineLink(gol, { AWIN_AFFILIATE_ID: '111', AWIN_MIDS: '{"AD":"9"}' }).via).toBe('direto');
    expect(airlineLink(gol, { AWIN_AFFILIATE_ID: '111', AWIN_MIDS: 'quebrado' }).via).toBe('direto');
    const awin = airlineLink(gol, { AWIN_AFFILIATE_ID: '111', AWIN_MIDS: '{"G3":"222"}' }, 'c7');
    const u = new URL(awin.url);
    expect(awin.via).toBe('awin');
    expect(u.origin + u.pathname).toBe('https://www.awin1.com/cread.php');
    expect(Object.fromEntries(u.searchParams)).toEqual({ awinmid: '222', awinaffid: '111', ued: 'https://www.voegol.com.br/', clickref: 'c7' });
  });

  it('a viagem mostra a companhia; o clique leva ao site dela e registra; estrangeira vai para a Aviasales', async () => {
    const env = testEnv();
    const cookie = await pessoa(env, 'gol@exemplo.com');
    const { id } = (await (await call(env, '/api/app/viagens', { origin: 'SSA', destination: 'SAO', month: '2026-12', adults: 2, children: 1, infants: 0 }, cookie)).json()) as any;
    const key = (await env.DB.prepare('SELECT target_key FROM trips WHERE id = ?').bind(id).first<any>()).target_key;
    await env.DB.prepare("INSERT INTO target_prices (target_key, depart_date, price_per_pax, airline, observed_at) VALUES (?, '2026-12-10', 400, 'G3', 't'), (?, '2026-12-11', 380, 'TP', 't')").bind(key, key).run();
    const v: any = await (await call(env, '/api/app/viagens', undefined, cookie)).json();
    expect(v.viagens[0].melhor).toMatchObject({ porPessoa: 380, companhia: 'TAP', siteCompanhia: null });
    const gol = await call(env, `/api/app/cia/${id}?d=2026-12-10`, undefined, cookie);
    expect(gol.headers.get('location')).toBe('https://www.voegol.com.br/');
    const clique = await env.DB.prepare("SELECT source, offer_key FROM offer_clicks WHERE source = 'cia'").first<any>();
    expect(clique.offer_key).toContain('|2026-12-10|G3');
    const tap = await call(env, `/api/app/cia/${id}?d=2026-12-11`, undefined, cookie);
    expect(tap.headers.get('location')).toBe(`https://app.raero.com.br/api/app/ir/${id}?d=2026-12-11`);
    const outro = await pessoa(env, 'outro@exemplo.com');
    expect((await call(env, `/api/app/cia/${id}?d=2026-12-10`, undefined, outro)).headers.get('location')).toBe('https://app.raero.com.br/conta');
  });
});

describe('busca preenchida no site da companhia (só depois de conferida)', () => {
  const b = { origin: 'SSA', destination: 'CGH', date: '2026-12-20', adults: 2, children: 1, infants: 0 };
  it('monta os formatos usados por metabuscadores, com rota, data e grupo', () => {
    const azul = new URL(airlineSearchUrl('AD', b)!);
    expect(azul.searchParams.get('c[0].ds')).toBe('SSA');
    expect(azul.searchParams.get('c[0].std')).toBe('12/20/2026');
    expect(azul.searchParams.get('p[1].t')).toBe('CHD');
    expect(azul.searchParams.get('cc')).toBe('BRL');
    expect(Object.fromEntries(new URL(airlineSearchUrl('G3', b)!).searchParams)).toMatchObject({ de: 'SSA', para: 'CGH', ida: '20-12-2026', ADT: '2', CHD: '1', INF: '0' });
    expect(new URL(airlineSearchUrl('JJ', b)!).searchParams.get('outbound')).toBe('2026-12-20T12:00:00.000Z');
    expect(airlineSearchUrl('TP', b)).toBeNull();
  });
  it('só vale com CIAS_VERIFICADAS', () => {
    expect(airlineSearchVerified('G3', {})).toBe(false);
    expect(airlineSearchVerified('G3', { CIAS_VERIFICADAS: 'ad, g3' })).toBe(true);
    expect(airlineSearchVerified('JJ', { CIAS_VERIFICADAS: 'LA' })).toBe(true);
    expect(airlineSearchVerified('AD', { CIAS_VERIFICADAS: 'G3' })).toBe(false);
  });
  it('com a GOL conferida, o clique abre a busca preenchida (e o Awin leva a busca como destino)', async () => {
    const env = testEnv({ CIAS_VERIFICADAS: 'G3' });
    const cookie = await pessoa(env, 'gol2@exemplo.com');
    const { id } = (await (await call(env, '/api/app/viagens', { origin: 'SSA', destination: 'CGH', month: '2026-12', adults: 2, children: 1, infants: 0 }, cookie)).json()) as any;
    const key = (await env.DB.prepare('SELECT target_key FROM trips WHERE id = ?').bind(id).first<any>()).target_key;
    await env.DB.prepare("INSERT INTO target_prices (target_key, depart_date, price_per_pax, airline, observed_at) VALUES (?, '2026-12-10', 400, 'G3', 't')").bind(key).run();
    const v: any = await (await call(env, '/api/app/viagens', undefined, cookie)).json();
    expect(v.viagens[0].melhor.buscaCompanhiaConferida).toBe(true);
    const loc = new URL((await call(env, `/api/app/cia/${id}?d=2026-12-10`, undefined, cookie)).headers.get('location')!);
    expect(loc.origin + loc.pathname).toBe('https://b2c.voegol.com.br/compra/busca-parceiros');
    expect(loc.searchParams.get('ida')).toBe('10-12-2026');
    // código de cidade (SAO) não foi conferido nos sites: a busca não é usada
    const { id: id2 } = (await (await call(env, '/api/app/viagens', { origin: 'SSA', destination: 'SAO', month: '2026-12', adults: 1, children: 0, infants: 0 }, cookie)).json()) as any;
    const k2 = (await env.DB.prepare('SELECT target_key FROM trips WHERE id = ?').bind(id2).first<any>()).target_key;
    await env.DB.prepare("INSERT INTO target_prices (target_key, depart_date, price_per_pax, airline, observed_at) VALUES (?, '2026-12-10', 400, 'G3', 't')").bind(k2).run();
    const v2: any = await (await call(env, '/api/app/viagens', undefined, cookie)).json();
    expect(v2.viagens.find((x: any) => x.id === id2).melhor.buscaCompanhiaConferida).toBe(false);
    expect((await call(env, `/api/app/cia/${id2}?d=2026-12-10`, undefined, cookie)).headers.get('location')).toBe('https://www.voegol.com.br/');
  });
});
