-- Evolução diária das taxas da Fase 0 (pedido do CEO de 04/12/2026): um retrato por dia, com o que tinha sido
-- medido até o fim daquele dia. O cron atualiza o retrato do dia corrente uma vez por hora; o admin só lê.
CREATE TABLE IF NOT EXISTS fase0_evolucao (
  dia           TEXT PRIMARY KEY,           -- AAAA-MM-DD (UTC)
  dados         TEXT NOT NULL,              -- JSON: fixa5, fixa10, flex5, flex10 (atividades, resultados, taxa)
  atualizado_em TEXT NOT NULL
);
