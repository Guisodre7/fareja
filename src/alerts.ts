import type { SearchConfig } from './config';
import type { Env } from './env';
import { redact } from './log';
import { classifyOffer, evaluateCriteria, type OfferRow } from './offers';
import { minutesBetween } from './time';

export type AlertType = 'price_priority' | 'price_desired' | 'price_opportunity' | 'price_drop' | 'new_low' | 'confirmed' | 'source_down' | 'stale';

export interface AlertCandidate {
  type: AlertType;
  severity: 'alta' | 'media' | 'baixa' | 'aviso';
  dedupKey: string;
  offerKey?: string;
  title: string;
  message: string;
  pricePerPax?: number;
}

const brl = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

function describe(o: OfferRow): string {
  const when = `${o.depart_date.split('-').reverse().join('/')}${o.depart_time ? ' ' + o.depart_time : ''}`;
  const stops = o.stops === null ? '' : o.stops === 0 ? ', direto' : `, ${o.stops} conexão(ões)`;
  const basis = o.price_basis === 'per_pax_extrapolated' ? 'total estimado' : 'total';
  const link = o.deep_link ? ` Abrir: ${o.deep_link}` : '';
  return `${o.origin}→${o.destination} ${when} ${o.airline ?? ''}${stops} — ${brl(o.price_per_pax)}/pessoa, ${basis} ${brl(o.price_total)}.${link}`;
}

/**
 * "Novo menor preço": avisa quando o melhor preço por pessoa (dentro dos critérios, não desatualizado)
 * fica pelo menos `newLowMinImprovement` abaixo do menor já avisado nas últimas 24 h.
 * Sem aviso nas últimas 24 h, avisa o melhor preço atual (no máximo um resumo por dia, se nada mudar).
 */
export async function newLowCandidate(db: D1Database, configId: number, best: OfferRow | null, cfg: SearchConfig, now: Date): Promise<AlertCandidate | null> {
  if (!cfg.alerts.onNewLow || !best) return null;
  const since = new Date(now.getTime() - 86_400_000).toISOString();
  const prev = await db
    .prepare(`SELECT MIN(price_per_pax) AS p FROM alerts WHERE type = 'new_low' AND config_id = ? AND dedup_key LIKE ? AND created_at >= ?`)
    .bind(configId, `new_low:${best.pax_signature}:%`, since)
    .first<{ p: number | null }>();
  const prevPrice = prev?.p ?? null;
  if (prevPrice !== null && best.price_per_pax > prevPrice - cfg.alerts.newLowMinImprovement) return null;
  return {
    type: 'new_low',
    severity: 'media',
    dedupKey: `new_low:${best.pax_signature}:${Math.round(best.price_per_pax)}`,
    offerKey: best.offer_key,
    title: prevPrice === null ? `Melhor preço atual: ${brl(best.price_per_pax)}/pessoa` : `Novo menor preço: ${brl(best.price_per_pax)}/pessoa (antes ${brl(prevPrice)})`,
    message: `${describe(best)} Fonte: ${best.source}. Preço indicativo — confira antes de comprar.`,
    pricePerPax: best.price_per_pax,
  };
}

/** Gera alertas de preço para ofertas atualizadas na rodada (aplica critérios do usuário). */
export function priceAlertCandidates(offers: OfferRow[], cfg: SearchConfig, now: Date, validityFor: (source: string) => number): AlertCandidate[] {
  const out: AlertCandidate[] = [];
  for (const o of offers) {
    const st = classifyOffer(o, now, validityFor(o.source));
    if (st.status === 'DESATUALIZADO' || st.status === 'INDISPONIVEL') continue;
    const crit = evaluateCriteria(o, cfg);
    if (!crit.matches) continue;
    const a = cfg.alerts;
    let type: AlertType | null = null;
    let severity: AlertCandidate['severity'] = 'baixa';
    if (o.price_per_pax <= a.priorityPerPax) [type, severity] = ['price_priority', 'alta'];
    else if (o.price_per_pax <= a.desiredPerPax) [type, severity] = ['price_desired', 'media'];
    else if (o.price_per_pax <= a.opportunityPerPax) [type, severity] = ['price_opportunity', 'baixa'];
    if (!type) continue;
    const label = type === 'price_priority' ? 'Prioritário' : type === 'price_desired' ? 'Desejado' : 'Oportunidade';
    out.push({
      type,
      severity,
      dedupKey: `${type}:${o.offer_key}`,
      offerKey: o.offer_key,
      title: `${label}: ${brl(o.price_per_pax)}/pessoa (${st.status})`,
      message: `${describe(o)}. Fonte: ${o.source}. ${st.reason}. Preços podem mudar antes da compra.`,
      pricePerPax: o.price_per_pax,
    });
  }
  return out;
}

