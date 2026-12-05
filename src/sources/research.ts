import { fetchJson } from '../http';
import { reserveCall } from '../db';
import { AEROPORTOS_DA_CIDADE } from '../places';
import { localDate } from '../time';
import { SourceError, type SourceAdapter, type SourceTask } from './types';

const ENDPOINT = 'https://api.travelpayouts.com/aviasales/v3/prices_for_dates';

/** Meses (AAAA-MM) a partir do mês atual. */
export function researchMonths(now: Date, monthsAhead: number): string[] {
  const [y, m] = localDate(now).split('-').map(Number);
  return Array.from({ length: monthsAhead }, (_, i) => {
    const total = m - 1 + i;
    return `${y + Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`;
  });
}

/**
 * Rotas de medição da Fase 0 (Travelpayouts Data API, grátis).
 * Não gera ofertas nem alertas: grava o menor preço por pessoa de cada data de partida,
 * apenas quando ele muda, para calcular a taxa de resultado e a duração das quedas.
 */
export const research: SourceAdapter = {
  id: 'pesquisa',
  name: 'Medição de rotas (Fase 0)',
  description:
    'Coleta o menor preço por data em rotas Sudeste/Centro-Oeste ↔ Nordeste para medir com que frequência o preço cai depois que alguém começa a acompanhar. Não gera alertas.',
  background: true,
  hardMinIntervalMinutes: 60,

  isConfigured(env) {
    return Boolean(env.TRAVELPAYOUTS_TOKEN);
  },

  unsupportedReason(cfg) {
    if (!cfg.research.enabled) return 'Medição desligada nas configurações.';
    if (cfg.research.routes.length === 0) return 'Nenhuma rota de medição configurada.';
    return null;
  },

  planTasks(cfg, now) {
    if (!cfg.research.enabled) return [];
    // ADR 0016 passo 2: com a medição de hora em hora ligada, o mês atual e o próximo ficam com ela
    const perto = cfg.monitoring.sources['pesquisa-perto']?.enabled ? MESES_PERTO : 0;
    const months = researchMonths(now, cfg.research.monthsAhead).slice(perto);
    const tasks: SourceTask[] = [];
    for (const route of cfg.research.routes) {
      const [origin, destination] = route.split('-');
      for (const month of months) {
        tasks.push({
          source: 'pesquisa',
          key: `rs|${route}|${month}`,
          label: `medição ${route} ${month}`,
          departDate: `${month}-01`,
          params: { origin, destination, month },
          priority: 1,
        });
      }
    }
    return tasks;
  },

  async fetchTask(task, ctx) {
    const { origin, destination, month } = task.params as { origin: string; destination: string; month: string };
    const qs = new URLSearchParams({
      origin,
      destination,
      departure_at: month,
      one_way: 'true',
      currency: 'brl',
      market: 'br',
      sorting: 'price',
      unique: 'false',
      limit: '1000',
      page: '1',
    });
    const body = await fetchJson(ctx.fetch, `${ENDPOINT}?${qs}`, {
      headers: { 'X-Access-Token': ctx.env.TRAVELPAYOUTS_TOKEN ?? '', Accept: 'application/json' },
    });
    const mins = minPriceByDate(body, localDate(ctx.now));
    const written = await recordObservations(ctx.env.DB, `${origin}-${destination}`, origin, destination, mins, ctx.now);
    // ADR 0020, alavanca B: na mesma tarefa (mesmo horário), cada aeroporto da cidade; falha aqui não derruba a medição
    let extra = '';
    if (ctx.env.MEDICAO_AEROPORTOS === '1' && mins.size && naGradeDe3h(ctx.now) && legsDaRota(origin, destination).length) {
      try {
        extra = ` ${await coletarAeroportos(ctx, task.source, `${origin}-${destination}`, origin, destination, month, mins)}`;
      } catch (e) {
        // limite de uso ou credencial: sobe para o agendador pausar a fonte; o resto fica só na nota
        if (e instanceof SourceError && (e.kind === 'rate_limit' || e.kind === 'auth' || e.kind === 'config')) throw e;
        extra = ` aeroportos: falhou (${String((e as Error).message).slice(0, 80)})`;
      }
    }
    return { offers: [], note: `${mins.size} datas com preço; ${written} mudança(s) gravada(s).${extra}` };
  },
};

