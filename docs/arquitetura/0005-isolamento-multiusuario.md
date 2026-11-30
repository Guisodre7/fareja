# 0005 — Multiusuário: dono obrigatório em cada dado e isolamento por testes

**Situação:** aceita (etapas 3 e 4).

**Contexto.** Hoje nada no banco tem dono: há uma "configuração ativa" global, e o push vai para todos os aparelhos. O D1 não tem isolamento por linha.

**Decisão.**
- Tabelas novas: `users`, `sessions`, `login_tokens`, `consents`, `invites`, `trips`. Coluna `user_id` acrescentada (sem apagar nada) em `alerts`, `push_subscriptions` e `offer_clicks`.
- Toda leitura da área do usuário passa por funções que exigem o `user_id` da sessão; ele nunca vem do navegador.
- Testes obrigatórios: a pessoa A pede o dado da pessoa B e recebe 404 (o caso que o OWASP chama de IDOR).
- Limites por usuário: viagens ativas, pedidos de login, "pesquisar agora".
- Convite: link de uso único, 7 dias, criado a partir de uma linha da `waitlist`.
- As tabelas da Fase 0 (`research_observations`, `configs`) ficam como estão; a configuração atual vira as viagens do usuário nº 1 na etapa 4.

**Alternativa descartada.** Um banco D1 por usuário: complica migrations, métricas e consultas compartilhadas sem ganho nesta escala.