/** Queda relevante: preço atual da série ≥ X% abaixo do menor preço anterior nos últimos 7 dias. */
export async function dropAlertCandidates(db: D1Database, offers: OfferRow[], cfg: SearchConfig, now: Date): Promise<AlertCandidate[]> {
  const out: AlertCandidate[] = [];
  const byFare = new Map<string, OfferRow>();
  for (const o of offers) {
    if (!evaluateCriteria(o, cfg).matches) continue;
    const cur = byFare.get(o.fare_key);
    if (!cur || o.price_per_pax < cur.price_per_pax) byFare.set(o.fare_key, o);
  }
  const since = new Date(now.getTime() - 7 * 86_400_000).toISOString();
  for (const [fk, o] of byFare) {
    const prev = await db
      .prepare('SELECT MIN(price_per_pax) AS p FROM price_history WHERE fare_key = ? AND observed_at >= ? AND observed_at < ?')
      .bind(fk, since, o.last_seen_at)
      .first<{ p: number | null }>();
    if (!prev?.p) continue;
    const drop = ((prev.p - o.price_per_pax) / prev.p) * 100;
    if (drop >= cfg.alerts.dropPercent) {
      out.push({
        type: 'price_drop',
        severity: 'media',
        dedupKey: `price_drop:${fk}:${Math.round(o.price_per_pax)}`,
        offerKey: o.offer_key,
        title: `Queda de ${drop.toFixed(0)}%: ${brl(o.price_per_pax)}/pessoa`,
        message: `${describe(o)}. Menor preço anterior (7 dias): ${brl(prev.p)}.`,
        pricePerPax: o.price_per_pax,
      });
    }
  }
  return out;
}

/**
 * Grava alertas aplicando deduplicação:
 * - mesma chave dentro do intervalo de silêncio → ignorado;
 * - mesma chave depois do silêncio só volta a alertar se o preço for MENOR que o último alertado.
 */
export async function recordAlerts(db: D1Database, configId: number | null, cands: AlertCandidate[], silenceMinutes: number, now: Date) {
  const created: (AlertCandidate & { id: number })[] = [];
  for (const c of cands) {
    const last = await db
      .prepare('SELECT created_at, price_per_pax FROM alerts WHERE dedup_key = ? ORDER BY id DESC LIMIT 1')
      .bind(c.dedupKey)
      .first<{ created_at: string; price_per_pax: number | null }>();
    if (last) {
      if (minutesBetween(last.created_at, now) < silenceMinutes) continue;
      if (c.pricePerPax !== undefined && last.price_per_pax !== null && c.pricePerPax >= last.price_per_pax) continue;
    }
    const res = await db
      .prepare('INSERT INTO alerts (config_id, type, severity, dedup_key, offer_key, title, message, price_per_pax, created_at) VALUES (?,?,?,?,?,?,?,?,?)')
      .bind(configId, c.type, c.severity, c.dedupKey, c.offerKey ?? null, c.title, c.message, c.pricePerPax ?? null, now.toISOString())
      .run();
    created.push({ ...c, id: Number(res.meta.last_row_id) });
  }
  return created;
}

export function telegramConfigured(env: Env): boolean {
  return Boolean(env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_CHAT_ID);
}

/** Envia uma mensagem ao Telegram. O token nunca aparece em erros (redact). */
export async function sendTelegram(env: Env, text: string, doFetch: typeof fetch): Promise<string | null> {
  try {
    const res = await doFetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ chat_id: env.TELEGRAM_CHAT_ID, text: text.slice(0, 4000), disable_web_page_preview: true }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new Error(`HTTP ${res.status} ${body.slice(0, 120)}`);
    }
    return null;
  } catch (e) {
    return redact(`Telegram: ${(e as Error).message}`, env);
  }
}

const SEVERITY_ORDER: Record<string, number> = { alta: 0, media: 1, baixa: 2, aviso: 3 };

/**
 * Envia os alertas novos da rodada ao Telegram em UMA mensagem (os mais importantes primeiro),
 * SOMENTE se o usuário ativou a opção no painel E os secrets existem.
 */
export async function deliverTelegram(
  env: Env,
  cfg: SearchConfig,
  alerts: { id: number; title: string; message: string; severity?: string; pricePerPax?: number }[],
  doFetch: typeof fetch,
  db: D1Database,
) {
  if (!cfg.alerts.telegram || !telegramConfigured(env) || alerts.length === 0) return { sent: 0, error: null as string | null };
  const sorted = [...alerts].sort(
    (a, b) => (SEVERITY_ORDER[a.severity ?? 'baixa'] ?? 9) - (SEVERITY_ORDER[b.severity ?? 'baixa'] ?? 9) || (a.pricePerPax ?? Infinity) - (b.pricePerPax ?? Infinity),
  );
  const shown = sorted.slice(0, 5);
  const extra = sorted.length - shown.length;
  const text = ['✈️ RADAR AÉREO', ...shown.map((a) => `\n• ${a.title}\n${a.message}`), extra > 0 ? `\n+${extra} alerta(s) no painel.` : ''].join('\n');
  const error = await sendTelegram(env, text, doFetch);
  if (error) return { sent: 0, error };
  const ids = shown.map((a) => a.id);
  await db.prepare(`UPDATE alerts SET delivered_channels = 'painel,telegram' WHERE id IN (${ids.map(() => '?').join(',')})`).bind(...ids).run();
  return { sent: 1, error: null };
}
