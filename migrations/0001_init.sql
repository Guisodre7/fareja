-- RADAR AÉREO — schema inicial (Cloudflare D1 / SQLite)
-- Todas as datas/horas são ISO-8601 em UTC, exceto depart_date (YYYY-MM-DD, data local do voo).

-- Configurações de busca (o conteúdo completo fica em JSON validado pela aplicação)
CREATE TABLE configs (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT    NOT NULL,
  data        TEXT    NOT NULL,
  is_active   INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT    NOT NULL,
  updated_at  TEXT    NOT NULL
);

-- Versões anteriores (permite restaurar)
CREATE TABLE config_versions (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  config_id   INTEGER NOT NULL,
  name        TEXT    NOT NULL,
  data        TEXT    NOT NULL,
  reason      TEXT    NOT NULL,
  created_at  TEXT    NOT NULL
);
CREATE INDEX idx_config_versions_cfg ON config_versions(config_id, id DESC);

-- Datas, origens e destinos normalizados (espelho da configuração, regravado a cada salvamento)
CREATE TABLE config_targets (
  config_id   INTEGER NOT NULL,
  kind        TEXT    NOT NULL CHECK (kind IN ('date','origin','destination')),
  value       TEXT    NOT NULL,
  PRIMARY KEY (config_id, kind, value)
);

-- Fontes de dados e seu estado de saúde (circuit breaker)
CREATE TABLE sources (
  id                    TEXT PRIMARY KEY,
  name                  TEXT NOT NULL,
  consecutive_failures  INTEGER NOT NULL DEFAULT 0,
  circuit_open_until    TEXT,
  last_attempt_at       TEXT,
  last_success_at       TEXT,
  last_error            TEXT,
  meta                  TEXT NOT NULL DEFAULT '{}'
);

-- Contadores de consumo por janela (hora/dia/mês, UTC)
CREATE TABLE source_usage (
  source      TEXT NOT NULL,
  window      TEXT NOT NULL CHECK (window IN ('hour','day','month')),
  window_key  TEXT NOT NULL,
  count       INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (source, window, window_key)
);

-- Estado de cada consulta planejada (progresso incremental, backoff, cache)
CREATE TABLE query_state (
  config_id             INTEGER NOT NULL,
  source                TEXT    NOT NULL,
  task_key              TEXT    NOT NULL,
  label                 TEXT    NOT NULL,
  depart_date           TEXT,
  last_attempt_at       TEXT,
  last_success_at       TEXT,
  next_allowed_at       TEXT,
  consecutive_failures  INTEGER NOT NULL DEFAULT 0,
  last_status           TEXT,
  last_result_count     INTEGER,
  last_error            TEXT,
  PRIMARY KEY (config_id, source, task_key)
);

-- Ofertas deduplicadas (uma linha por voo+condições+passageiros+fonte)
CREATE TABLE offers (
  id                      INTEGER PRIMARY KEY AUTOINCREMENT,
  offer_key               TEXT NOT NULL UNIQUE,
  fare_key                TEXT NOT NULL,
  source                  TEXT NOT NULL,
  task_key                TEXT,
  origin                  TEXT NOT NULL,
  destination             TEXT NOT NULL,
  depart_date             TEXT NOT NULL,
  airline                 TEXT,
  flight_numbers          TEXT,
  depart_time             TEXT,
  arrive_time             TEXT,
  duration_min            INTEGER,
  stops                   INTEGER,
  cabin                   TEXT NOT NULL,
  pax_signature           TEXT NOT NULL,
  paying_pax              INTEGER NOT NULL,
  currency                TEXT NOT NULL,
  price_total             REAL NOT NULL,
  price_per_pax           REAL NOT NULL,
  price_basis             TEXT NOT NULL,
  fees_status             TEXT NOT NULL,
  baggage_cabin           TEXT NOT NULL DEFAULT 'unknown',
  baggage_checked         TEXT NOT NULL DEFAULT 'unknown',
  baggage_note            TEXT,
  evidence_level          TEXT NOT NULL,
  evidence_note           TEXT,
  deep_link               TEXT,
  source_link             TEXT,
  first_seen_at           TEXT NOT NULL,
  last_seen_at            TEXT NOT NULL,
  last_price_change_at    TEXT NOT NULL,
  manual_confirmed_at     TEXT,
  manual_confirmed_total  REAL,
  manual_note             TEXT
);
CREATE INDEX idx_offers_route ON offers(origin, destination, depart_date);
CREATE INDEX idx_offers_fare ON offers(fare_key);

-- Histórico de preços observados
CREATE TABLE price_history (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  offer_key      TEXT NOT NULL,
  fare_key       TEXT NOT NULL,
  source         TEXT NOT NULL,
  observed_at    TEXT NOT NULL,
  currency       TEXT NOT NULL,
  pax_signature  TEXT NOT NULL,
  price_total    REAL NOT NULL,
  price_per_pax  REAL NOT NULL
);
CREATE INDEX idx_history_fare ON price_history(fare_key, observed_at);
CREATE INDEX idx_history_offer ON price_history(offer_key, observed_at);

-- Alertas internos (com deduplicação)
CREATE TABLE alerts (
  id                  INTEGER PRIMARY KEY AUTOINCREMENT,
  config_id           INTEGER,
  type                TEXT NOT NULL,
  severity            TEXT NOT NULL,
  dedup_key           TEXT NOT NULL,
  offer_key           TEXT,
  title               TEXT NOT NULL,
  message             TEXT NOT NULL,
  price_per_pax       REAL,
  created_at          TEXT NOT NULL,
  acknowledged_at     TEXT,
  delivered_channels  TEXT NOT NULL DEFAULT 'painel'
);
CREATE INDEX idx_alerts_dedup ON alerts(dedup_key, created_at);

-- Log de execução (sem dados sensíveis)
CREATE TABLE run_log (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  trigger          TEXT NOT NULL,
  started_at       TEXT NOT NULL,
  finished_at      TEXT,
  status           TEXT NOT NULL,
  tasks_due        INTEGER NOT NULL DEFAULT 0,
  tasks_run        INTEGER NOT NULL DEFAULT 0,
  offers_upserted  INTEGER NOT NULL DEFAULT 0,
  alerts_created   INTEGER NOT NULL DEFAULT 0,
  message          TEXT
);

-- Estado geral: trava de execução, batimento do agendador etc.
CREATE TABLE app_state (
  key    TEXT PRIMARY KEY,
  value  TEXT NOT NULL
);

-- Proteção contra força bruta no login
CREATE TABLE login_attempts (
  ip_hash     TEXT NOT NULL,
  window_key  TEXT NOT NULL,
  count       INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (ip_hash, window_key)
);
