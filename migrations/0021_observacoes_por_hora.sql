-- Índice por hora da observação: a evolução diária (cron) e o recorte de 120 dias das séries leem por observed_at.
CREATE INDEX IF NOT EXISTS idx_research_observations_observed_at ON research_observations (observed_at);
