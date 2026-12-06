/** ADR 0021 — promoção fora da janela, com as correções da Receita. Preços SINTÉTICOS. */
import { describe, expect, it } from 'vitest';
import { detectarPromo, promoLigada } from '../src/promo';

const NOW = new Date('2026-12-06T12:00:00Z');
const HOJE = '2026-12-06';
// viagem: dias 18 a 24 de janeiro; menor preço dentro = 1000
const V = { month: '2027-01', day_from: 18, day_to: 24, max_per_pax: null as number | null, promo_fora: null, last_promo_at: null as string | null };
const dentro = [{ depart_date: '2027-01-20', price_per_pax: 1000 }, { depart_date: '2027-01-22', price_per_pax: 1100 }];
const com = (...extra: [string, number][]) => [...dentro, ...extra.map(([d, p]) => ({ depart_date: d, price_per_pax: p }))];

describe('gatilho da promoção fora da janela', () => {
  it('data fora que caiu 20% em 24 h e está 30% e R$ 50 abaixo das datas da pessoa: avisa', () => {
    const r = detectarPromo(V, com(['2027-01-10', 600]), new Map([['2027-01-10', 800]]), HOJE, NOW);
    expect(r).toEqual({ data: '2027-01-10', porPessoa: 600, antes: 800, menorDaJanela: 1000 });
  });

  it('correção 1: data que aparece pela primeira vez não "caiu" e não avisa', () => {
    expect(detectarPromo(V, com(['2027-01-10', 200]), new Map(), HOJE, NOW)).toBeNull();
  });

  it('não caiu 20% em 24 h (é o calendário, não promoção): não avisa', () => {
    expect(detectarPromo(V, com(['2027-01-10', 600]), new Map([['2027-01-10', 700]]), HOJE, NOW)).toBeNull();
  });

  it('correção 2: abaixo do teto mas acima das datas da pessoa não economiza: não avisa; abaixo dos dois avisa', () => {
    const v = { ...V, max_per_pax: 1200 };
    expect(detectarPromo(v, com(['2027-01-10', 1050]), new Map([['2027-01-10', 1400]]), HOJE, NOW)).toBeNull();
    expect(detectarPromo(v, com(['2027-01-10', 950]), new Map([['2027-01-10', 1300]]), HOJE, NOW)?.data).toBe('2027-01-10');
  });

  it('correção 3: 30% abaixo mas menos de R$ 50 por pessoa: não avisa', () => {
    const barato = [{ depart_date: '2027-01-20', price_per_pax: 150 }];
    expect(detectarPromo(V, [...barato, { depart_date: '2027-01-10', price_per_pax: 105 }], new Map([['2027-01-10', 140]]), HOJE, NOW)).toBeNull();
  });

  it('mais de 15 dias das datas, menos de 7 dias de antecedência ou já avisada: não avisa', () => {
    expect(detectarPromo(V, com(['2027-01-02', 500]), new Map([['2027-01-02', 900]]), HOJE, NOW)).toBeNull(); // 16 dias antes do dia 18
    const perto = { ...V, month: '2026-12', day_from: 20, day_to: 24 };
    const p = [{ depart_date: '2026-12-21', price_per_pax: 1000 }, { depart_date: '2026-12-10', price_per_pax: 500 }];
    expect(detectarPromo(perto, p, new Map([['2026-12-10', 900]]), HOJE, NOW)).toBeNull(); // 4 dias de antecedência
    expect(detectarPromo(V, com(['2027-01-10', 600]), new Map([['2027-01-10', 800]]), HOJE, NOW, new Set(['2027-01-10']))).toBeNull();
  });

  it('no máximo 1 por viagem a cada 7 dias; viagem do mês inteiro não tem "fora"', () => {
    const recente = { ...V, last_promo_at: '2026-12-02T12:00:00Z' };
    expect(detectarPromo(recente, com(['2027-01-10', 600]), new Map([['2027-01-10', 800]]), HOJE, NOW)).toBeNull();
    expect(detectarPromo({ ...V, day_from: null, day_to: null }, com(['2027-01-10', 600]), new Map([['2027-01-10', 800]]), HOJE, NOW)).toBeNull();
  });
});

describe('escolha da pessoa e padrão', () => {
  it('desligado sem PROMO_FORA_JANELA; escolha da pessoa vence o padrão; "janela" exclui data fixa', () => {
    expect(promoLigada({ ...V, promo_fora: 1 }, {})).toBe(false);
    const on = { PROMO_FORA_JANELA: '1' };
    expect(promoLigada(V, on)).toBe(false); // padrão "nenhum" até o CEO decidir
    expect(promoLigada({ ...V, promo_fora: 1 }, on)).toBe(true);
    expect(promoLigada({ ...V, promo_fora: 0 }, { ...on, PROMO_PADRAO: 'todos' })).toBe(false);
    expect(promoLigada(V, { ...on, PROMO_PADRAO: 'janela' })).toBe(true);
    expect(promoLigada({ ...V, day_from: 20, day_to: 20 }, { ...on, PROMO_PADRAO: 'janela' })).toBe(false);
  });
});

