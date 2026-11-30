-- Alfa, etapa 1: log de auditoria e prova de consentimento da lista de espera.
-- Só acrescenta (nenhuma coluna ou tabela existente é apagada ou renomeada).

-- Quem fez o quê no painel. Sem IP, sem e-mail de terceiros, sem segredos.
CREATE TABLE IF NOT EXISTS audit_log (
  id      INTEGER PRIMARY KEY AUTOINCREMENT,
  at      TEXT NOT NULL,
  actor   TEXT NOT NULL,   -- e-mail do Cloudflare Access, 'senha' (painel antigo) ou 'sistema'
  action  TEXT NOT NULL,   -- ex.: config.salva, fonte.reativada, login.ok
  target  TEXT,            -- ex.: config:3, oferta:120
  detail  TEXT             -- texto curto, sem dado pessoal
);
CREATE INDEX IF NOT EXISTS idx_audit_at ON audit_log(at);

-- LGPD art. 8º §2º: o controlador precisa provar o consentimento.
-- consent_version identifica o texto exato que a pessoa aceitou; consent_at, quando.
ALTER TABLE waitlist ADD COLUMN consent_version TEXT;
ALTER TABLE waitlist ADD COLUMN consent_at TEXT;

-- Desde a criação da lista (commit 69f6711) o servidor recusa inscrição sem a caixa de consentimento marcada,
-- então toda linha existente teve consentimento; registra isso com uma versão que deixa claro que foi retroativo.
UPDATE waitlist SET consent_version = 'lista-v1 (registrado depois)', consent_at = created_at WHERE consent_at IS NULL;
