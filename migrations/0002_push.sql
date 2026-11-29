-- Aparelhos inscritos para notificações push (Web Push).
-- IF NOT EXISTS: o Worker também garante esta tabela em ensureSeed(), então a migration é idempotente.
CREATE TABLE IF NOT EXISTS push_subscriptions (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  endpoint         TEXT NOT NULL UNIQUE,
  p256dh           TEXT NOT NULL,
  auth             TEXT NOT NULL,
  user_agent       TEXT,
  created_at       TEXT NOT NULL,
  last_success_at  TEXT,
  last_error       TEXT
);
