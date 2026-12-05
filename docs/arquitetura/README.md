# Arquitetura da Fase Alfa — Raero

Documentos de decisão (ADRs) e plano de entrega. Um arquivo por decisão, curto. Quando uma decisão de produto dependia do Guilherme e não houve resposta, ela foi **decidida por padrão, revisável**, e está marcada assim.

- `pendencias-guilherme.md`: o que só o dono pode fazer (DNS, Zero Trust, contas, plano).
- `diario.md`: o que entrou no ar, etapa por etapa, e como testar.

## Decisões

| # | Decisão | Situação |
|---|---|---|
| [0001](0001-admin-so-operacao.md) | Admin é só métricas e operação; funções de usuário vão para app.raero.com.br | aceita |
| [0002](0002-login-admin-access.md) | Login do admin = Cloudflare Access, com o token conferido no Worker; papéis no D1 | aceita |
| [0003](0003-workers-dev-so-site.md) | workers.dev serve só o site público | aceita |
| [0004](0004-contas-link-magico.md) | Contas do público: link mágico + código de 6 dígitos, sessão no D1; passkey depois | aceita |
| [0005](0005-isolamento-multiusuario.md) | Multiusuário: `user_id` obrigatório e isolamento garantido por testes | aceita |
| [0006](0006-consultas-compartilhadas.md) | Agendador consulta por "alvo" compartilhado (rota + mês), não por pessoa | aceita |
| [0007](0007-fila-de-avisos.md) | Envio de avisos por fila (Cloudflare Queues) quando passar de poucas dezenas de pessoas | aceita |
| [0008](0008-plano-cloudflare.md) | Workers Paid (US$ 5/mês) a partir do primeiro convite | decidido por padrão, revisável |
| [0009](0009-email-brevo.md) | E-mail transacional pela Brevo, atrás de uma interface trocável | aceita |
| [0010](0010-lgpd.md) | LGPD: bases legais, consentimento com versão, exportar e excluir, prazos de guarda | aceita |
| [0011](0011-operacao.md) | Ambientes, CI, publicação, backups e observabilidade | aceita |
| [0014](0014-sala-de-gestao.md) | Sala de Gestão: telas no admin e API dos agentes em endereço próprio com token | aceita |
| [0015](0015-viagens-internacionais.md) | Viagens internacionais: 19 destinos fora do Brasil, um lado sempre no Brasil, preço em reais | aceita |
| [0016](0016-pegar-mais-quedas.md) | Pegar mais quedas: medição a cada 3 h (no ar); datas próximas mais vezes, SerpApi para confirmar e frescor (propostos) | parcial |
| [0017](0017-link-oficial-de-afiliado.md) | Link de compra pelo rastreador oficial da Travelpayouts (tp.media, com sub_id), com reserva no link direto | aceita |
| [0018](0018-vendedores-na-ordem-certa.md) | Companhia brasileira no botão principal, Aviasales sempre à mostra; SerpApi para confirmar e comparar (fase 2, custo com o CEO) | aceita (fase 1) |
| [0019](0019-outra-estrategia-fase0.md) | Fase 0: três medidas lado a lado (data fixa, com flexibilidade de ±3 dias e R$ 50, acerto da "hora boa"), sem inflar a régua | aceita (validada pela Receita, 04/12) |
| [0020](0020-alavancas-taxa-de-resultado.md) | Taxa de resultado o mais alta possível: alavancas honestas, cada uma medida antes e depois, com amostragem igualada | método validado (Receita, 04/12); B em coleta |
| [0021](0021-promocao-fora-da-janela.md) | Promoção fora da janela: data vizinha que caiu 20% em 24 h e está 30% abaixo da janela, com prova, conferência e no máximo 1 por viagem a cada 7 dias | proposta |
| [0013](0013-aquisicao-medida.md) | Aquisição medida: campanha no cadastro (utm, sem cookie) e indicação "acompanhar junto" | aceita |
| [0012](0012-escopo-alfa.md) | Escopo da Alfa: até 50 pessoas, 3 viagens cada, viagem simples, aviso por push | decidido por padrão, revisável |

## Plano de entrega

Etapas pequenas. Cada uma termina com `npm run check` passando, um resumo no `diario.md` e nada quebrado do que já está no ar (cron, push, `/api/go`, lista de espera, medição da Fase 0).

