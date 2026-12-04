import { isValidDate, isValidHHMM, localDate } from './time';

export type Cabin = 'economy' | 'premium_economy' | 'business' | 'first';
export const CABINS: Cabin[] = ['economy', 'premium_economy', 'business', 'first'];

export interface SourceSettings {
  enabled: boolean;
  /** Intervalo mínimo entre consultas iguais nesta fonte (também funciona como cache). */
  minIntervalMinutes: number;
  maxPerHour: number;
  maxPerDay: number;
  maxPerMonth: number;
  /** Tempo após o qual um preço desta fonte passa a ser DESATUALIZADO. */
  validityMinutes: number;
}

export interface SearchConfig {
  trip: {
    origin: string;
    alternativeOrigins: string[];
    destinations: string[];
    dates: string[];
    adults: number;
    children: number;
    infantsInSeat: number;
    infantsOnLap: number;
    cabin: Cabin;
    tripType: 'one_way';
    /** 'individual': consulta preço para 1 passageiro (compra um a um); 'group': para o grupo inteiro de uma vez. */
    searchMode: 'individual' | 'group';
    preferDirect: boolean;
    allowConnections: boolean;
    maxConnections: number;
    maxDurationMinutes: number | null;
    departureWindow: { start: string; end: string };
    allowRedEye: boolean;
    maxAirportTransferMinutes: number | null;
  };
  price: {
    idealPerPax: number;
    desiredPerPax: number;
    maxPerPax: number;
    maxTotal: number;
    currency: 'BRL';
    requireMandatoryFees: boolean;
  };
  baggage: {
    personalItem: boolean;
    cabinBag: boolean;
    checkedBag: boolean;
    checkedBagKg: number;
    acceptNoCheckedBag: boolean;
  };
  monitoring: {
    enabled: boolean;
    intervalMinutes: number;
    windowStart: string;
    windowEnd: string;
    maxTasksPerRun: number;
    sources: Record<string, SourceSettings>;
  };
  /** Rotas de medição (Fase 0): coletam preços só para medir a taxa de resultado; não geram alertas. */
  research: {
    enabled: boolean;
    /** Pares de códigos IATA de cidade ou aeroporto, no formato "SAO-SSA". */
    routes: string[];
    monthsAhead: number;
  };
  alerts: {
    priorityPerPax: number;
    desiredPerPax: number;
    opportunityPerPax: number;
    dropPercent: number;
    onConfirmed: boolean;
    onSourceDown: boolean;
    onStale: boolean;
    silenceMinutes: number;
    telegram: boolean;
    /** Notificações push nos aparelhos que tocaram em "Ativar notificações". */
    push: boolean;
    /** Avisa sempre que surgir um novo menor preço (qualquer valor), além das faixas fixas. */
    onNewLow: boolean;
    /** Melhora mínima, em R$ por pessoa, para um novo aviso de menor preço. */
    newLowMinImprovement: number;
  };
}

/** Sudeste e Centro-Oeste ↔ capitais do Nordeste: o corredor do público primário. Códigos de cidade (SAO, RIO, BHZ). */
export const DEFAULT_RESEARCH_ROUTES = ['SAO', 'RIO', 'BHZ', 'BSB'].flatMap((o) => ['SSA', 'REC', 'FOR', 'NAT', 'MCZ', 'JPA'].map((d) => `${o}-${d}`));

export const DEFAULT_CONFIG_NAME = 'Salvador → São Paulo — Novembro 2026';

