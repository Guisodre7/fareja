-- Alfa, etapa 4: viagens por pessoa e consultas compartilhadas por "alvo" (ADR 0005, 0006, 0012).
-- Só acrescenta. As tabelas da Fase 0 e a configuração do painel pessoal ficam como estão.

-- Viagem que uma pessoa acompanha: origem, destino, mês (e, se quiser, uma faixa de dias), passageiros.
CREATE TABLE IF NOT EXISTS trips (
  id                  INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id             INTEGER NOT NULL,
  target_key          TEXT NOT NULL,
  origin              TEXT NOT NULL,
  destination         TEXT NOT NULL,
  month               TEXT NOT NULL,            -- AAAA-MM
  day_from            INTEGER,                  -- opcional: só a partir deste dia do mês
  day_to              INTEGER,                  -- opcional: só até este dia do mês
  adults              INTEGER NOT NULL DEFAULT 1,
  children            INTEGER NOT NULL DEFAULT 0,
  infants             INTEGER NOT NULL DEFAULT 0,  -- bebês no colo (não entram no total estimado)
  direct_only         INTEGER NOT NULL DEFAULT 0,
  max_per_pax         REAL,                     -- opcional: só avisar abaixo deste valor por pessoa
  status              TEXT NOT NULL DEFAULT 'ativa' CHECK (status IN ('ativa', 'pausada')),
  baseline_per_pax    REAL,                     -- menor preço quando a pessoa começou a acompanhar
  last_notified_per_pax REAL,
  last_notified_at    TEXT,
  created_at          TEXT NOT NULL,
  updated_at          TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_trips_user ON trips(user_id);
CREATE INDEX IF NOT EXISTS idx_trips_target ON trips(target_key, status);

-- Consulta compartilhada: uma por fonte + origem + destino + mês + "só direto", não importa quantas pessoas.
CREATE TABLE IF NOT EXISTS targets (
  key                   TEXT PRIMARY KEY,
  origin                TEXT NOT NULL,
  destination           TEXT NOT NULL,
  month                 TEXT NOT NULL,
  direct_only           INTEGER NOT NULL DEFAULT 0,
  created_at            TEXT NOT NULL,
  last_attempt_at       TEXT,
  last_success_at       TEXT,
  next_allowed_at       TEXT,
  consecutive_failures  INTEGER NOT NULL DEFAULT 0,
  last_status           TEXT,
  last_error            TEXT,
  last_result_count     INTEGER
);

-- Menor preço atual por data de partida, em cada alvo (preço de 1 adulto, em cache da fonte: INDICATIVO).
CREATE TABLE IF NOT EXISTS target_prices (
  target_key     TEXT NOT NULL,
  depart_date    TEXT NOT NULL,
  price_per_pax  REAL NOT NULL,
  airline        TEXT,
  depart_time    TEXT,
  stops          INTEGER,
  duration_min   INTEGER,
  observed_at    TEXT NOT NULL,
  PRIMARY KEY (target_key, depart_date)
);

-- Avisos de cada viagem (o que aparece no app e vai por push).
CREATE TABLE IF NOT EXISTS trip_alerts (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  trip_id        INTEGER NOT NULL,
  user_id        INTEGER NOT NULL,
  created_at     TEXT NOT NULL,
  title          TEXT NOT NULL,
  body           TEXT NOT NULL,
  depart_date    TEXT,
  price_per_pax  REAL,
  pushed         INTEGER NOT NULL DEFAULT 0,
  read_at        TEXT
);
CREATE INDEX IF NOT EXISTS idx_trip_alerts_user ON trip_alerts(user_id, id);

-- Dono de cada aparelho de push e de cada clique (NULL = painel pessoal do dono, como antes).
ALTER TABLE push_subscriptions ADD COLUMN user_id INTEGER;
ALTER TABLE offer_clicks ADD COLUMN user_id INTEGER;
