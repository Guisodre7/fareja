-- Alfa, etapa 2: quem pode entrar no admin e com qual papel.
-- O e-mail é o confirmado pelo Cloudflare Access. O primeiro dono entra sozinho se for o ADMIN_OWNER_EMAIL.
CREATE TABLE IF NOT EXISTS admin_users (
  email       TEXT PRIMARY KEY,
  role        TEXT NOT NULL CHECK (role IN ('dono', 'leitura')),
  created_at  TEXT NOT NULL,
  created_by  TEXT NOT NULL
);