/** Parâmetros iniciais. São gravados no banco na primeira execução e editados pelo painel. */
export function defaultConfig(): SearchConfig {
  return {
    trip: {
      origin: 'SSA',
      alternativeOrigins: [],
      destinations: ['GRU', 'CGH', 'VCP'],
      dates: ['2026-11-09', '2026-11-10', '2026-11-11', '2026-11-12'],
      adults: 4,
      children: 0,
      infantsInSeat: 0,
      infantsOnLap: 0,
      cabin: 'economy',
      tripType: 'one_way',
      searchMode: 'individual',
      preferDirect: true,
      allowConnections: true,
      maxConnections: 1,
      maxDurationMinutes: 480,
      departureWindow: { start: '00:00', end: '23:59' },
      allowRedEye: true,
      maxAirportTransferMinutes: null,
    },
    price: {
      idealPerPax: 500,
      desiredPerPax: 600,
      maxPerPax: 700,
      maxTotal: 2800,
      currency: 'BRL',
      requireMandatoryFees: true,
    },
    baggage: {
      personalItem: true,
      cabinBag: true,
      checkedBag: false,
      checkedBagKg: 23,
      acceptNoCheckedBag: true,
    },
    monitoring: {
      enabled: true,
      intervalMinutes: 5,
      windowStart: '00:00',
      windowEnd: '23:59',
      // 6 por rodada × 12 rodadas = 72 consultas por hora: cabem as 48 da medição de hora em hora e as de 3 h
      maxTasksPerRun: 6,
      sources: {
        travelpayouts: {
          enabled: true,
          minIntervalMinutes: 15,
          maxPerHour: 30,
          maxPerDay: 300,
          maxPerMonth: 5000,
          validityMinutes: 180,
        },
        serpapi: {
          enabled: true,
          minIntervalMinutes: 360,
          maxPerHour: 6,
          maxPerDay: 20,
          maxPerMonth: 200,
          validityMinutes: 720,
        },
        // ADR 0016: a cada 3 h (era 6 h). Quedas duram ~6 h (mediana medida em 03/12); com 6 h entre consultas,
        // as mais curtas ficavam invisíveis. 24 rotas × 3 meses × 8 por dia = 576/dia, longe do limite da
        // Travelpayouts (600 por minuto em /v3/prices_for_dates).
        pesquisa: {
          enabled: true,
          minIntervalMinutes: 180,
          maxPerHour: 30,
          maxPerDay: 600,
          maxPerMonth: 18000,
          validityMinutes: 1440,
        },
        // ADR 0016 passo 2 (pedido #9 aprovado em 04/12/2026): mês atual e próximo, de hora em hora.
        // 24 rotas × 2 meses × 24 por dia = 1.152/dia; a Travelpayouts permite 600 por minuto.
        'pesquisa-perto': {
          enabled: true,
          minIntervalMinutes: 60,
          maxPerHour: 60, // 48 por hora + folga para a rodada que atrasa
          maxPerDay: 1500,
          maxPerMonth: 45000,
          validityMinutes: 1440,
        },
      },
    },
    research: {
      enabled: true,
      routes: DEFAULT_RESEARCH_ROUTES.slice(),
      monthsAhead: 3,
    },
    alerts: {
      priorityPerPax: 500,
      desiredPerPax: 600,
      opportunityPerPax: 700,
      dropPercent: 8,
      onConfirmed: true,
      onSourceDown: true,
      onStale: true,
      silenceMinutes: 360,
      telegram: false,
      push: true,
      onNewLow: true,
      newLowMinImprovement: 10,
    },
  };
}

export class ConfigError extends Error {
  constructor(public errors: string[]) {
    super(errors.join('; '));
  }
}

const IATA = /^[A-Z]{3}$/;

function num(v: unknown, path: string, errors: string[], opts: { min?: number; max?: number; int?: boolean } = {}): number {
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
  if (typeof n !== 'number' || !Number.isFinite(n)) {
    errors.push(`${path}: número inválido`);
    return 0;
  }
  if (opts.int && !Number.isInteger(n)) errors.push(`${path}: deve ser inteiro`);
  if (opts.min !== undefined && n < opts.min) errors.push(`${path}: mínimo ${opts.min}`);
  if (opts.max !== undefined && n > opts.max) errors.push(`${path}: máximo ${opts.max}`);
  return n;
}

function bool(v: unknown, fallback: boolean): boolean {
  return typeof v === 'boolean' ? v : fallback;
}

