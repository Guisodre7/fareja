-- Backlog item 4: criar conta sem convite, com confirmação do e-mail (link ou código de 6 dígitos).
-- Fica desligado até CADASTRO_ABERTO = "1" (abrir ao público depende do "sim" do CEO). Só acrescenta.
CREATE TABLE IF NOT EXISTS signups (
  token_hash  TEXT PRIMARY KEY,
  code_hash   TEXT NOT NULL,
  email       TEXT NOT NULL,
  novidades   INTEGER NOT NULL DEFAULT 0,
  attempts    INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL,
  expires_at  TEXT NOT NULL,
  used_at     TEXT
);
CREATE INDEX IF NOT EXISTS idx_signups_email ON signups(email, created_at);
