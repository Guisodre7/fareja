# 0011 — Ambientes, CI, publicação, backups e observabilidade

**Situação:** aceita. Em 30/11/2026 o dono autorizou diretamente o agente a levar etapas prontas para a main (o que publica em produção), uma de cada vez, até a etapa 5.

**CI.** `ci.yml` roda `npm run check` em toda branch e PR. `deploy.yml` (do dono) roda o check, aplica migrations novas e publica a cada push na main.

**Regras para a main (produção com dados reais).**
- Migrations só aditivas: nunca apagar ou renomear coluna ou tabela com dados, nunca editar uma migration já aplicada.
- Manter o que está no ar: cron, push, `/api/go`, lista de espera, medição da Fase 0, configurações e séries existentes.
- Uma etapa pequena por vez; cada uma com resumo em `diario.md`.

**Ambientes.** Staging (feito na etapa 5): `env.staging` no `wrangler.jsonc`, Worker `radar-aereo-staging` e banco `radar-aereo-staging` próprios (já criado e com as migrations), só no workers.dev, **sem cron** (não gasta a cota das fontes) e com `STAGING=1`, que faz o workers.dev servir admin, app e painel. Publica pelo workflow manual "Publicar staging". Secrets próprios com `--env staging` ([D1: ambientes](https://developers.cloudflare.com/d1/configuration/environments/)).

**Backups.** Time Travel do D1 (7 dias no grátis, 30 no pago; [docs](https://developers.cloudflare.com/d1/reference/time-travel/)). Etapa 5: workflow do GitHub `backup.yml` (domingo, 03:17 em Brasília) exporta o banco, compacta e guarda no bucket privado `raero-backups` do R2. Foi escolhido no lugar do Workflow da Cloudflare ([exemplo](https://developers.cloudflare.com/workflows/examples/backup-d1/)) por ser mais simples e usar o mesmo token da publicação. Depende de o R2 ser habilitado na conta (pendência). Até lá, uma vez por mês no Mac: `npx wrangler d1 export radar-aereo --remote --output=backup-AAAA-MM.sql`.

**Observabilidade.** Workers Logs já ligado (`observability.enabled`). Eventos estruturados por `logEvent`, sempre via `redact()`, sem e-mail nem token. O admin mostra a saúde do agendador e as linhas gravadas por dia; push para o dono se o agendador ficar mais de 15 minutos parado (etapa 2).
