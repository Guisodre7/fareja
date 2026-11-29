/**
 * Métricas da Fase 0, calculadas a partir de research_observations (pontos de mudança de preço).
 *
 * Taxa de resultado: simula alguém começando a acompanhar uma rota e data em cada dia observado.
 * Há "resultado" se, depois disso e antes da partida, o menor preço caiu pelo menos X%.
 * Janelas fechadas (partida já passou) dão o número definitivo; abertas são parciais.
 */

export interface Point {
  t: string;
  price: number;
}

export interface Series {
  routeKey: string;
  departDate: string;
  points: Point[];
}

export interface Rate {
  activations: number;
  results: number;
  rate: number | null;
}

const DAY = 86_400_000;

export function resultRate(series: Series[], now: Date, thresholdPct: number): { closed: Rate; open: Rate } {
  const closed = { activations: 0, results: 0 };
  const open = { activations: 0, results: 0 };
  const nowMs = now.getTime();
  const today = now.toISOString().slice(0, 10);
  const factor = 1 - thresholdPct / 100;

  for (const s of series) {
    if (s.points.length === 0) continue;
    const departMs = Date.parse(`${s.departDate}T00:00:00Z`);
    const bucket = s.departDate <= today ? closed : open;
    const firstDay = Date.parse(`${s.points[0].t.slice(0, 10)}T12:00:00Z`);
    for (let act = firstDay; act < departMs && act <= nowMs; act += DAY) {
      let base: number | null = null;
      for (const p of s.points) {
        if (Date.parse(p.t) <= act) base = p.price;
        else break;
      }
      if (base === null) continue;
      bucket.activations++;
      const target = base * factor;
      const hit = s.points.some((p) => {
        const tp = Date.parse(p.t);
        return tp > act && tp < departMs && tp <= nowMs && p.price <= target;
      });
      if (hit) bucket.results++;
    }
  }
  const rate = (b: { activations: number; results: number }): Rate => ({ ...b, rate: b.activations ? b.results / b.activations : null });
  return { closed: rate(closed), open: rate(open) };
}

/** Quanto tempo um preço que acabou de cair ficou disponível antes de mudar de novo (em horas). */
export function dropDurations(series: Series[], now: Date): { finished: number[]; ongoing: number } {
  const finished: number[] = [];
  let ongoing = 0;
  for (const s of series) {
    const departMs = Date.parse(`${s.departDate}T00:00:00Z`);
    for (let i = 1; i < s.points.length; i++) {
      if (s.points[i].price >= s.points[i - 1].price) continue;
      const start = Date.parse(s.points[i].t);
      const next = s.points.at(i + 1);
      if (next) finished.push((Date.parse(next.t) - start) / 3_600_000);
      else if (departMs <= now.getTime()) finished.push((departMs - start) / 3_600_000);
      else ongoing++;
    }
  }
  return { finished, ongoing };
}

export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const v = [...values].sort((a, b) => a - b);
  const mid = Math.floor(v.length / 2);
  return v.length % 2 ? v.at(mid)! : (v.at(mid - 1)! + v.at(mid)!) / 2;
}

/** Lê as séries dos últimos `days` dias, agrupadas por rota e data de partida. */
export async function loadSeries(db: D1Database, now: Date, days = 120): Promise<{ series: Series[]; observations: number; since: string | null }> {
  const since = new Date(now.getTime() - days * DAY).toISOString();
  const { results } = await db
    .prepare(
      `SELECT route_key, depart_date, observed_at, price_per_pax FROM research_observations
       WHERE observed_at >= ? ORDER BY route_key, depart_date, observed_at LIMIT 50000`,
    )
    .bind(since)
    .all<{ route_key: string; depart_date: string; observed_at: string; price_per_pax: number }>();
  const map = new Map<string, Series>();
  for (const r of results) {
    const k = `${r.route_key}|${r.depart_date}`;
    let s = map.get(k);
    if (!s) map.set(k, (s = { routeKey: r.route_key, departDate: r.depart_date, points: [] }));
    s.points.push({ t: r.observed_at, price: r.price_per_pax });
  }
  return { series: [...map.values()], observations: results.length, since: results.at(0)?.observed_at ?? null };
}

export interface Phase0Metrics {
  thresholds: { pct: number; closed: Rate; open: Rate }[];
  drops: { count: number; medianHours: number | null; ongoing: number };
  series: number;
  observations: number;
  since: string | null;
  clicks: { total: number; last30d: number };
  waitlist: number;
}

export async function phase0Metrics(db: D1Database, now: Date): Promise<Phase0Metrics> {
  const { series, observations, since } = await loadSeries(db, now);
  const thresholds = [5, 10].map((pct) => ({ pct, ...resultRate(series, now, pct) }));
  const d = dropDurations(series, now);
  const c = await db
    .prepare('SELECT COUNT(*) AS total, SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END) AS recent FROM offer_clicks')
    .bind(new Date(now.getTime() - 30 * DAY).toISOString())
    .first<{ total: number; recent: number | null }>();
  return {
    thresholds,
    drops: { count: d.finished.length, medianHours: median(d.finished), ongoing: d.ongoing },
    series: series.length,
    observations,
    since,
    clicks: { total: c?.total ?? 0, last30d: c?.recent ?? 0 },
    waitlist: (await db.prepare('SELECT COUNT(*) AS n FROM waitlist').first<{ n: number }>())?.n ?? 0,
  };
}
