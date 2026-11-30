-- Alfa, etapa 3: contas do público (ADR 0004, 0005, 0010). Só acrescenta tabelas.

-- Pessoa com conta. Excluir a conta apaga a linha (e tudo o que depende dela).
CREATE TABLE IF NOT EXISTS users (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  email          TEXT NOT NULL UNIQUE,
  created_at     TEXT NOT NULL,
  last_login_at  TEXT,
  invite_id      INTEGER
);

-- Sessões do app. O banco guarda só o hash SHA-256 do valor do cookie.
CREATE TABLE IF NOT EXISTS sessions (
  id_hash       TEXT PRIMARY KEY,
  user_id       INTEGER NOT NULL,
  created_at    TEXT NOT NULL,
  last_seen_at  TEXT NOT NULL,
  expires_at    TEXT NOT NULL,   -- limite absoluto (90 dias); a inatividade (30 dias) é conferida por last_seen_at
  device        TEXT
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

-- Pedidos de login por e-mail: link (token) e código de 6 dígitos, ambos só como hash; 15 minutos, uso único.
CREATE TABLE IF NOT EXISTS login_tokens (
  token_hash  TEXT PRIMARY KEY,
  code_hash   TEXT NOT NULL,
  user_id     INTEGER NOT NULL,
  attempts    INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL,
  expires_at  TEXT NOT NULL,
  used_at     TEXT
);
CREATE INDEX IF NOT EXISTS idx_login_tokens_user ON login_tokens(user_id, created_at);

-- Consentimentos com a versão do texto aceito (LGPD art. 8º §2º). Revogar não apaga: grava revoked_at.
CREATE TABLE IF NOT EXISTS consents (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id     INTEGER NOT NULL,
  purpose     TEXT NOT NULL,   -- 'termos' (conta e avisos) ou 'novidades' (e-mails de novidades)
  version     TEXT NOT NULL,
  granted_at  TEXT NOT NULL,
  revoked_at  TEXT
);
CREATE INDEX IF NOT EXISTS idx_consents_user ON consents(user_id, purpose);

-- Convites a partir da lista de espera. Link de uso único (hash), 7 dias.
CREATE TABLE IF NOT EXISTS invites (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  email        TEXT NOT NULL,
  waitlist_id  INTEGER,
  token_hash   TEXT NOT NULL UNIQUE,
  created_at   TEXT NOT NULL,
  created_by   TEXT NOT NULL,
  expires_at   TEXT NOT NULL,
  sent_at      TEXT,
  send_error   TEXT,
  accepted_at  TEXT,
  user_id      INTEGER
);
CREATE INDEX IF NOT EXISTS idx_invites_email ON invites(email);
