-- Prova do preço (ADR 0018, fase 2): por aviso, de onde veio o preço, quanto, quando e por qual link;
-- e a conferência em tempo real no Google Flights (SerpApi), quando houve cota.
CREATE TABLE IF NOT EXISTS price_proofs (
  id                   INTEGER PRIMARY KEY AUTOINCREMENT,
  target_key           TEXT NOT NULL,
  depart_date          TEXT NOT NULL,
  -- o preço que disparou o aviso (Aviasales via Travelpayouts)
  fonte                TEXT NOT NULL,
  preco_por_pessoa     REAL NOT NULL,
  visto_em             TEXT NOT NULL,
  link                 TEXT,
  companhia            TEXT,
  -- conferência: confirmado | diferente | sem_cota | sem_dado | erro | desligado
  conferencia          TEXT NOT NULL,
  conferido_em         TEXT,
  google_menor         REAL,
  google_menor_cia     TEXT,
  google_br            REAL,
  google_br_cia        TEXT,
  google_link          TEXT,
  created_at           TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_price_proofs_alvo ON price_proofs(target_key, depart_date, id);
ALTER TABLE trip_alerts ADD COLUMN proof_id INTEGER;
