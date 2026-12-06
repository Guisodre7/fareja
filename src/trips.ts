/**
 * Viagens de cada pessoa no app (ADR 0005, 0006, 0012). Toda consulta filtra pelo user_id da sessão.
 */
import { normalizeEmail, randomToken, sha256, validEmail, type AppDeps } from './accounts';
import { audit } from './audit';
import { brevoSender, tripInviteEmail } from './email';
import type { Env } from './env';
import { aviasalesLink, emReais, officialPartnerLink } from './links';
import { logEvent } from './log';
import { cheapestWins } from './confirm';
import { airline, airlineLink, airlineSearchUrl, airlineSearchVerified, brazilianAirline } from './airlines';
import { CITIES, PLACES, cityName, isCityCode, isInternational, shortCity } from './places';
import { getVapid } from './push';
import { promoLigada } from './promo';
import { bestForTrip, nextConsultAt, payingPax, pushToUser, targetKey, tripSeries, type TripRow } from './targets';
import { localDate } from './time';

/** Limite de viagens ativas por pessoa na Alfa (ADR 0012, decidido por padrão). */
export const MAX_ACTIVE_TRIPS = 3;
const MONTHS_AHEAD = 11;
/** Indicação: no máximo 5 convites por viagem e 10 por pessoa por dia; o link vale 7 dias. */
export const MAX_INVITES_PER_TRIP = 5;
export const MAX_INVITES_PER_DAY = 10;
export const TRIP_INVITE_TTL_DAYS = 7;
/** Convite não aceito: o e-mail de quem foi convidado sai do banco depois de 30 dias. */
export const TRIP_INVITE_PURGE_DAYS = 30;

const nomeMesBr = (m: string) => new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', month: 'long', year: 'numeric' }).format(new Date(`${m}-15T12:00:00Z`));
/** "Salvador → São Paulo, dezembro de 2026" (para o e-mail de convite). */
export function tripSummary(t: Pick<TripRow, 'origin' | 'destination' | 'month' | 'day_from' | 'day_to'>): string {
  const dias = t.day_from || t.day_to ? (t.day_from && t.day_to ? `, dias ${t.day_from} a ${t.day_to}` : t.day_from ? `, a partir do dia ${t.day_from}` : `, até o dia ${t.day_to}`) : '';
  return `${cityName(t.origin).replace(/\s*\(.*\)$/, '')} → ${cityName(t.destination).replace(/\s*\(.*\)$/, '')}, ${nomeMesBr(t.month)}${dias}`;
}

const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
const err = (status: number, error: string) => json({ error }, status);

export function allowedMonths(now: Date): string[] {
  const [y, m] = localDate(now).split('-').map(Number);
  return Array.from({ length: MONTHS_AHEAD + 1 }, (_, i) => {
    const t = m - 1 + i;
    return `${y + Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`;
  });
}

const int = (v: unknown, min: number, max: number): number | null => {
  const n = Number(v);
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
};

export interface TripInput {
  origin: string;
  destination: string;
  month: string;
  dayFrom: number | null;
  dayTo: number | null;
  adults: number;
  children: number;
  infants: number;
  directOnly: boolean;
  maxPerPax: number | null;
}