/** Quantos meses (a partir do atual) a medição de hora em hora cobre: o atual e o próximo (datas a menos de ~30 dias). */
export const MESES_PERTO = 2;

/**
 * ADR 0016, passo 2 (aprovado pelo CEO em 04/12/2026, pedido #9): as mesmas rotas, só no mês atual e no próximo,
 * de hora em hora, para ver as quedas curtas perto da partida. Mesmo código e mesma tabela da medição de 3 h.
 */
export const researchNear: SourceAdapter = {
  ...research,
  id: 'pesquisa-perto',
  name: 'Medição das datas próximas (Fase 0)',
  description: 'As mesmas rotas da medição, só no mês atual e no próximo, a cada hora (datas a menos de ~30 dias). Não gera alertas.',
  hardMinIntervalMinutes: 60,
  planTasks(cfg, now) {
    if (!cfg.research.enabled) return [];
    const months = researchMonths(now, cfg.research.monthsAhead).slice(0, MESES_PERTO);
    const tasks: SourceTask[] = [];
    for (const route of cfg.research.routes) {
      const [origin, destination] = route.split('-');
      for (const month of months) {
        tasks.push({ source: 'pesquisa-perto', key: `rp|${route}|${month}`, label: `medição perto ${route} ${month}`, departDate: `${month}-01`, params: { origin, destination, month }, priority: 1 });
      }
    }
    return tasks;
  },
};

/** Menor preço por data de partida (só datas de hoje em diante). */
export function minPriceByDate(body: any, today: string): Map<string, number> {
  if (!body || body.success === false || !Array.isArray(body.data)) {
    throw new SourceError('formato de resposta inesperado na medição', 'bad_response');
  }
  const out = new Map<string, number>();
  for (const row of body.data) {
    const price = Number(row?.price);
    const date = typeof row?.departure_at === 'string' ? row.departure_at.slice(0, 10) : '';
    if (!Number.isFinite(price) || price <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date < today) continue;
    const cur = out.get(date);
    if (cur === undefined || price < cur) out.set(date, price);
  }
  return out;
}

/** Grava um ponto só quando o menor preço da data muda (ou é a primeira observação). */
export async function recordObservations(
  db: D1Database,
  routeKey: string,
  origin: string,
  destination: string,
  mins: Map<string, number>,
  now: Date,
): Promise<number> {
  if (mins.size === 0) return 0;
  const { results } = await db
    .prepare(
      `SELECT o.depart_date, o.price_per_pax FROM research_observations o
       JOIN (SELECT depart_date, MAX(observed_at) AS last FROM research_observations WHERE route_key = ? GROUP BY depart_date) l
         ON l.depart_date = o.depart_date AND l.last = o.observed_at
       WHERE o.route_key = ?`,
    )
    .bind(routeKey, routeKey)
    .all<{ depart_date: string; price_per_pax: number }>();
  const last = new Map(results.map((r) => [r.depart_date, r.price_per_pax]));
  const ts = now.toISOString();
  const stmts: D1PreparedStatement[] = [];
  for (const [date, price] of mins) {
    const prev = last.get(date);
    if (prev !== undefined && Math.abs(prev - price) < 0.01) continue;
    stmts.push(
      db
        .prepare('INSERT INTO research_observations (route_key, origin, destination, depart_date, observed_at, price_per_pax, currency) VALUES (?,?,?,?,?,?,?)')
        .bind(routeKey, origin, destination, date, ts, price, 'BRL'),
    );
  }
  for (let i = 0; i < stmts.length; i += 80) await db.batch(stmts.slice(i, i + 80));
  return stmts.length;
}

