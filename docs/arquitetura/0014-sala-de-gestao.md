# 0014 — Sala de Gestão: conversa do CEO com a companhia de agentes

**Situação:** aceita (especificação aprovada pelo CEO em 02/12/2026, modo A; `docs/empresa/sala-de-gestao.md`).

**Decisão.**
- **Telas no admin** (atrás do Access): Hoje (boletim, números, "Precisa do seu sim"), Conversas (um fio por cargo), Quadro (tarefas), Organograma e Atas e boletins.
- **Dados** (migration 0010, aditiva): `org_roles` (os 22 cargos de `estrutura.md`), `mesa_messages` (o próprio cargo identifica o fio, sem tabela separada de fios), `tasks`, `approvals`, `mesa_reports`.
- **API dos agentes num endereço próprio: `agentes.raero.com.br`**, que só responde a `/api/mesa/agente/*`. Autenticação: `Authorization: Bearer <AGENT_API_TOKEN>`, conferido no Worker em tempo constante; 10 tentativas erradas travam o IP por 15 minutos.
  - **Por quê:** o proxy do ambiente dos agentes injeta uma credencial por host, num só cabeçalho. O service token do Access exige dois cabeçalhos. Com um endereço próprio, o admin continua **inteiro** atrás do Access (sem exceção de caminho), e a credencial do proxy vale só para esse endereço.
  - **Alternativa descartada:** um caminho no admin com política Bypass no Access. Funciona, mas abre uma exceção no endereço mais sensível.
- **Permissões mínimas do token:** ler o próprio fio, responder, marcar como lido, criar e atualizar tarefas, pedir aprovação e consultar o resultado, publicar boletim, ata e números. Não lê dados de usuários, não lê outros fios, **não decide aprovação** (não existe rota para isso). Todo pedido declara o cargo (que precisa existir); toda escrita vai para `audit_log` como `agente:<cargo>`.
- **Aprovação:** só o botão do CEO (papel `dono`) decide; a decisão vai para `audit_log`, atualiza a tarefa e volta como mensagem no fio de quem pediu. Texto de conversa nunca aprova; a API avisa isso ao agente.
- **Push ao CEO** (aparelhos do painel pessoal) a cada pedido novo em "Precisa do seu sim".
- **Segurança do conteúdo:** todo texto de agente é exibido escapado (dado, nunca HTML ou instrução); link de entrega só `https://` ou arquivo em `docs/`.
- **Limite conhecido:** é **um** token para todos os agentes (mesmo ambiente, mesmo nível de confiança). Se um dia for preciso separar, basta trocar por um token por cargo.