/** Valida o que veio do formulário. Mensagens dizem o que corrigir. */
export function validateTrip(b: any, now: Date): { trip?: TripInput; errors: string[] } {
  const errors: string[] = [];
  const origin = String(b?.origin ?? '').toUpperCase();
  const destination = String(b?.destination ?? '').toUpperCase();
  if (!CITIES[origin]) errors.push('Escolha de onde você sai.');
  if (!CITIES[destination]) errors.push('Escolha para onde você vai.');
  if (origin && origin === destination) errors.push('A origem e o destino precisam ser diferentes.');
  if (isInternational(origin) && isInternational(destination)) errors.push('Um dos lados da viagem precisa ser no Brasil.');
  const month = String(b?.month ?? '');
  if (!allowedMonths(now).includes(month)) errors.push('Escolha um mês entre este e os próximos 11.');
  const dayFrom = b?.dayFrom === null || b?.dayFrom === undefined || b?.dayFrom === '' ? null : int(b.dayFrom, 1, 31);
  const dayTo = b?.dayTo === null || b?.dayTo === undefined || b?.dayTo === '' ? null : int(b.dayTo, 1, 31);
  if ((b?.dayFrom ?? '') !== '' && b?.dayFrom !== null && dayFrom === null) errors.push('O dia inicial precisa ser de 1 a 31.');
  if ((b?.dayTo ?? '') !== '' && b?.dayTo !== null && dayTo === null) errors.push('O dia final precisa ser de 1 a 31.');
  if (dayFrom !== null && dayTo !== null && dayFrom > dayTo) errors.push('O dia inicial precisa vir antes do dia final.');
  const adults = int(b?.adults ?? 1, 1, 9);
  const children = int(b?.children ?? 0, 0, 8);
  const infants = int(b?.infants ?? 0, 0, 4);
  if (adults === null) errors.push('Adultos: de 1 a 9.');
  if (children === null) errors.push('Crianças: de 0 a 8.');
  if (infants === null) errors.push('Bebês no colo: de 0 a 4.');
  if (adults !== null && infants !== null && infants > adults) errors.push('Cada bebê no colo precisa de um adulto.');
  let maxPerPax: number | null = null;
  if (b?.maxPerPax !== null && b?.maxPerPax !== undefined && b?.maxPerPax !== '') {
    maxPerPax = Number(b.maxPerPax);
    if (!Number.isFinite(maxPerPax) || maxPerPax < 50 || maxPerPax > 20000) errors.push('O valor máximo por pessoa precisa ser entre R$ 50 e R$ 20.000.');
  }
  if (errors.length) return { errors };
  return { errors, trip: { origin, destination, month, dayFrom, dayTo, adults: adults!, children: children!, infants: infants!, directOnly: b?.directOnly === true, maxPerPax } };
}

/** Link de compra da viagem: o bilhete daquele preço (quando a fonte mandou), com o grupo da viagem. */
export function tripSearchLink(t: Pick<TripRow, 'origin' | 'destination' | 'adults' | 'children' | 'infants'>, date: string, marker?: string, ticketPath?: string | null): string {
  return aviasalesLink({ origin: t.origin, destination: t.destination, date, pax: { adults: t.adults, children: t.children, infants: t.infants }, ticketPath, marker });
}

