-- Aquisição (docs/marketing/aquisicao.md): de onde veio cada cadastro e indicação dentro do app.
-- Só acrescenta.

-- Campanha que trouxe a pessoa para a lista de espera (parâmetros utm_* do link). Texto curto, sem cookie.
ALTER TABLE waitlist ADD COLUMN utm_source TEXT;
ALTER TABLE waitlist ADD COLUMN utm_medium TEXT;
ALTER TABLE waitlist ADD COLUMN utm_campaign TEXT;
ALTER TABLE waitlist ADD COLUMN utm_content TEXT;
-- Identificador do clique no anúncio (Google/Meta). Guardado só aqui, nunca enviado a ninguém sem consentimento,
-- e apagado depois de 90 dias (o prazo em que serviria para medir conversão).
ALTER TABLE waitlist ADD COLUMN gclid TEXT;
ALTER TABLE waitlist ADD COLUMN fbclid TEXT;

-- "Quem mais vai nessa viagem?": convite de quem já tem conta para alguém acompanhar a mesma viagem.
CREATE TABLE IF NOT EXISTS trip_invites (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  trip_id          INTEGER NOT NULL,
  inviter_user_id  INTEGER NOT NULL,
  email            TEXT NOT NULL,          -- apagado (vira NULL lógico com a linha) 30 dias depois se não aceitar
  token_hash       TEXT NOT NULL UNIQUE,
  created_at       TEXT NOT NULL,
  expires_at       TEXT NOT NULL,
  sent_at          TEXT,
  send_error       TEXT,
  accepted_at      TEXT,
  invitee_user_id  INTEGER,
  invitee_trip_id  INTEGER
);
CREATE INDEX IF NOT EXISTS idx_trip_invites_inviter ON trip_invites(inviter_user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_trip_invites_trip ON trip_invites(trip_id);
