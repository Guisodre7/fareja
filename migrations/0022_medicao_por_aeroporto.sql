-- ADR 0020, alavanca B (método validado pela Receita em 04/12/2026): coleta paralela por aeroporto nas rotas de
-- cidade (SAO, RIO, BHZ). Não muda a medição nem o app; serve só para a comparação no mesmo horário.
-- Uma linha por consulta: a foto completa do que a cidade e cada aeroporto responderam NAQUELE horário
-- (menor preço por data). Aeroporto que não respondeu ou veio vazio fica null: o horário não conta para ele.
CREATE TABLE IF NOT EXISTS research_airport_slots (
  route_key   TEXT NOT NULL,   -- rota da medição por cidade, ex.: SAO-SSA
  month       TEXT NOT NULL,   -- AAAA-MM consultado
  observed_at TEXT NOT NULL,
  fonte       TEXT NOT NULL,   -- pesquisa | pesquisa-perto
  cidade      TEXT NOT NULL,   -- JSON {"AAAA-MM-DD": preço por pessoa}
  aeroportos  TEXT NOT NULL,   -- JSON {"GRU-SSA": {"AAAA-MM-DD": preço} | null, ...}
  PRIMARY KEY (route_key, month, observed_at)
);
