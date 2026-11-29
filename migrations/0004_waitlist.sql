-- Lista de espera da página pública (raero.com.br).
-- Guarda só o e-mail, a rota opcional que a pessoa digitou e quando entrou. Sem rastreio.
-- IF NOT EXISTS: o Worker também garante esta tabela em ensureSeed().
CREATE TABLE IF NOT EXISTS waitlist (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE,
  route TEXT,
  created_at TEXT NOT NULL
);