/** Pares de aeroportos de uma rota com código de cidade (SAO-SSA → GRU-SSA, CGH-SSA, VCP-SSA). Vazio se não há cidade. */
export function legsDaRota(origin: string, destination: string): string[] {
  const os = AEROPORTOS_DA_CIDADE[origin] ?? [origin];
  const ds = AEROPORTOS_DA_CIDADE[destination] ?? [destination];
  if (os.length === 1 && ds.length === 1 && os[0] === origin && ds[0] === destination) return [];
  return os.flatMap((o) => ds.map((d) => `${o}-${d}`));
}

/**
 * Cota própria das chamadas por aeroporto: não disputa com a medição por cidade (que é a régua da Fase 0).
 * Pico na hora da grade: ~54 tarefas de cidade × até 3 aeroportos ≈ 160.
 */
export const AEROPORTOS_FONTE = 'pesquisa-aeroportos';
export const AEROPORTOS_LIMITES = { enabled: true, minIntervalMinutes: 0, maxPerHour: 200, maxPerDay: 1600, maxPerMonth: 50000, validityMinutes: 180 };

/** Só na grade da medição antiga (de 3 em 3 h): a de hora em hora não multiplica as chamadas por aeroporto. */
export const naGradeDe3h = (now: Date) => now.getUTCHours() % 3 === 0;

/**
 * Consulta cada par de aeroportos do mês e grava, numa linha só, a foto do horário: a resposta da cidade e a de
 * cada aeroporto (null se não respondeu ou veio vazio). Cada chamada conta na cota própria (pesquisa-aeroportos); limite de uso
 * ou credencial recusada param a coleta e sobem para o agendador (que pausa a fonte).
 */
async function coletarAeroportos(ctx: Parameters<SourceAdapter['fetchTask']>[1], fonte: string, routeKey: string, origin: string, destination: string, month: string, cidade: Map<string, number>): Promise<string> {
  const hoje = localDate(ctx.now);
  const legs = legsDaRota(origin, destination);
  const aeroportos: Record<string, Record<string, number> | null> = {};
  let ok = 0;
  try {
    for (const leg of legs) {
      aeroportos[leg] = null;
      // sem cota para esta chamada: fica sem resposta neste horário (a medição por cidade não é afetada)
      if (await reserveCall(ctx.env.DB, AEROPORTOS_FONTE, AEROPORTOS_LIMITES, ctx.now)) continue;
      const [o, d] = leg.split('-');
      try {
        const qs = new URLSearchParams({ origin: o, destination: d, departure_at: month, one_way: 'true', currency: 'brl', market: 'br', sorting: 'price', unique: 'false', limit: '1000', page: '1' });
        const mins = minPriceByDate(await fetchJson(ctx.fetch, `${ENDPOINT}?${qs}`, { headers: { 'X-Access-Token': ctx.env.TRAVELPAYOUTS_TOKEN ?? '', Accept: 'application/json' } }), hoje);
        if (mins.size) {
          aeroportos[leg] = Object.fromEntries(mins);
          ok++;
        }
      } catch (e) {
        if (e instanceof SourceError && (e.kind === 'rate_limit' || e.kind === 'auth' || e.kind === 'config')) throw e;
        // falha temporária deste aeroporto: null neste horário
      }
    }
  } finally {
    // a foto do horário é gravada mesmo se a coleta parou no meio (o que não respondeu fica null)
    // (se a gravação falhar, o erro da coleta, como um limite de uso, continua sendo o que sobe)
    await ctx.env.DB.prepare('INSERT OR REPLACE INTO research_airport_slots (route_key, month, observed_at, fonte, cidade, aeroportos) VALUES (?,?,?,?,?,?)')
      .bind(routeKey, month, ctx.now.toISOString(), fonte, JSON.stringify(Object.fromEntries(cidade)), JSON.stringify(aeroportos))
      .run()
      .catch(() => undefined);
  }
  return `aeroportos: ${ok} de ${legs.length} com preço.`;
}