// ---------- integração: rodada dos avisos e tela da viagem (dados SINTÉTICOS) ----------
import { createInvite, handleAppApi } from '../src/accounts';
import type { EmailMessage, EmailSender } from '../src/email';
import { runTargets } from '../src/targets';
import { NOW as T0, testEnv } from './helpers/env';

const caixa: EmailMessage[] = [];
const mailer: EmailSender = { send: async (m) => (caixa.push(m), { ok: true }) };
const app = (env: any, path: string, body?: unknown, cookie = '') =>
  handleAppApi(new Request(`https://app.raero.com.br${path}`, { method: body === undefined ? 'GET' : 'POST', headers: { 'content-type': 'application/json', 'x-raero': '1', cookie }, body: body === undefined ? undefined : JSON.stringify(body) }), env, { now: T0, fetch, mailer });
async function pessoa(env: any, email: string) {
  await env.DB.prepare('INSERT INTO waitlist (email, created_at) VALUES (?, ?)').bind(email, T0.toISOString()).run();
  const w = await env.DB.prepare('SELECT id FROM waitlist WHERE email = ?').bind(email).first();
  await createInvite(env, w.id, 'dono@x.com', { now: T0, fetch, mailer });
  const token = /convite#t=([A-Za-z0-9_-]+)/.exec(caixa.at(-1)!.text)![1];
  return (await app(env, '/api/app/convite/aceitar', { token, termos: true })).headers.get('set-cookie')!.split(';')[0];
}
const tp = (rows: [string, number][]) => new Response(JSON.stringify({ success: true, currency: 'brl', data: rows.map(([d, p]) => ({ departure_at: `${d}T08:40:00-03:00`, price: p, airline: 'G3', transfers: 0 })) }));

describe('promoção fora da janela na rodada dos avisos', () => {
  for (const ligada of [true, false]) {
    it(ligada ? 'ligada: avisa uma vez, com prova, e aparece na viagem com o botão daquela data' : 'desligada (sem PROMO_FORA_JANELA): não avisa', async () => {
      const env = testEnv({ TRAVELPAYOUTS_TOKEN: 'tp', ...(ligada ? { PROMO_FORA_JANELA: '1' } : {}) } as any);
      const cookie = await pessoa(env, ligada ? 'ana@exemplo.com' : 'bia@exemplo.com');
      const { id } = (await (await app(env, '/api/app/viagens', { origin: 'SSA', destination: 'REC', month: '2026-12', dayFrom: 18, dayTo: 24, adults: 2 }, cookie)).json()) as any;
      if (ligada) expect((await app(env, `/api/app/viagens/${id}/promo`, { ligado: true }, cookie)).status).toBe(200);
      let fora = 900;
      const f = (async (u: string) => (new URL(String(u)).hostname === 'api.travelpayouts.com' ? tp([['2026-12-20', 1000], ['2026-12-10', fora]]) : new Response(null, { status: 201 }))) as any;
      await runTargets(env, T0, f); // ponto de partida: 1000 nas datas, 900 no dia 10
      fora = 600; // caiu 33% em ~25 h e está 40% abaixo das datas
      const depois = new Date(T0.getTime() + 25 * 3_600_000);
      await runTargets(env, depois, f);
      await runTargets(env, new Date(depois.getTime() + 61 * 60_000), f); // de novo: não repete
      const promos = (await env.DB.prepare("SELECT depart_date, price_per_pax, proof_id, title FROM trip_alerts WHERE tipo = 'promo'").all<any>()).results;
      if (!ligada) return expect(promos).toEqual([]);
      expect(promos).toHaveLength(1);
      expect(promos[0]).toMatchObject({ depart_date: '2026-12-10', price_per_pax: 600 });
      expect(promos[0].title).toMatch(/^Fora das suas datas: Salvador → Recife, 10\/dez: R\$ 600$/);
      expect(promos[0].proof_id).toBeTruthy();
      const v: any = await (await handleAppApi(new Request('https://app.raero.com.br/api/app/viagens', { headers: { 'x-raero': '1', cookie } }), env, { now: depois, fetch, mailer })).json();
      expect(v.viagens[0].promo).toMatchObject({ data: '2026-12-10', porPessoa: 600, agoraPorPessoa: 600 });
      expect(v.viagens[0].promoFora).toBe(true);
    });
  }
});
