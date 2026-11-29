-- Fase 0: medição da taxa de resultado e rastreio de cliques em ofertas.
-- IF NOT EXISTS: o Worker também garante estas tabelas em ensureSeed().

-- Preço mínimo por pessoa visto para cada rota e data de partida.
-- Só grava quando o preço muda (pontos de mudança), para economizar escrita.
CREATE TABLE IF NOT EXISTS research_observations (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  route_key      TEXT NOT NULL,
  origin         TEXT NOT NULL,
  destination    TEXT NOT NULL,
  depart_date    TEXT NOT NULL,
  observed_at    TEXT NOT NULL,
  price_per_pax  REAL NOT NULL,
  currency       TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_research_series ON research_observations(route_key, depart_date, observed_at);

-- Cada toque em "Abrir oferta". O sub_id é o que aparece nas estatísticas da Travelpayouts.
CREATE TABLE IF NOT EXISTS offer_clicks (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  offer_id    INTEGER NOT NULL,
  offer_key   TEXT NOT NULL,
  source      TEXT NOT NULL,
  sub_id      TEXT,
  from_page   TEXT NOT NULL,
  created_at  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_offer_clicks_created ON offer_clicks(created_at);
