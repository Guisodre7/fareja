-- Aviso de preço por e-mail (pedido 13 do CEO; ligado só com AVISO_EMAIL = "1" e a política revisada).
-- A escolha da pessoa fica em consents (purpose = 'aviso_email'); aqui só o limite de 1 e-mail por viagem a cada 12 h.
ALTER TABLE trips ADD COLUMN last_emailed_at TEXT;
