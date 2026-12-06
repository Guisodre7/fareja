-- ADR 0021: promoção fora da janela (gatilho validado pela Receita com correções em 05/12/2026).
-- promo_fora: escolha da pessoa na viagem (NULL = o padrão que o CEO decidir; 0 = não; 1 = sim).
ALTER TABLE trips ADD COLUMN promo_fora INTEGER;
-- último aviso de promoção desta viagem (no máximo 1 a cada 7 dias)
ALTER TABLE trips ADD COLUMN last_promo_at TEXT;
-- tipo do aviso: 'queda' (o de sempre, dentro das datas) ou 'promo' (fora das datas)
ALTER TABLE trip_alerts ADD COLUMN tipo TEXT NOT NULL DEFAULT 'queda';
