import type { Cabin, SearchConfig } from '../config';
import type { Env } from '../env';

/**
 * Nível de evidência informado pelo adaptador.
 * - group_quoted: a fonte cotou o preço para a composição exata do grupo (ainda não é confirmação de compra).
 * - single_pax_cached: preço de 1 adulto, vindo de cache/histórico da fonte.
 * - single_pax_quoted: cotado agora para 1 passageiro (modo compra individual).
 * - airline_confirmed: preço e disponibilidade verificados junto à companhia para todo o grupo.
 *   Nenhuma fonte gratuita integrada hoje fornece esse nível.
 */
export type EvidenceLevel = 'group_quoted' | 'single_pax_quoted' | 'single_pax_cached' | 'airline_confirmed';

/** Como o total do grupo foi obtido. */
export type PriceBasis = 'group_total' | 'per_pax_extrapolated' | 'unknown_scope';

export type BagStatus = 'included' | 'not_included' | 'unknown';

export interface NormalizedOffer {
  origin: string;
  destination: string;
  departDate: string;
  airline: string | null;
  flightNumbers: string | null;
  departTime: string | null;
  arriveTime: string | null;
  durationMin: number | null;
  stops: number | null;
  cabin: Cabin;
  currency: string;
  priceTotal: number;
  pricePerPax: number;
  priceBasis: PriceBasis;
  feesStatus: 'included_per_source' | 'unknown';
  baggageCabin: BagStatus;
  baggageChecked: BagStatus;
  baggageNote: string | null;
  evidenceLevel: EvidenceLevel;
  evidenceNote: string;
  deepLink: string | null;
  sourceLink: string | null;
}

export interface SourceTask {
  source: string;
  /** Identifica unicamente a consulta (inclui todos os parâmetros que alteram o resultado). */
  key: string;
  label: string;
  /** Data mais próxima coberta pela consulta — usada para priorizar. */
  departDate: string;
  params: Record<string, string | number | boolean>;
  /** 0 = viagem do usuário (primeiro); 1 = medição em segundo plano. */
  priority?: number;
}

export interface FetchContext {
  env: Env;
  cfg: SearchConfig;
  now: Date;
  fetch: typeof fetch;
  /** Metadados persistidos da fonte (ex.: calibração). Pode ser alterado pelo adaptador. */
  meta: Record<string, unknown>;
  /** Registra consumo extra de cota (ex.: calibração). Retorna false se a cota não permitir. */
  reserveExtraCall: () => Promise<boolean>;
}

export interface FetchResult {
  offers: NormalizedOffer[];
  /** Observação para o painel (ex.: "12 resultados, 3 fora das datas"). */
  note?: string;
}

export class SourceError extends Error {
  constructor(
    message: string,
    public kind: 'auth' | 'rate_limit' | 'temporary' | 'bad_response' | 'config',
    public status?: number,
  ) {
    super(message);
  }
}

export interface SourceAdapter {
  id: string;
  name: string;
  /** Descrição curta para o painel, incluindo limitações. */
  description: string;
  /** Fonte de segundo plano (medição): fica fora de "Pesquisar agora", da cobertura e dos alertas. */
  background?: boolean;
  /** Intervalo mínimo imposto pelo próprio adaptador (independente da configuração). */
  hardMinIntervalMinutes: number;
  /** Verdadeiro se as credenciais necessárias estão presentes. */
  isConfigured(env: Env): boolean;
  /** Motivo pelo qual a fonte não pode atender a esta configuração (ou null). */
  unsupportedReason(cfg: SearchConfig): string | null;
  planTasks(cfg: SearchConfig, now: Date): SourceTask[];
  fetchTask(task: SourceTask, ctx: FetchContext): Promise<FetchResult>;
}
