/**
 * Alfa, etapa 4: viagens por pessoa e consultas compartilhadas. Preços e pessoas são SINTÉTICOS.
 */
import { describe, expect, it } from 'vitest';
import { createInvite, handleAppApi } from '../src/accounts';
import type { EmailMessage, EmailSender } from '../src/email';
import { broadcastPush } from '../src/push';
import { decideAlert, minByDate, runTargets, targetKey, type TripRow } from '../src/targets';
import { MAX_ACTIVE_TRIPS, validateTrip } from '../src/trips';
import { NOW, testEnv } from './helpers/env';

const caixa: EmailMessage[] = [];
const mailer: EmailSender = { send: async (m) => (caixa.push(m), { ok: true }) };

const call = (env: any, path: string, body?: unknown, cookie = '', now = NOW, doFetch: typeof fetch = fetch) =>
  handleAppApi(
    new Request(`https://app.raero.com.br${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { 'content-type': 'application/json', 'x-raero': '1', cookie },
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
    env,
    { now, fetch: doFetch, mailer },
  );

async function pessoa(env: any, email: string): Promise<{ cookie: string; id: number }> {
  await env.DB.prepare('INSERT INTO waitlist (email, created_at) VALUES (?, ?)').bind(email, NOW.toISOString()).run();
  const w = await env.DB.prepare('SELECT id FROM waitlist WHERE email = ?').bind(email).first();
  await createInvite(env, w.id, 'dono@x.com', { now: NOW, fetch, mailer });
  const token = /convite#t=([A-Za-z0-9_-]+)/.exec(caixa.at(-1)!.text)![1];
  const r = await call(env, '/api/app/convite/aceitar', { token, termos: true });
  const u = await env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(email).first();
  return { cookie: r.headers.get('set-cookie')!.split(';')[0], id: u.id };
}

const VIAGEM = { origin: 'SSA', destination: 'SAO', month: '2026-12', adults: 2, children: 1, infants: 0, directOnly: false };

/** Resposta SINTÉTICA no formato da Data API da Travelpayouts. */
const tp = (rows: [string, number][]) =>
  new Response(JSON.stringify({ success: true, currency: 'brl', data: rows.map(([d, p]) => ({ departure_at: `${d}T08:40:00-03:00`, price: p, airline: 'G3', transfers: 0, duration_to: 150 })) }));

describe('validação da viagem', () => {
  it('aceita o caso comum e explica o que corrigir', () => {
    expect(validateTrip(VIAGEM, NOW).trip).toMatchObject({ origin: 'SSA', destination: 'SAO', adults: 2, children: 1 });
    const r = validateTrip({ origin: 'SSA', destination: 'SSA', month: '2025-01', adults: 1, infants: 2, dayFrom: 20, dayTo: 10 }, NOW);
    expect(r.errors).toEqual(
      expect.arrayContaining(['A origem e o destino precisam ser diferentes.', 'Escolha um mês entre este e os próximos 11.', 'O dia inicial precisa vir antes do dia final.', 'Cada bebê no colo precisa de um adulto.']),
    );
    expect(validateTrip({ ...VIAGEM, origin: 'XXX' }, NOW).errors).toContain('Escolha de onde você sai.');
  });

  it('lê a resposta da fonte: menor preço por data, sem datas passadas', () => {
    const body = { success: true, data: [{ departure_at: '2026-12-10T10:00:00-03:00', price: 600 }, { departure_at: '2026-12-10T18:00:00-03:00', price: 520, airline: 'AD' }, { departure_at: '2026-10-01T10:00:00-03:00', price: 100 }] };
    expect(minByDate(body, '2026-10-30')).toEqual([{ date: '2026-12-10', price: 520, airline: 'AD', departTime: '18:00', stops: null, durationMin: null, link: null }]);
  });
});

describe('viagens no app', () => {
  it('cria a viagem e o alvo compartilhado; limite de viagens ativas por pessoa', async () => {
    const env = testEnv();
    const a = await pessoa(env, 'ana@exemplo.com');
    expect((await call(env, '/api/app/viagens', VIAGEM, a.cookie)).status).toBe(200);
    const t = await env.DB.prepare('SELECT key FROM targets').all<any>();
    expect(t.results).toEqual([{ key: targetKey('SSA', 'SAO', '2026-12', false) }]);
    for (let i = 1; i < MAX_ACTIVE_TRIPS; i++) expect((await call(env, '/api/app/viagens', { ...VIAGEM, month: `2027-0${i}` }, a.cookie)).status).toBe(200);
    const extra = await call(env, '/api/app/viagens', { ...VIAGEM, month: '2027-05' }, a.cookie);
    expect(extra.status).toBe(400);
    expect(((await extra.json()) as any).error).toMatch(/até 3 viagens/);
  });

  it('uma pessoa não vê nem mexe na viagem da outra', async () => {
    const env = testEnv();
    const a = await pessoa(env, 'bia@exemplo.com');
    const b = await pessoa(env, 'caio@exemplo.com');
    const { id } = (await (await call(env, '/api/app/viagens', VIAGEM, a.cookie)).json()) as any;
    const daB: any = await (await call(env, '/api/app/viagens', undefined, b.cookie)).json();
    expect(daB.viagens).toEqual([]);
    expect((await call(env, `/api/app/viagens/${id}/pausar`, {}, b.cookie)).status).toBe(404);
    expect((await call(env, `/api/app/viagens/${id}/apagar`, {}, b.cookie)).status).toBe(404);
    const ir = await call(env, `/api/app/ir/${id}?d=2026-12-10`, undefined, b.cookie);
    expect(ir.headers.get('location')).toBe('https://app.raero.com.br/conta');
    expect((await env.DB.prepare('SELECT COUNT(*) AS n FROM trips').first<any>()).n).toBe(1);
  });
});

describe('consulta compartilhada e avisos por pessoa', () => {
  it('duas pessoas na mesma rota e mês geram UMA consulta; queda gera aviso e push só para o dono da viagem', async () => {
    const env = testEnv({ TRAVELPAYOUTS_TOKEN: 'token-de-teste', TRAVELPAYOUTS_MARKER: '12345' });
    const a = await pessoa(env, 'dani@exemplo.com');
    const b = await pessoa(env, 'edu@exemplo.com');
    await call(env, '/api/app/viagens', VIAGEM, a.cookie);
    await call(env, '/api/app/viagens', { ...VIAGEM, adults: 1, children: 0, maxPerPax: 450 }, b.cookie);
    // aparelhos: A tem um; o painel pessoal (sem dono) tem outro
    await env.DB.prepare("INSERT INTO push_subscriptions (endpoint, p256dh, auth, created_at, user_id) VALUES ('https://push.exemplo/a', ?, ?, 't', ?)").bind(...(await chavesPush()), a.id).run();
    await env.DB.prepare("INSERT INTO push_subscriptions (endpoint, p256dh, auth, created_at, user_id) VALUES ('https://push.exemplo/painel', ?, ?, 't', NULL)").bind(...(await chavesPush())).run();

    const chamadas: string[] = [];
    let preco = 520;
    const fakeFetch = (async (u: string) => {
      const url = new URL(String(u));
      chamadas.push(url.hostname + url.pathname);
      if (url.hostname === 'api.travelpayouts.com') return tp([['2026-12-10', preco], ['2026-12-18', preco + 80]]);
      return new Response(null, { status: 201 });
    }) as any;

    const r1 = await runTargets(env, NOW, fakeFetch);
    expect(r1).toMatchObject({ targets: 1, alerts: 0 });
    expect(chamadas.filter((c) => c.startsWith('api.travelpayouts.com'))).toHaveLength(1);
    const base = await env.DB.prepare('SELECT user_id, baseline_per_pax FROM trips ORDER BY id').all<any>();
    expect(base.results.map((x: any) => x.baseline_per_pax)).toEqual([520, 520]);

    // antes do intervalo, nada é consultado de novo
    expect((await runTargets(env, new Date(NOW.getTime() + 30 * 60_000), fakeFetch)).targets).toBe(0);

    // 61 minutos depois, o preço caiu 15%
    preco = 442;
    chamadas.length = 0;
    const r2 = await runTargets(env, new Date(NOW.getTime() + 61 * 60_000), fakeFetch);
    expect(r2).toMatchObject({ targets: 1, alerts: 2, pushed: 1 });
    expect(chamadas).toContain('push.exemplo/a');
    expect(chamadas).not.toContain('push.exemplo/painel');
    const avisos = await env.DB.prepare('SELECT user_id, title, body FROM trip_alerts ORDER BY id').all<any>();
    expect(avisos.results[0].title).toBe('Salvador → São Paulo, 10/dez: R$ 442');
    expect(avisos.results[0].body).toBe('R$ 1.326 para 3 pessoas (estimativa). Caiu 15% desde que você começou a acompanhar. Preço indicativo: confira no site antes de pagar. Preço visto na Aviasales; não deu para conferir em tempo real agora.');
    expect(avisos.results[1].body).toMatch(/^Por pessoa, só ida\. Caiu 15%/);
    // prova do preço guardada com cada aviso (fonte, valor, hora; conferência desligada sem chave da SerpApi)
    const provas = await env.DB.prepare('SELECT p.fonte, p.preco_por_pessoa, p.visto_em, p.conferencia FROM trip_alerts a JOIN price_proofs p ON p.id = a.proof_id ORDER BY a.id').all<any>();
    expect(provas.results).toHaveLength(2);
    expect(provas.results[0]).toMatchObject({ fonte: 'Aviasales (Travelpayouts)', preco_por_pessoa: 442, conferencia: 'desligado' });
    expect(provas.results[0].visto_em).toBeTruthy();

    // a mesma queda não avisa de novo (silêncio de 6 h e precisa cair mais 5%)
    expect((await runTargets(env, new Date(NOW.getTime() + 125 * 60_000), fakeFetch)).alerts).toBe(0);

    // o painel pessoal continua mandando só para os aparelhos dele
    chamadas.length = 0;
    await broadcastPush(env, env.DB, { title: 't', body: 'b', url: '/painel/' }, fakeFetch, NOW);
    expect(chamadas).toEqual(['push.exemplo/painel']);

    // A vê o preço e o link de compra leva o SubID da viagem
    const v: any = await (await call(env, '/api/app/viagens', undefined, a.cookie)).json();
    expect(v.viagens[0].melhor).toMatchObject({ data: '2026-12-10', porPessoa: 442, totalEstimado: 1326 });
    const ir = await call(env, `/api/app/ir/${v.viagens[0].id}?d=2026-12-10`, undefined, a.cookie);
    expect(ir.headers.get('location')).toContain('marker=12345.t');
    expect((await env.DB.prepare("SELECT COUNT(*) AS n FROM offer_clicks WHERE user_id = ? AND source = 'alvos'").bind(a.id).first<any>()).n).toBe(1);
  });

  it('não avisa acima do limite que a pessoa pôs; sem preço, não há aviso', () => {
    const t = { status: 'ativa', baseline_per_pax: 600, last_notified_per_pax: null, last_notified_at: null, max_per_pax: 400, adults: 1, children: 0, origin: 'SSA', destination: 'REC' } as unknown as TripRow;
    expect(decideAlert(t, { depart_date: '2026-12-10', price_per_pax: 450 }, NOW)).toBeNull();
    expect(decideAlert(t, null, NOW)).toBeNull();
    expect(decideAlert(t, { depart_date: '2026-12-10', price_per_pax: 390 }, NOW)?.title).toBe('Salvador → Recife, 10/dez: R$ 390');
  });

  it('excluir a conta apaga viagens, avisos e aparelhos; baixar dados inclui as viagens', async () => {
    const env = testEnv();
    const a = await pessoa(env, 'fabi@exemplo.com');
    await call(env, '/api/app/viagens', VIAGEM, a.cookie);
    const dump = await (await call(env, '/api/app/meus-dados', undefined, a.cookie)).text();
    expect(dump).toContain('"viagens"');
    expect(dump).toContain('SSA');
    await call(env, '/api/app/excluir-conta', { confirmacao: 'fabi@exemplo.com' }, a.cookie);
    expect((await env.DB.prepare('SELECT COUNT(*) AS n FROM trips').first<any>()).n).toBe(0);
  });
});

/** Chaves de push sintéticas (um par ECDH P-256 gerado na hora). */
async function chavesPush(): Promise<[string, string]> {
  const kp = (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair;
  const raw = new Uint8Array(await crypto.subtle.exportKey('raw', kp.publicKey));
  const b64u = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return [b64u(raw), b64u(crypto.getRandomValues(new Uint8Array(16)))];
}

describe('rodada dos avisos não para por um problema (revisão ampla de 04/12/2026)', () => {
  it('chave do push estragada não impede os avisos; a mesma conferência serve para as duas viagens', async () => {
    const env = testEnv({ TRAVELPAYOUTS_TOKEN: 'token-de-teste', SERPAPI_KEY: 'serp-teste', VAPID_PRIVATE_JWK: 'lixo' } as any);
    const a = await pessoa(env, 'gil@exemplo.com');
    const b = await pessoa(env, 'hil@exemplo.com');
    await call(env, '/api/app/viagens', VIAGEM, a.cookie);
    await call(env, '/api/app/viagens', VIAGEM, b.cookie);
    await env.DB.prepare("INSERT INTO push_subscriptions (endpoint, p256dh, auth, created_at, user_id) VALUES ('https://push.exemplo/a', ?, ?, 't', ?)").bind(...(await chavesPush()), a.id).run();
    let preco = 520;
    let serp = 0;
    const f = (async (u: string) => {
      const url = new URL(String(u));
      if (url.hostname === 'api.travelpayouts.com') return tp([['2026-12-10', preco]]);
      if (url.hostname === 'serpapi.com') return (serp++, new Response(JSON.stringify({ best_flights: [] })));
      return new Response(null, { status: 201 });
    }) as any;
    await runTargets(env, NOW, f);
    preco = 442;
    const r = await runTargets(env, new Date(NOW.getTime() + 61 * 60_000), f);
    expect(r).toMatchObject({ alerts: 2, pushed: 0 });
    expect(serp).toBe(1);
    expect((await env.DB.prepare('SELECT COUNT(*) AS n FROM price_proofs').first<any>()).n).toBe(2);
  });
});

describe('item 2: próxima consulta e histórico com dado real', () => {
  it('próxima consulta: 60 min depois da última, na batida seguinte do agendador', async () => {
    const { nextConsultAt } = await import('../src/targets');
    expect(nextConsultAt({ last_success_at: '2026-10-30T12:00:00.000Z', next_allowed_at: null }, NOW)).toBe('2026-10-30T13:01:00.000Z');
    // atrasada: agora mesmo (na próxima batida)
    expect(nextConsultAt({ last_success_at: '2026-10-30T09:00:00.000Z', next_allowed_at: null }, NOW)).toBe('2026-10-30T12:01:00.000Z');
    // esperando depois de erro
    expect(nextConsultAt({ last_success_at: null, next_allowed_at: '2026-10-30T12:22:00.000Z' }, NOW)).toBe('2026-10-30T12:26:00.000Z');
  });

  it('série do menor preço da viagem, só nas datas que ela aceita, só quando muda', async () => {
    const { tripSeries } = await import('../src/targets');
    const t = { month: '2026-12', day_from: 10, day_to: 20 } as any;
    const h = [
      { depart_date: '2026-12-15', observed_at: '2026-11-01T10:00:00Z', price_per_pax: 600 },
      { depart_date: '2026-12-25', observed_at: '2026-11-01T10:00:00Z', price_per_pax: 300 }, // fora da faixa
      { depart_date: '2026-12-12', observed_at: '2026-11-02T10:00:00Z', price_per_pax: 550 },
      { depart_date: '2026-12-15', observed_at: '2026-11-03T10:00:00Z', price_per_pax: 610 }, // não muda o mínimo
      { depart_date: '2026-12-12', observed_at: '2026-11-04T10:00:00Z', price_per_pax: 500 },
    ];
    expect(tripSeries(t, h)).toEqual([
      { t: '2026-11-01T10:00:00Z', p: 600 },
      { t: '2026-11-02T10:00:00Z', p: 550 },
      { t: '2026-11-04T10:00:00Z', p: 500 },
    ]);
  });

  it('a rodada grava o histórico só quando o preço muda; a viagem traz próxima consulta e série', async () => {
    const env = testEnv({ TRAVELPAYOUTS_TOKEN: 'token-de-teste' });
    const a = await pessoa(env, 'kai@exemplo.com');
    await call(env, '/api/app/viagens', VIAGEM, a.cookie);
    let preco = 600;
    const f = (async (u: string) => (String(u).includes('travelpayouts') ? tp([['2026-12-10', preco]]) : new Response(null, { status: 201 }))) as any;
    await runTargets(env, NOW, f);
    await runTargets(env, new Date(NOW.getTime() + 61 * 60_000), f); // mesmo preço: não grava
    preco = 540;
    await runTargets(env, new Date(NOW.getTime() + 122 * 60_000), f);
    const n = (await env.DB.prepare('SELECT COUNT(*) AS n FROM target_price_history').first<any>()).n;
    expect(n).toBe(2);
    const v: any = await (await call(env, '/api/app/viagens', undefined, a.cookie, new Date(NOW.getTime() + 125 * 60_000))).json();
    expect(v.viagens[0].historico.map((x: any) => x.p)).toEqual([600, 540]);
    expect(v.viagens[0].proximaConsulta).toBe('2026-10-30T15:06:00.000Z');
    expect(v.viagens[0].fonte).toMatch(/Aviasales/);
  });
});