### Etapa 1 — Separar e fechar as portas
1. CI: `.github/workflows/ci.yml` roda `npm run check` em branches e PRs (a publicação continua só no `deploy.yml`, na main).
2. workers.dev passa a servir só o site público, `/api/health` e `/api/lista`. `/painel` vai para o admin; links antigos de `/api/go/` também.
3. raero.com.br também deixa de expor a API privada (só `/api/health` e `/api/lista`).
4. O Worker confere o token do Cloudflare Access no admin quando `ACCESS_TEAM_DOMAIN` e `ACCESS_AUD_ADMIN` existem. Sem eles, o admin funciona como hoje, e o log avisa.
5. app.raero.com.br/viagens/ serve o painel pessoal atual, **fechado** até existir o Access dele (`ACCESS_AUD_APP`).
6. Migration 0005: tabela `audit_log` e prova de consentimento na lista de espera (`consent_version`, `consent_at`, com as linhas antigas registradas como retroativas).
7. Página de acesso restrito com a marca (`/sem-acesso.html`).

### Etapa 2 — Admin novo (só operação) e troca de endereço do painel pessoal
1. Plano visual (skill `frontend-design` + `DESIGN.md`) e maquete estática; capturas no celular e no computador, nos temas claro e escuro.
2. Migration: `admin_users` (e-mail do Access, papel `dono` ou `leitura`). O primeiro dono vem de `ADMIN_OWNER_EMAIL`. Desenho em `design-admin.md`.
3. API somente leitura `/api/admin/*`: visão geral, Fase 0, lista de espera, cliques, fontes e cotas, agendador, auditoria.
4. Telas nessa ordem: Visão geral → Fase 0 → Lista de espera → Cliques → Fontes e cotas → Agendador → Auditoria.
5. O login do admin passa a ser só o Access (a senha sai do admin). Telas de "sem permissão" e "você saiu" com a marca.
6. Com o app.raero.com.br funcionando, `admin/painel` redireciona para `app.raero.com.br/viagens/`. As notificações já abertas continuam chegando, porque o push não depende do endereço.
7. Auditoria final: `web-design-guidelines` e o script de acessibilidade (`accessibility-engineering`).

**Ponto de decisão:** com o admin mostrando a taxa de resultado medida, o dono decide se abre convites (referência do plano de negócio: taxa ≥ 15%).

### Etapa 3 — Contas no app
1. Migrations: `users`, `sessions`, `login_tokens`, `consents`, `invites`.
2. Interface de envio de e-mail + adaptador Brevo (modo teste nos testes).
3. Entrar por link + código; sessões revogáveis; "sair de todos os aparelhos".
4. Convites a partir da lista de espera (admin).
5. Minha conta: baixar meus dados (JSON) e excluir conta.
6. O Access fica só em app.raero.com.br/viagens (painel pessoal provisório); entrar, convite e conta são públicos com login próprio. O dono vira o usuário nº 1 na etapa 4.

### Etapa 4 — Viagens por pessoa e consultas compartilhadas
1. Migrations: `trips`, `targets`, `target_prices`, `trip_alerts`; `user_id` em `push_subscriptions` e `offer_clicks` (uma viagem = um alvo, então não precisa de tabela de ligação).
2. Agendador por alvo (`src/targets.ts`), depois da rodada do painel, com prioridade por número de pessoas e mês mais próximo. As rotas de medição continuam separadas (ADR 0006).
3. Alertas avaliados por pessoa a partir das ofertas compartilhadas; push por pessoa.
4. O painel pessoal continua (decidido por padrão: a configuração antiga tem opções que a viagem simples não tem); o dono cadastra as viagens no app quando quiser.
5. Limites por usuário (viagens ativas, "pesquisar agora").

### Etapa 5 — Operação madura
1. Admin: usuários (desconectar, excluir) e convites, com auditoria. **Feito.**
2. Fila de avisos (Queues): **adiada** com gatilhos medidos (ADR 0007).
3. Backup semanal do D1 no R2: workflow do GitHub `backup.yml`. **Feito**, depende do R2 habilitado.
4. Ambiente de staging (`env.staging`, banco criado, workflow manual). **Feito.**
5. Passkeys: **adiadas** até haver uso real do login (ADR 0004).

### Situação
Etapas 1 a 4 no ar em 30/11/2026; etapa 5 publicada na sequência. Detalhes e como testar em `diario.md`.