export async function handleTripsApi(req: Request, env: Env, deps: AppDeps, me: { id: number; email: string }, body: any): Promise<Response> {
  const url = new URL(req.url);
  const path = url.pathname.replace(/\/+$/, '');
  const method = req.method.toUpperCase();
  const db = env.DB;
  const now = deps.now;
  const ts = now.toISOString();
  let m: RegExpExecArray | null;

  if (path === '/api/app/viagens' && method === 'GET') {
    const today = localDate(now);
    const { results: trips } = await db.prepare('SELECT * FROM trips WHERE user_id = ? ORDER BY status, month, id').bind(me.id).all<TripRow & { created_at: string }>();
    const keys = [...new Set(trips.map((t) => t.target_key))];
    const prices = new Map<string, { depart_date: string; price_per_pax: number; airline: string | null; depart_time: string | null; stops: number | null; observed_at: string }[]>();
    const targets = new Map<string, { last_success_at: string | null; last_status: string | null; next_allowed_at: string | null }>();
    const historico = new Map<string, { depart_date: string; observed_at: string; price_per_pax: number }[]>();
    const provas = new Map<string, any>();
    if (keys.length) {
      const ph = keys.map(() => '?').join(',');
      const [p, t] = await Promise.all([
        db.prepare(`SELECT target_key, depart_date, price_per_pax, airline, depart_time, stops, observed_at FROM target_prices WHERE target_key IN (${ph})`).bind(...keys).all<any>(),
        db.prepare(`SELECT key, last_success_at, last_status, next_allowed_at FROM targets WHERE key IN (${ph})`).bind(...keys).all<any>(),
      ]);
      const h = await db
        .prepare(`SELECT target_key, depart_date, observed_at, price_per_pax FROM target_price_history WHERE target_key IN (${ph}) AND observed_at >= ? ORDER BY observed_at DESC LIMIT 5000`)
        .bind(...keys, new Date(now.getTime() - 45 * 86_400_000).toISOString())
        .all<any>();
      // os 5000 mais NOVOS (o gráfico mostra o fim); de volta à ordem do tempo
      for (const r of h.results.reverse()) historico.set(r.target_key, [...(historico.get(r.target_key) ?? []), r]);
      // última conferência (prova do preço) de cada rota e data, dos últimos 2 dias
      const pv = await db
        .prepare(`SELECT target_key, depart_date, conferencia, conferido_em, google_menor, google_menor_cia, google_br, google_br_cia, preco_por_pessoa, visto_em FROM price_proofs WHERE target_key IN (${ph}) AND created_at >= ? ORDER BY id DESC LIMIT 500`)
        .bind(...keys, new Date(now.getTime() - 2 * 86_400_000).toISOString())
        .all<any>();
      for (const r of pv.results) if (!provas.has(`${r.target_key}|${r.depart_date}`)) provas.set(`${r.target_key}|${r.depart_date}`, r);
      for (const r of p.results) prices.set(r.target_key, [...(prices.get(r.target_key) ?? []), r]);
      for (const r of t.results) targets.set(r.key, r);
    }
    const { results: alerts } = await db
      .prepare('SELECT id, trip_id, created_at, title, body, depart_date, read_at FROM trip_alerts WHERE user_id = ? ORDER BY id DESC LIMIT 20')
      .bind(me.id)
      .all();
    const devices = await db.prepare('SELECT COUNT(*) AS n FROM push_subscriptions WHERE user_id = ?').bind(me.id).first<{ n: number }>();
    const { results: convites } = await db
      .prepare('SELECT trip_id, COUNT(*) AS enviados, SUM(CASE WHEN accepted_at IS NOT NULL THEN 1 ELSE 0 END) AS aceitos FROM trip_invites WHERE inviter_user_id = ? GROUP BY trip_id')
      .bind(me.id)
      .all<{ trip_id: number; enviados: number; aceitos: number }>();
    const convitesPorViagem = new Map(convites.map((c) => [c.trip_id, c]));
    // último aviso de cada viagem, para mostrar quanto o preço mudou desde ele
    const { results: ultimos } = await db
      .prepare("SELECT a.trip_id, a.created_at, a.depart_date, a.price_per_pax FROM trip_alerts a JOIN (SELECT trip_id, MAX(id) AS id FROM trip_alerts WHERE user_id = ? AND tipo = 'queda' GROUP BY trip_id) u ON u.id = a.id")
      .bind(me.id)
      .all<{ trip_id: number; created_at: string; depart_date: string | null; price_per_pax: number | null }>();
    const ultimoAviso = new Map(ultimos.map((u) => [u.trip_id, u]));
    // promoção fora da janela (ADR 0021): a mais recente dos últimos 7 dias, com a prova
    const { results: promos } = await db
      .prepare(
        `SELECT a.trip_id, a.created_at, a.depart_date, a.price_per_pax, p.conferencia, p.conferido_em FROM trip_alerts a
         LEFT JOIN price_proofs p ON p.id = a.proof_id
         WHERE a.user_id = ? AND a.tipo = 'promo' AND a.created_at >= ? ORDER BY a.id`,
      )
      .bind(me.id, new Date(now.getTime() - 7 * 86_400_000).toISOString())
      .all<{ trip_id: number; created_at: string; depart_date: string; price_per_pax: number; conferencia: string | null; conferido_em: string | null }>();
    const promoPorViagem = new Map(promos.map((p) => [p.trip_id, p]));
    return json({
      limite: MAX_ACTIVE_TRIPS,
      meses: allowedMonths(now),
      cidades: PLACES,
      aparelhosComAviso: devices?.n ?? 0,
      viagens: trips.map((t) => {
        const list = prices.get(t.target_key) ?? [];
        const best = bestForTrip(t, list, today) as (typeof list)[number] | null;
        const tgt = targets.get(t.target_key);
        const n = payingPax(t);
        return {
          id: t.id,
          origem: { code: t.origin, nome: cityName(t.origin), cidade: shortCity(t.origin) },
          destino: { code: t.destination, nome: cityName(t.destination), cidade: shortCity(t.destination) },
          mes: t.month,
          diaDe: t.day_from,
          diaAte: t.day_to,
          adultos: t.adults,
          criancas: t.children,
          bebes: t.infants,
          soDireto: Boolean(t.direct_only),
          maxPorPessoa: t.max_per_pax,
          situacao: t.status,
          pessoasPagantes: n,
          melhor: best
            ? { data: best.depart_date, porPessoa: best.price_per_pax, totalEstimado: Math.round(best.price_per_pax * n), companhia: airline(best.airline)?.nome ?? null, companhiaCodigo: best.airline, siteCompanhia: brazilianAirline(best.airline)?.nome ?? null, buscaCompanhiaConferida: Boolean(brazilianAirline(best.airline)) && airlineSearchVerified(best.airline, env) && !isCityCode(t.origin) && !isCityCode(t.destination), conferencia: conferenciaDoCartao(provas.get(`${t.target_key}|${best.depart_date}`), best.price_per_pax), horario: best.depart_time, paradas: best.stops, vistoEm: best.observed_at }
            : null,
          ultimoAviso: (() => {
            const u = ultimoAviso.get(t.id);
            if (!u || u.price_per_pax === null || !u.depart_date) return null;
            // o preço de agora na MESMA data do aviso (se ainda houver), para comparar maçã com maçã
            const mesma = (prices.get(t.target_key) ?? []).find((p) => p.depart_date === u.depart_date);
            return { em: u.created_at, data: u.depart_date, porPessoa: u.price_per_pax, agoraPorPessoa: mesma?.price_per_pax ?? null };
          })(),
          promo: (() => {
            const p = promoPorViagem.get(t.id);
            if (!p || p.depart_date < today) return null;
            const agora = (prices.get(t.target_key) ?? []).find((x) => x.depart_date === p.depart_date);
            return { em: p.created_at, data: p.depart_date, porPessoa: p.price_per_pax, agoraPorPessoa: agora?.price_per_pax ?? null, conferencia: p.conferencia, conferidoEm: p.conferido_em };
          })(),
          // a escolha só aparece com a função ligada; null = o padrão
          promoFora: env.PROMO_FORA_JANELA === '1' && (t.day_from !== null || t.day_to !== null) ? promoLigada(t as TripRow & { promo_fora?: number | null }, env) : null,
          inicioPorPessoa: t.baseline_per_pax,
          ultimaConsulta: tgt?.last_success_at ?? null,
          proximaConsulta: t.status === 'ativa' ? nextConsultAt({ last_success_at: tgt?.last_success_at ?? null, next_allowed_at: tgt?.next_allowed_at ?? null }, now) : null,
          fonte: 'Aviasales (Travelpayouts), preço em cache de 1 adulto',
          historico: tripSeries(t, historico.get(t.target_key) ?? []),
          convites: { enviados: convitesPorViagem.get(t.id)?.enviados ?? 0, aceitos: convitesPorViagem.get(t.id)?.aceitos ?? 0, limite: MAX_INVITES_PER_TRIP },
          criadaEm: t.created_at,
        };
      }),
      avisos: alerts,
    });
  }

  if (path === '/api/app/viagens' && method === 'POST') {
    const v = validateTrip(body, now);
    if (!v.trip) return json({ error: 'Confira os campos da viagem.', detalhes: v.errors }, 400);
    const active = await db.prepare("SELECT COUNT(*) AS n FROM trips WHERE user_id = ? AND status = 'ativa'").bind(me.id).first<{ n: number }>();
    if ((active?.n ?? 0) >= MAX_ACTIVE_TRIPS) return err(400, `No teste, cada pessoa acompanha até ${MAX_ACTIVE_TRIPS} viagens ao mesmo tempo. Pause ou apague uma para incluir outra.`);
    const t = v.trip;
    const key = targetKey(t.origin, t.destination, t.month, t.directOnly);
    await db
      .prepare('INSERT OR IGNORE INTO targets (key, origin, destination, month, direct_only, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(key, t.origin, t.destination, t.month, t.directOnly ? 1 : 0, ts)
      .run();
    const r = await db
      .prepare(
        `INSERT INTO trips (user_id, target_key, origin, destination, month, day_from, day_to, adults, children, infants, direct_only, max_per_pax, created_at, updated_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      )
      .bind(me.id, key, t.origin, t.destination, t.month, t.dayFrom, t.dayTo, t.adults, t.children, t.infants, t.directOnly ? 1 : 0, t.maxPerPax, ts, ts)
      .run();
    // se o alvo já tem preços (outra pessoa acompanha), o ponto de partida já fica definido
    const id = Number(r.meta.last_row_id);
    const trip = (await db.prepare('SELECT * FROM trips WHERE id = ?').bind(id).first<TripRow>())!;
    const { results: prices } = await db.prepare('SELECT depart_date, price_per_pax FROM target_prices WHERE target_key = ?').bind(key).all<{ depart_date: string; price_per_pax: number }>();
    const best = bestForTrip(trip, prices, localDate(now));
    if (best) await db.prepare('UPDATE trips SET baseline_per_pax = ? WHERE id = ?').bind(best.price_per_pax, id).run();
    return json({ ok: true, id });
  }

  if ((m = /^\/api\/app\/viagens\/(\d+)\/(pausar|retomar|apagar)$/.exec(path)) && method === 'POST') {
    const id = Number(m[1]);
    const trip = await db.prepare('SELECT id, status FROM trips WHERE id = ? AND user_id = ?').bind(id, me.id).first<{ id: number; status: string }>();
    if (!trip) return err(404, 'Viagem não encontrada.');
    if (m[2] === 'apagar') {
      await db.batch([
        db.prepare('DELETE FROM trip_alerts WHERE trip_id = ? AND user_id = ?').bind(id, me.id),
        db.prepare('DELETE FROM trip_invites WHERE trip_id = ? AND inviter_user_id = ? AND accepted_at IS NULL').bind(id, me.id),
        db.prepare('DELETE FROM trips WHERE id = ? AND user_id = ?').bind(id, me.id),
      ]);
      return json({ ok: true });
    }
    if (m[2] === 'retomar') {
      const active = await db.prepare("SELECT COUNT(*) AS n FROM trips WHERE user_id = ? AND status = 'ativa'").bind(me.id).first<{ n: number }>();
      if (trip.status !== 'ativa' && (active?.n ?? 0) >= MAX_ACTIVE_TRIPS) return err(400, `No teste, cada pessoa acompanha até ${MAX_ACTIVE_TRIPS} viagens ao mesmo tempo.`);
    }
    await db.prepare('UPDATE trips SET status = ?, updated_at = ? WHERE id = ? AND user_id = ?').bind(m[2] === 'pausar' ? 'pausada' : 'ativa', ts, id, me.id).run();
    return json({ ok: true });
  }

  // ---------- promoção fora das minhas datas: escolha da pessoa (ADR 0021) ----------
  if ((m = /^\/api\/app\/viagens\/(\d+)\/promo$/.exec(path)) && method === 'POST') {
    if (typeof body?.ligado !== 'boolean') return err(400, 'Diga se quer (ligado: true) ou não (ligado: false).');
    const r = await db.prepare('UPDATE trips SET promo_fora = ?, updated_at = ? WHERE id = ? AND user_id = ?').bind(body.ligado ? 1 : 0, ts, Number(m[1]), me.id).run();
    if (!r.meta.changes) return err(404, 'Viagem não encontrada.');
    return json({ ok: true, ligado: body.ligado });
  }

  // ---------- indicação: "quem mais vai nessa viagem?" ----------
  if ((m = /^\/api\/app\/viagens\/(\d+)\/convidar$/.exec(path)) && method === 'POST') {
    const trip = await db.prepare('SELECT * FROM trips WHERE id = ? AND user_id = ?').bind(Number(m[1]), me.id).first<TripRow>();
    if (!trip) return err(404, 'Viagem não encontrada.');
    const email = normalizeEmail(body?.email);
    if (!validEmail(email)) return err(400, 'Confira o e-mail: ele parece incompleto.');
    if (email === me.email) return err(400, 'Esse é o seu próprio e-mail.');
    const [porViagem, porDia, repetido] = await Promise.all([
      db.prepare('SELECT COUNT(*) AS n FROM trip_invites WHERE trip_id = ?').bind(trip.id).first<{ n: number }>(),
      db.prepare('SELECT COUNT(*) AS n FROM trip_invites WHERE inviter_user_id = ? AND created_at >= ?').bind(me.id, new Date(now.getTime() - 86_400_000).toISOString()).first<{ n: number }>(),
      db.prepare('SELECT id FROM trip_invites WHERE trip_id = ? AND email = ? AND accepted_at IS NULL AND expires_at > ?').bind(trip.id, email, ts).first(),
    ]);
    if (repetido) return err(400, 'Você já convidou essa pessoa para esta viagem. O convite vale por 7 dias.');
    if ((porViagem?.n ?? 0) >= MAX_INVITES_PER_TRIP) return err(400, `Cada viagem aceita até ${MAX_INVITES_PER_TRIP} convites.`);
    if ((porDia?.n ?? 0) >= MAX_INVITES_PER_DAY) return err(429, 'Você já mandou muitos convites hoje. Tente amanhã.');
    const token = randomToken();
    await db.batch([
      // convites não aceitos há mais de 30 dias: o e-mail de quem foi convidado sai do banco
      db.prepare('DELETE FROM trip_invites WHERE accepted_at IS NULL AND expires_at < ?').bind(new Date(now.getTime() - (TRIP_INVITE_PURGE_DAYS - TRIP_INVITE_TTL_DAYS) * 86_400_000).toISOString()),
      db
        .prepare('INSERT INTO trip_invites (trip_id, inviter_user_id, email, token_hash, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)')
        .bind(trip.id, me.id, email, await sha256(token), ts, new Date(now.getTime() + TRIP_INVITE_TTL_DAYS * 86_400_000).toISOString()),
    ]);
    const mailer = deps.mailer ?? brevoSender(env, deps.fetch);
    const sent = await mailer.send({ to: email, ...tripInviteEmail(me.email, tripSummary(trip), `https://app.raero.com.br/junto#t=${token}`) });
    if (!sent.ok) {
      // sem e-mail não há convite: apaga o registro para a pessoa poder tentar de novo
      await db.prepare('DELETE FROM trip_invites WHERE token_hash = ?').bind(await sha256(token)).run();
      return err(503, 'Não foi possível enviar o convite agora. Tente de novo mais tarde.');
    }
    await db.prepare('UPDATE trip_invites SET sent_at = ? WHERE token_hash = ?').bind(ts, await sha256(token)).run();
    await audit(env, now, `usuario:${me.id}`, 'indicacao.enviada', `viagem:${trip.id}`);
    return json({ ok: true });
  }

  if (path === '/api/app/avisos/lidos' && method === 'POST') {
    await db.prepare('UPDATE trip_alerts SET read_at = ? WHERE user_id = ? AND read_at IS NULL').bind(ts, me.id).run();
    return json({ ok: true });
  }

  // ---------- notificações no celular ----------
  if (path === '/api/app/push/chave' && method === 'GET') return json({ publicKey: (await getVapid(env, db)).publicKey });
  if (path === '/api/app/push/inscrever' && method === 'POST') {
    const s = body?.subscription;
    const endpoint = String(s?.endpoint ?? '');
    const p256dh = String(s?.keys?.p256dh ?? '');
    const auth = String(s?.keys?.auth ?? '');
    if (!/^https:\/\//.test(endpoint) || !p256dh || !auth) return err(400, 'Não foi possível ativar as notificações neste aparelho.');
    await db
      .prepare(
        `INSERT INTO push_subscriptions (endpoint, p256dh, auth, user_agent, created_at, user_id) VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(endpoint) DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth, user_agent = excluded.user_agent, last_error = NULL, user_id = excluded.user_id`,
      )
      .bind(endpoint, p256dh, auth, (req.headers.get('user-agent') ?? '').slice(0, 200), ts, me.id)
      .run();
    return json({ ok: true });
  }
  if (path === '/api/app/push/remover' && method === 'POST') {
    await db.prepare('DELETE FROM push_subscriptions WHERE endpoint = ? AND user_id = ?').bind(String(body?.endpoint ?? ''), me.id).run();
    return json({ ok: true });
  }
  if (path === '/api/app/push/teste' && method === 'POST') {
    const sent = await pushToUser(env, me.id, { title: 'Raero', body: 'Teste: as notificações estão funcionando neste aparelho.', url: '/conta', tag: 'raero-teste' }, deps.fetch, now);
    if (!sent) return err(400, 'Nenhum aparelho recebeu. Toque em "Ativar notificações" de novo neste aparelho.');
    return json({ ok: true, enviados: sent });
  }

  // ---------- ir para o site de compra (registra o clique, com SubID) ----------
  if ((m = /^\/api\/app\/ir\/(\d+)$/.exec(path)) && method === 'GET') {
    const id = Number(m[1]);
    const date = url.searchParams.get('d') ?? '';
    const trip = await db.prepare('SELECT * FROM trips WHERE id = ? AND user_id = ?').bind(id, me.id).first<TripRow>();
    if (!trip || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !date.startsWith(trip.month)) return Response.redirect(`${url.origin}/conta`, 302);
    const subId = `t${trip.id}`;
    const bilhete = await db.prepare('SELECT link FROM target_prices WHERE target_key = ? AND depart_date = ?').bind(trip.target_key, date).first<{ link: string | null }>();
    const destino = emReais(tripSearchLink(trip, date, env.TRAVELPAYOUTS_MARKER, bilhete?.link ?? null));
    const { url: target, via } = await officialPartnerLink(env, deps.fetch, destino, subId);
    if (via === 'direto' && env.TRAVELPAYOUTS_TRS) logEvent(env, 'link_oficial_indisponivel', { subId });
    await db
      .prepare('INSERT INTO offer_clicks (offer_id, offer_key, source, sub_id, from_page, created_at, user_id, via) VALUES (?,?,?,?,?,?,?,?)')
      .bind(0, `${trip.target_key}|${date}`, 'alvos', env.TRAVELPAYOUTS_MARKER ? subId : null, 'app', ts, me.id, via)
      .run();
    return new Response(null, { status: 302, headers: { location: target, 'cache-control': 'no-store' } });
  }

  // ---------- ir para o site da companhia brasileira (ADR 0018; registra o clique) ----------
  if ((m = /^\/api\/app\/cia\/(\d+)$/.exec(path)) && method === 'GET') {
    const id = Number(m[1]);
    const date = url.searchParams.get('d') ?? '';
    const trip = await db.prepare('SELECT * FROM trips WHERE id = ? AND user_id = ?').bind(id, me.id).first<TripRow>();
    if (!trip || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !date.startsWith(trip.month)) return Response.redirect(`${url.origin}/conta`, 302);
    const preco = await db.prepare('SELECT airline FROM target_prices WHERE target_key = ? AND depart_date = ?').bind(trip.target_key, date).first<{ airline: string | null }>();
    const cia = brazilianAirline(preco?.airline);
    if (!cia) return Response.redirect(`${url.origin}/api/app/ir/${trip.id}?d=${date}`, 302);
    const subId = `c${trip.id}`;
    // busca preenchida só se já conferida num navegador de verdade; senão, o site (a tela avisa que é a página inicial)
    // conferido com aeroporto (CGH); código de cidade (SAO, RIO...) não foi conferido nos sites das companhias
    const busca = airlineSearchVerified(cia.code, env) && !isCityCode(trip.origin) && !isCityCode(trip.destination)
      ? airlineSearchUrl(cia.code, { origin: trip.origin, destination: trip.destination, date, adults: trip.adults, children: trip.children, infants: trip.infants })
      : null;
    const { url: target, via } = airlineLink(cia, env, subId, busca ?? cia.site);
    await db
      .prepare('INSERT INTO offer_clicks (offer_id, offer_key, source, sub_id, from_page, created_at, user_id, via) VALUES (?,?,?,?,?,?,?,?)')
      .bind(0, `${trip.target_key}|${date}|${cia.code}`, via === 'awin' ? 'cia-awin' : 'cia', via === 'awin' ? subId : null, 'app', ts, me.id, via === 'awin' ? 'awin' : 'cia')
      .run();
    return new Response(null, { status: 302, headers: { location: target, 'cache-control': 'no-store' } });
  }

  return err(404, 'Rota não encontrada.');
}

/** Os dois preços às claras no cartão (ADR 0018): companhia brasileira em reais x o mais barato, com o destaque. */
export function conferenciaDoCartao(p: any, aviasalesPerPax: number) {
  if (!p || !['confirmado', 'diferente'].includes(p.conferencia)) return null;
  // a conferência vale só para o preço que foi conferido: se o preço mudou depois, não se mostra "confirmado"
  const conferido = Number(p.preco_por_pessoa);
  if (!Number.isFinite(conferido) || Math.abs(conferido - aviasalesPerPax) >= 1) return null;
  const menor = Math.min(aviasalesPerPax, p.google_menor ?? Infinity);
  return {
    situacao: p.conferencia as 'confirmado' | 'diferente',
    conferidoEm: p.conferido_em as string,
    googleMenor: p.google_menor as number | null,
    companhiaBr: p.google_br_cia as string | null,
    precoBr: p.google_br as number | null,
    maisBarato: menor,
    maisBaratoOnde: aviasalesPerPax <= (p.google_menor ?? Infinity) ? 'aviasales' : 'google',
    maisBaratoCia: aviasalesPerPax <= (p.google_menor ?? Infinity) ? null : (p.google_menor_cia as string | null),
    // só com preço confirmado: um "diferente" não pode tirar a companhia do destaque
    maisBaratoGanha: p.conferencia === 'confirmado' && cheapestWins(p.google_br ?? null, menor),
  };
}
