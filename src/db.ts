import { DEFAULT_CONFIG_NAME, defaultConfig, validateConfig, type SearchConfig, type SourceSettings } from './config';
import { usageWindows } from './time';
import { ADAPTERS } from './sources';

export interface ConfigRow {
  id: number;
  name: string;
  cfg: SearchConfig;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

function toConfigRow(r: any): ConfigRow {
  return {
    id: r.id,
    name: r.name,
    // validação "tolerante": datas passadas continuam aceitas na leitura
    cfg: validateConfig(JSON.parse(r.data)),
    isActive: r.is_active === 1,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

/** Cria a configuração inicial e as linhas das fontes, se ainda não existirem. Idempotente. */
export async function ensureSeed(db: D1Database, now: Date): Promise<void> {
  const ts = now.toISOString();
  const stmts = ADAPTERS.map((a) => db.prepare('INSERT OR IGNORE INTO sources (id, name) VALUES (?, ?)').bind(a.id, a.name));
  stmts.push(db.prepare(`INSERT OR IGNORE INTO app_state (key, value) VALUES ('lock', '{"until":"1970-01-01T00:00:00.000Z"}')`));
  // mesma definição de migrations/0002_push.sql — garante a tabela mesmo se a migration não foi aplicada
  stmts.push(
    db.prepare(
      `CREATE TABLE IF NOT EXISTS push_subscriptions (id INTEGER PRIMARY KEY AUTOINCREMENT, endpoint TEXT NOT NULL UNIQUE, p256dh TEXT NOT NULL,
       auth TEXT NOT NULL, user_agent TEXT, created_at TEXT NOT NULL, last_success_at TEXT, last_error TEXT)`,
    ),
  );
  // mesmas definições de migrations/0003_research_clicks.sql
  stmts.push(
    db.prepare(
      `CREATE TABLE IF NOT EXISTS research_observations (id INTEGER PRIMARY KEY AUTOINCREMENT, route_key TEXT NOT NULL, origin TEXT NOT NULL,
       destination TEXT NOT NULL, depart_date TEXT NOT NULL, observed_at TEXT NOT NULL, price_per_pax REAL NOT NULL, currency TEXT NOT NULL)`,
    ),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_research_series ON research_observations(route_key, depart_date, observed_at)'),
    db.prepare(
      `CREATE TABLE IF NOT EXISTS offer_clicks (id INTEGER PRIMARY KEY AUTOINCREMENT, offer_id INTEGER NOT NULL, offer_key TEXT NOT NULL,
       source TEXT NOT NULL, sub_id TEXT, from_page TEXT NOT NULL, created_at TEXT NOT NULL)`,
    ),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_offer_clicks_created ON offer_clicks(created_at)'),
    // mesma definição de migrations/0004_waitlist.sql
    db.prepare('CREATE TABLE IF NOT EXISTS waitlist (id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT NOT NULL UNIQUE, route TEXT, created_at TEXT NOT NULL)'),
  );
  await db.batch(stmts);
  const existing = await db.prepare('SELECT id FROM configs LIMIT 1').first();
  if (existing) return;
  const cfg = defaultConfig();
  const res = await db
    .prepare('INSERT INTO configs (name, data, is_active, created_at, updated_at) VALUES (?, ?, 1, ?, ?)')
    .bind(DEFAULT_CONFIG_NAME, JSON.stringify(cfg), ts, ts)
    .run();
  const id = Number(res.meta.last_row_id);
  await db.batch([versionStmt(db, id, DEFAULT_CONFIG_NAME, cfg, 'configuração inicial', ts), ...targetStmts(db, id, cfg)]);
}

function versionStmt(db: D1Database, id: number, name: string, cfg: SearchConfig, reason: string, ts: string) {
  return db.prepare('INSERT INTO config_versions (config_id, name, data, reason, created_at) VALUES (?, ?, ?, ?, ?)').bind(id, name, JSON.stringify(cfg), reason, ts);
}

function targetStmts(db: D1Database, id: number, cfg: SearchConfig) {
  const s = [db.prepare('DELETE FROM config_targets WHERE config_id = ?').bind(id)];
  const ins = (kind: string, value: string) => db.prepare('INSERT OR IGNORE INTO config_targets (config_id, kind, value) VALUES (?, ?, ?)').bind(id, kind, value);
  for (const d of cfg.trip.dates) s.push(ins('date', d));
  for (const o of [cfg.trip.origin, ...cfg.trip.alternativeOrigins]) s.push(ins('origin', o));
  for (const d of cfg.trip.destinations) s.push(ins('destination', d));
  return s;
}

export async function getActiveConfig(db: D1Database): Promise<ConfigRow | null> {
  const r = await db.prepare('SELECT * FROM configs WHERE is_active = 1 ORDER BY id LIMIT 1').first();
  return r ? toConfigRow(r) : null;
}

export async function getConfig(db: D1Database, id: number): Promise<ConfigRow | null> {
  const r = await db.prepare('SELECT * FROM configs WHERE id = ?').bind(id).first();
  return r ? toConfigRow(r) : null;
}

export async function listConfigs(db: D1Database): Promise<Omit<ConfigRow, 'cfg'>[]> {
  const { results } = await db.prepare('SELECT id, name, is_active, created_at, updated_at FROM configs ORDER BY id').all<any>();
  return results.map((r) => ({ id: r.id, name: r.name, isActive: r.is_active === 1, createdAt: r.created_at, updatedAt: r.updated_at }));
}

export async function saveConfig(db: D1Database, id: number, name: string, cfg: SearchConfig, reason: string, now: Date): Promise<void> {
  const ts = now.toISOString();
  const cleanName = name.trim().slice(0, 120) || 'Sem nome';
  await db.batch([
    db.prepare('UPDATE configs SET name = ?, data = ?, updated_at = ? WHERE id = ?').bind(cleanName, JSON.stringify(cfg), ts, id),
    versionStmt(db, id, cleanName, cfg, reason, ts),
    ...targetStmts(db, id, cfg),
  ]);
}

export async function createConfig(db: D1Database, name: string, cfg: SearchConfig, now: Date, reason = 'criada'): Promise<number> {
  const ts = now.toISOString();
  const res = await db
    .prepare('INSERT INTO configs (name, data, is_active, created_at, updated_at) VALUES (?, ?, 0, ?, ?)')
    .bind(name.trim().slice(0, 120) || 'Sem nome', JSON.stringify(cfg), ts, ts)
    .run();
  const id = Number(res.meta.last_row_id);
  await db.batch([versionStmt(db, id, name, cfg, reason, ts), ...targetStmts(db, id, cfg)]);
  return id;
}

export async function activateConfig(db: D1Database, id: number): Promise<void> {
  await db.batch([db.prepare('UPDATE configs SET is_active = 0 WHERE is_active = 1'), db.prepare('UPDATE configs SET is_active = 1 WHERE id = ?').bind(id)]);
}

export async function listVersions(db: D1Database, configId: number) {
  const { results } = await db
    .prepare('SELECT id, name, reason, created_at FROM config_versions WHERE config_id = ? ORDER BY id DESC LIMIT 30')
    .bind(configId)
    .all();
  return results;
}

export async function getVersion(db: D1Database, configId: number, versionId: number): Promise<{ name: string; cfg: SearchConfig } | null> {
  const r = await db.prepare('SELECT name, data FROM config_versions WHERE config_id = ? AND id = ?').bind(configId, versionId).first<any>();
  return r ? { name: r.name, cfg: validateConfig(JSON.parse(r.data)) } : null;
}

export async function getTargets(db: D1Database, configId: number) {
  const { results } = await db.prepare('SELECT kind, value FROM config_targets WHERE config_id = ? ORDER BY kind, value').bind(configId).all();
  return results;
}

// ---------- estado geral / trava ----------

export async function getState(db: D1Database, key: string): Promise<string | null> {
  const r = await db.prepare('SELECT value FROM app_state WHERE key = ?').bind(key).first<{ value: string }>();
  return r?.value ?? null;
}

export async function setState(db: D1Database, key: string, value: string): Promise<void> {
  await db.prepare('INSERT INTO app_state (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind(key, value).run();
}

/** Trava atômica (uma única instrução UPDATE condicional). Evita execuções concorrentes. */
export async function acquireLock(db: D1Database, holder: string, now: Date, ttlMinutes = 4, key = 'lock'): Promise<boolean> {
  const until = new Date(now.getTime() + ttlMinutes * 60_000).toISOString();
  if (key !== 'lock') await db.prepare(`INSERT OR IGNORE INTO app_state (key, value) VALUES (?, '{"until":"1970-01-01T00:00:00.000Z"}')`).bind(key).run();
  const res = await db
    .prepare(`UPDATE app_state SET value = json_object('until', ?, 'holder', ?) WHERE key = ? AND json_extract(value, '$.until') < ?`)
    .bind(until, holder, key, now.toISOString())
    .run();
  return (res.meta.changes ?? 0) === 1;
}

export async function releaseLock(db: D1Database, holder: string, key = 'lock'): Promise<void> {
  await db
    .prepare(`UPDATE app_state SET value = '{"until":"1970-01-01T00:00:00.000Z"}' WHERE key = ? AND json_extract(value, '$.holder') = ?`)
    .bind(key, holder)
    .run();
}

// ---------- consumo por fonte ----------

export async function getUsage(db: D1Database, source: string, now: Date): Promise<{ hour: number; day: number; month: number }> {
  const w = usageWindows(now);
  const { results } = await db
    .prepare(
      `SELECT window, count FROM source_usage WHERE source = ? AND ((window = 'hour' AND window_key = ?) OR (window = 'day' AND window_key = ?) OR (window = 'month' AND window_key = ?))`,
    )
    .bind(source, w.hour, w.day, w.month)
    .all<{ window: 'hour' | 'day' | 'month'; count: number }>();
  const out = { hour: 0, day: 0, month: 0 };
  for (const r of results) out[r.window] = r.count;
  return out;
}

export function quotaBlockReason(usage: { hour: number; day: number; month: number }, s: SourceSettings): string | null {
  if (usage.hour >= s.maxPerHour) return `limite por hora atingido (${usage.hour}/${s.maxPerHour})`;
  if (usage.day >= s.maxPerDay) return `limite diário atingido (${usage.day}/${s.maxPerDay})`;
  if (usage.month >= s.maxPerMonth) return `limite mensal atingido (${usage.month}/${s.maxPerMonth})`;
  return null;
}

/** Verifica a cota e, se houver espaço, registra uma chamada. Retorna o motivo do bloqueio ou null. */
export async function reserveCall(db: D1Database, source: string, settings: SourceSettings, now: Date): Promise<string | null> {
  const blocked = quotaBlockReason(await getUsage(db, source, now), settings);
  if (blocked) return blocked;
  const w = usageWindows(now);
  const up = (window: string, key: string) =>
    db
      .prepare('INSERT INTO source_usage (source, window, window_key, count) VALUES (?, ?, ?, 1) ON CONFLICT(source, window, window_key) DO UPDATE SET count = count + 1')
      .bind(source, window, key);
  await db.batch([up('hour', w.hour), up('day', w.day), up('month', w.month)]);
  return null;
}

// ---------- fontes ----------

export interface SourceStateRow {
  id: string;
  name: string;
  consecutive_failures: number;
  circuit_open_until: string | null;
  last_attempt_at: string | null;
  last_success_at: string | null;
  last_error: string | null;
  meta: string;
}

export async function getSourceStates(db: D1Database): Promise<Map<string, SourceStateRow>> {
  const { results } = await db.prepare('SELECT * FROM sources').all<SourceStateRow>();
  return new Map(results.map((r) => [r.id, r]));
}

// ---------- estado das consultas ----------

export interface QueryStateRow {
  config_id: number;
  source: string;
  task_key: string;
  label: string;
  depart_date: string | null;
  last_attempt_at: string | null;
  last_success_at: string | null;
  next_allowed_at: string | null;
  consecutive_failures: number;
  last_status: string | null;
  last_result_count: number | null;
  last_error: string | null;
}

export async function getQueryStates(db: D1Database, configId: number): Promise<Map<string, QueryStateRow>> {
  const { results } = await db.prepare('SELECT * FROM query_state WHERE config_id = ?').bind(configId).all<QueryStateRow>();
  return new Map(results.map((r) => [`${r.source}::${r.task_key}`, r]));
}
