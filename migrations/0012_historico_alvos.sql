-- Backlog item 2: histórico do menor preço por data em cada consulta compartilhada (só grava quando muda).
-- Alimenta a linha do tempo e o mini-gráfico de cada viagem. Só acrescenta.
CREATE TABLE IF NOT EXISTS target_price_history (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  target_key     TEXT NOT NULL,
  depart_date    TEXT NOT NULL,
  observed_at    TEXT NOT NULL,
  price_per_pax  REAL NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_target_history ON target_price_history(target_key, observed_at);
