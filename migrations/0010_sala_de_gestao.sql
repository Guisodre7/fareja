-- Sala de Gestão (docs/empresa/sala-de-gestao.md, modo A). Só acrescenta.

-- Cargos da companhia de agentes (docs/empresa/estrutura.md).
CREATE TABLE IF NOT EXISTS org_roles (
  id            TEXT PRIMARY KEY,
  nome          TEXT NOT NULL,
  area          TEXT NOT NULL,
  superior      TEXT,              -- id do cargo acima; NULL = responde ao CEO
  briefing      TEXT,              -- arquivo de instruções do cargo
  ordem         INTEGER NOT NULL DEFAULT 0,
  ativo         INTEGER NOT NULL DEFAULT 1,
  last_seen_at  TEXT               -- última vez que o agente falou com a API
);

-- Conversa: um fio por cargo (o próprio cargo identifica o fio). de = 'ceo' ou o id do cargo.
CREATE TABLE IF NOT EXISTS mesa_messages (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  cargo       TEXT NOT NULL,
  de          TEXT NOT NULL,
  texto       TEXT NOT NULL,
  criada_em   TEXT NOT NULL,
  lida_em     TEXT
);
CREATE INDEX IF NOT EXISTS idx_mesa_messages_cargo ON mesa_messages(cargo, id);

-- Quadro de tarefas da companhia.
CREATE TABLE IF NOT EXISTS tasks (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  titulo        TEXT NOT NULL,
  descricao     TEXT,
  dono          TEXT NOT NULL,     -- cargo
  solicitante   TEXT NOT NULL,     -- 'ceo' ou cargo
  prazo         TEXT,              -- AAAA-MM-DD
  status        TEXT NOT NULL DEFAULT 'a_fazer' CHECK (status IN ('a_fazer', 'fazendo', 'aguarda_ceo', 'feito')),
  link          TEXT,
  criada_em     TEXT NOT NULL,
  atualizada_em TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status, prazo);

-- Pedidos de "sim" ao CEO. Só o botão do CEO no admin decide (registrado também em audit_log).
CREATE TABLE IF NOT EXISTS approvals (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  task_id       INTEGER,
  cargo         TEXT NOT NULL,     -- quem pede
  pedido        TEXT NOT NULL,
  valor         REAL,              -- se houver gasto, em reais
  prazo         TEXT,              -- até quando precisa da resposta (AAAA-MM-DD)
  status        TEXT NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente', 'aprovado', 'recusado', 'ajuste')),
  nota          TEXT,              -- comentário do CEO na decisão
  criado_em     TEXT NOT NULL,
  decidido_em   TEXT,
  decidido_por  TEXT
);
CREATE INDEX IF NOT EXISTS idx_approvals_status ON approvals(status, id);

-- Boletins diários, números do dia, atas e fechamentos.
CREATE TABLE IF NOT EXISTS mesa_reports (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  cargo      TEXT NOT NULL,
  tipo       TEXT NOT NULL CHECK (tipo IN ('boletim', 'numeros', 'ata', 'fechamento', 'relatorio')),
  titulo     TEXT NOT NULL,
  texto      TEXT NOT NULL,
  criado_em  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_mesa_reports_tipo ON mesa_reports(tipo, id);

-- Organograma aprovado em 02/12/2026 (estrutura.md, seção 2). ativo = 1 só para quem já existe ou entra primeiro;
-- os demais aparecem como "ainda não ativado" até a ordem de ativação (seção 8).
INSERT OR IGNORE INTO org_roles (id, nome, area, superior, briefing, ordem, ativo) VALUES
  ('chefe-gabinete',   'Chefe de Gabinete',                     'Gabinete',               NULL,             'docs/empresa/estrutura.md', 1, 1),
  ('head-produto',     'Head de Produto e Tecnologia',          'Produto e Tecnologia',   'chefe-gabinete', 'docs/empresa/estrutura.md', 10, 1),
  ('engenheiro',       'Engenheiro',                            'Produto e Tecnologia',   'head-produto',   'CLAUDE.md', 11, 1),
  ('revisor-qa',       'Revisor e QA',                          'Produto e Tecnologia',   'head-produto',   'docs/empresa/estrutura.md', 12, 0),
  ('designer-produto', 'Designer de Produto (UX)',              'Produto e Tecnologia',   'head-produto',   'DESIGN.md', 13, 0),
  ('head-marketing',   'Head de Marketing e Crescimento',       'Marketing e Crescimento','chefe-gabinete', 'docs/marketing/aquisicao.md', 20, 0),
  ('coord-aquisicao',  'Coordenador de Aquisição',              'Marketing e Crescimento','head-marketing', 'docs/marketing/aquisicao.md', 21, 0),
  ('gestor-trafego',   'Gestor de Tráfego',                     'Marketing e Crescimento','coord-aquisicao','docs/marketing/aquisicao.md', 22, 0),
  ('copywriter',       'Copywriter',                            'Marketing e Crescimento','coord-aquisicao','DESIGN.md', 23, 0),
  ('designer-pecas',   'Designer de Peças',                     'Marketing e Crescimento','coord-aquisicao','DESIGN.md', 24, 0),
  ('coord-conteudo',   'Coordenador de Conteúdo',               'Marketing e Crescimento','head-marketing', 'docs/marketing/aquisicao.md', 25, 0),
  ('social-media',     'Social Media',                          'Marketing e Crescimento','coord-conteudo', 'DESIGN.md', 26, 0),
  ('roteirista',       'Roteirista (reels e UGC)',              'Marketing e Crescimento','coord-conteudo', 'DESIGN.md', 27, 0),
  ('seo',              'SEO e Páginas de Rota',                 'Marketing e Crescimento','coord-conteudo', 'docs/marketing/aquisicao.md', 28, 0),
  ('head-receita',     'Head de Receita e Dados',               'Receita e Dados',        'chefe-gabinete', 'docs/empresa/estrutura.md', 30, 1),
  ('analista-dados',   'Analista de Dados',                     'Receita e Dados',        'head-receita',   'docs/empresa/estrutura.md', 31, 0),
  ('gestor-afiliados', 'Gestor de Afiliados',                   'Receita e Dados',        'head-receita',   'docs/empresa/estrutura.md', 32, 0),
  ('controller',       'Controller (custos e caixa)',           'Receita e Dados',        'head-receita',   'docs/empresa/estrutura.md', 33, 0),
  ('head-operacoes',   'Head de Operações e Conformidade',      'Operações e Conformidade','chefe-gabinete','docs/empresa/estrutura.md', 40, 0),
  ('juridico',         'Jurídico e LGPD',                       'Operações e Conformidade','head-operacoes','docs/empresa/estrutura.md', 41, 0),
  ('suporte',          'Suporte ao Cliente',                    'Operações e Conformidade','head-operacoes','docs/empresa/estrutura.md', 42, 0),
  ('pesquisador',      'Pesquisador (serviço comum)',           'Operações e Conformidade','head-operacoes','docs/empresa/estrutura.md', 43, 0);