function codes(v: unknown, path: string, errors: string[]): string[] {
  const arr = Array.isArray(v) ? v : typeof v === 'string' ? v.split(/[\s,;]+/) : [];
  const out: string[] = [];
  for (const raw of arr) {
    const c = String(raw).trim().toUpperCase();
    if (!c) continue;
    if (!IATA.test(c)) errors.push(`${path}: "${c}" não é um código IATA de 3 letras`);
    else if (!out.includes(c)) out.push(c);
  }
  return out;
}

/**
 * Valida e normaliza uma configuração vinda do painel. Campos ausentes recebem o valor padrão.
 * `opts.now` permite rejeitar datas passadas no momento do salvamento.
 */
export function validateConfig(input: unknown, opts: { now?: Date; rejectPastDates?: boolean } = {}): SearchConfig {
  const d = defaultConfig();
  const src = (input ?? {}) as Partial<Record<keyof SearchConfig, any>>;
  const t = src.trip ?? {};
  const p = src.price ?? {};
  const b = src.baggage ?? {};
  const m = src.monitoring ?? {};
  const a = src.alerts ?? {};
  const errors: string[] = [];

  const origin = codes([t.origin ?? d.trip.origin], 'Origem', errors)[0] ?? '';
  if (!origin) errors.push('Origem: obrigatória');
  const alternativeOrigins = codes(t.alternativeOrigins ?? [], 'Aeroportos alternativos', errors).filter((c) => c !== origin);
  const destinations = codes(t.destinations ?? d.trip.destinations, 'Destinos', errors).filter((c) => c !== origin);
  if (destinations.length === 0) errors.push('Destinos: informe ao menos um aeroporto');
  if (destinations.length > 8) errors.push('Destinos: máximo de 8 aeroportos');

  const rawDates: unknown[] = Array.isArray(t.dates) ? t.dates : d.trip.dates;
  const dates: string[] = [];
  const today = localDate(opts.now ?? new Date());
  for (const raw of rawDates) {
    const s = String(raw).trim();
    if (!isValidDate(s)) {
      errors.push(`Datas: "${s}" inválida (use AAAA-MM-DD)`);
      continue;
    }
    if (opts.rejectPastDates && s < today) {
      errors.push(`Datas: ${s} já passou`);
      continue;
    }
    if (!dates.includes(s)) dates.push(s);
  }
  dates.sort();
  if (dates.length === 0) errors.push('Datas: informe ao menos uma data');
  if (dates.length > 14) errors.push('Datas: máximo de 14 datas');

  const adults = num(t.adults ?? d.trip.adults, 'Adultos', errors, { min: 1, max: 9, int: true });
  const children = num(t.children ?? 0, 'Crianças', errors, { min: 0, max: 8, int: true });
  const infantsInSeat = num(t.infantsInSeat ?? 0, 'Bebês com assento', errors, { min: 0, max: 4, int: true });
  const infantsOnLap = num(t.infantsOnLap ?? 0, 'Bebês no colo', errors, { min: 0, max: 4, int: true });
  if (adults + children + infantsInSeat + infantsOnLap > 9) errors.push('Passageiros: máximo de 9 no total');
  if (infantsOnLap > adults) errors.push('Bebês no colo: no máximo um por adulto');

  const cabin = (CABINS as string[]).includes(t.cabin) ? (t.cabin as Cabin) : d.trip.cabin;
  if (t.tripType && t.tripType !== 'one_way') errors.push('Tipo de viagem: apenas "somente ida" é suportado pelas fontes integradas');

  const allowConnections = bool(t.allowConnections, d.trip.allowConnections);
  const maxConnections = allowConnections ? num(t.maxConnections ?? d.trip.maxConnections, 'Máx. conexões', errors, { min: 0, max: 3, int: true }) : 0;
  const maxDurationMinutes =
    t.maxDurationMinutes === null || t.maxDurationMinutes === '' || t.maxDurationMinutes === undefined
      ? t.maxDurationMinutes === undefined ? d.trip.maxDurationMinutes : null
      : num(t.maxDurationMinutes, 'Duração máxima', errors, { min: 60, max: 3000, int: true });
  const dw = t.departureWindow ?? d.trip.departureWindow;
  for (const [k, v] of [['início', dw.start], ['fim', dw.end]] as const) {
    if (!isValidHHMM(String(v))) errors.push(`Faixa de horário (${k}): use HH:MM`);
  }
  const transfer =
    t.maxAirportTransferMinutes === null || t.maxAirportTransferMinutes === '' || t.maxAirportTransferMinutes === undefined
      ? null
      : num(t.maxAirportTransferMinutes, 'Deslocamento entre aeroportos', errors, { min: 0, max: 600, int: true });

  const idealPerPax = num(p.idealPerPax ?? d.price.idealPerPax, 'Preço ideal', errors, { min: 1 });
  const desiredPerPax = num(p.desiredPerPax ?? d.price.desiredPerPax, 'Preço desejado', errors, { min: 1 });
  const maxPerPax = num(p.maxPerPax ?? d.price.maxPerPax, 'Preço máximo', errors, { min: 1 });
  const maxTotal = num(p.maxTotal ?? d.price.maxTotal, 'Orçamento total', errors, { min: 1 });
  if (idealPerPax > desiredPerPax || desiredPerPax > maxPerPax) errors.push('Preços: use ideal ≤ desejado ≤ máximo');

  const r = (src as any).research ?? {};
  const researchRoutes: string[] = [];
  for (const raw of Array.isArray(r.routes) ? r.routes : typeof r.routes === 'string' ? r.routes.split(/[\s,;]+/) : d.research.routes) {
    const route = String(raw).trim().toUpperCase();
    if (!route) continue;
    if (!/^[A-Z]{3}-[A-Z]{3}$/.test(route)) errors.push(`Rotas de medição: "${route}" deve ser como SAO-SSA`);
    else if (!researchRoutes.includes(route)) researchRoutes.push(route);
  }
  if (researchRoutes.length > 40) errors.push('Rotas de medição: máximo de 40');

  const monitoringSources: Record<string, SourceSettings> = {};
  const ms = m.sources ?? {};
  for (const [id, def] of Object.entries(d.monitoring.sources)) {
    const s = ms[id] ?? {};
    monitoringSources[id] = {
      enabled: bool(s.enabled, def.enabled),
      minIntervalMinutes: num(s.minIntervalMinutes ?? def.minIntervalMinutes, `${id}: intervalo mínimo`, errors, { min: 5, max: 10080, int: true }),
      maxPerHour: num(s.maxPerHour ?? def.maxPerHour, `${id}: limite por hora`, errors, { min: 0, max: 10000, int: true }),
      maxPerDay: num(s.maxPerDay ?? def.maxPerDay, `${id}: limite por dia`, errors, { min: 0, max: 100000, int: true }),
      maxPerMonth: num(s.maxPerMonth ?? def.maxPerMonth, `${id}: limite por mês`, errors, { min: 0, max: 1000000, int: true }),
      validityMinutes: num(s.validityMinutes ?? def.validityMinutes, `${id}: validade`, errors, { min: 5, max: 10080, int: true }),
    };
  }

  const windowStart = String(m.windowStart ?? d.monitoring.windowStart);
  const windowEnd = String(m.windowEnd ?? d.monitoring.windowEnd);
  if (!isValidHHMM(windowStart) || !isValidHHMM(windowEnd)) errors.push('Horário de monitoramento: use HH:MM');

  const cfg: SearchConfig = {
    trip: {
      origin,
      alternativeOrigins,
      destinations,
      dates,
      adults,
      children,
      infantsInSeat,
      infantsOnLap,
      cabin,
      tripType: 'one_way',
      searchMode: t.searchMode === 'group' ? 'group' : t.searchMode === 'individual' ? 'individual' : d.trip.searchMode,
      preferDirect: bool(t.preferDirect, d.trip.preferDirect),
      allowConnections,
      maxConnections,
      maxDurationMinutes,
      departureWindow: { start: String(dw.start), end: String(dw.end) },
      allowRedEye: bool(t.allowRedEye, d.trip.allowRedEye),
      maxAirportTransferMinutes: transfer,
    },
    price: {
      idealPerPax,
      desiredPerPax,
      maxPerPax,
      maxTotal,
      currency: 'BRL',
      requireMandatoryFees: bool(p.requireMandatoryFees, d.price.requireMandatoryFees),
    },
    baggage: {
      personalItem: bool(b.personalItem, d.baggage.personalItem),
      cabinBag: bool(b.cabinBag, d.baggage.cabinBag),
      checkedBag: bool(b.checkedBag, d.baggage.checkedBag),
      checkedBagKg: num(b.checkedBagKg ?? d.baggage.checkedBagKg, 'Peso da bagagem', errors, { min: 0, max: 64 }),
      acceptNoCheckedBag: bool(b.acceptNoCheckedBag, d.baggage.acceptNoCheckedBag),
    },
    monitoring: {
      enabled: bool(m.enabled, d.monitoring.enabled),
      intervalMinutes: num(m.intervalMinutes ?? d.monitoring.intervalMinutes, 'Intervalo', errors, { min: 5, max: 1440, int: true }),
      windowStart,
      windowEnd,
      maxTasksPerRun: num(m.maxTasksPerRun ?? d.monitoring.maxTasksPerRun, 'Consultas por execução', errors, { min: 1, max: 6, int: true }),
      sources: monitoringSources,
    },
    research: {
      enabled: bool(r.enabled, d.research.enabled),
      routes: researchRoutes,
      monthsAhead: num(r.monthsAhead ?? d.research.monthsAhead, 'Meses à frente na medição', errors, { min: 1, max: 6, int: true }),
    },
    alerts: {
      priorityPerPax: num(a.priorityPerPax ?? idealPerPax, 'Alerta prioritário', errors, { min: 0 }),
      desiredPerPax: num(a.desiredPerPax ?? desiredPerPax, 'Alerta desejado', errors, { min: 0 }),
      opportunityPerPax: num(a.opportunityPerPax ?? maxPerPax, 'Alerta de oportunidade', errors, { min: 0 }),
      dropPercent: num(a.dropPercent ?? d.alerts.dropPercent, 'Queda relevante (%)', errors, { min: 1, max: 90 }),
      onConfirmed: bool(a.onConfirmed, d.alerts.onConfirmed),
      onSourceDown: bool(a.onSourceDown, d.alerts.onSourceDown),
      onStale: bool(a.onStale, d.alerts.onStale),
      silenceMinutes: num(a.silenceMinutes ?? d.alerts.silenceMinutes, 'Silêncio entre alertas', errors, { min: 0, max: 10080, int: true }),
      telegram: bool(a.telegram, d.alerts.telegram),
      push: bool(a.push, d.alerts.push),
      onNewLow: bool(a.onNewLow, d.alerts.onNewLow),
      newLowMinImprovement: num(a.newLowMinImprovement ?? d.alerts.newLowMinImprovement, 'Melhora mínima do novo menor preço', errors, { min: 0, max: 10000 }),
    },
  };

  if (errors.length) throw new ConfigError(errors);
  return cfg;
}

/** Passageiros que ocupam assento (bebê de colo não ocupa e normalmente paga tarifa diferente). */
export function payingPax(cfg: SearchConfig): number {
  return cfg.trip.adults + cfg.trip.children + cfg.trip.infantsInSeat;
}

/** Identifica a composição do grupo. Preços só são comparáveis com a mesma assinatura. */
export function paxSignature(cfg: SearchConfig): string {
  const t = cfg.trip;
  return `${t.adults}A${t.children}C${t.infantsInSeat}S${t.infantsOnLap}L`;
}

export function allOrigins(cfg: SearchConfig): string[] {
  return [cfg.trip.origin, ...cfg.trip.alternativeOrigins];
}

/** Datas configuradas que ainda não passaram. */
export function upcomingDates(cfg: SearchConfig, now: Date): string[] {
  const today = localDate(now);
  return cfg.trip.dates.filter((d) => d >= today);
}
