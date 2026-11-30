# 0011 — Ambientes, CI, publicação, backups e observabilidade

**Situação:** aceita. A publicação automática pela main existe (`.github/workflows/deploy.yml`), mas a autorização para o agente levar código à main sozinho ainda espera confirmação direta do dono.

**CI.** `ci.yml` roda `npm run check` em toda branch e PR. `deploy.yml` (do dono) roda o check, aplica migrations novas e publica a cada push na main.

**Regras para a main (produção com dados reais).**
- Migrations só aditivas: nunca apagar ou renomear coluna ou tabela com dados, nunca editar uma migration já aplicada.
- Manter o que está no ar: cron, push, `/api/go`, lista de espera, medição da Fase 0, configurações e séries existentes.
- Uma etapa pequena por vez; cada uma com resumo em `diario.md`.

**Ambientes.** Staging (etapa 5): `env.staging` no wrangler, com Worker e D1 `radar-aereo-staging` próprios, secrets próprios e sem domínio público ([D1: ambientes](https://developers.cloudflare.com/d1/configuration/environments/)).

**Backups.** Time Travel do D1 (7 dias no grátis, 30 no pago; [docs](https://developers.cloudflare.com/d1/reference/time-travel/)). Na etapa 5, exportação semanal para o R2 com o Workflow oficial ([exemplo](https://developers.cloudflare.com/workflows/examples/backup-d1/)). Até lá, uma vez por mês no Mac: `npx wrangler d1 export radar-aereo --remote --output=backup-AAAA-MM.sql`.

**Observabilidade.** Workers Logs já ligado (`observability.enabled`). Eventos estruturados por `logEvent`, sempre via `redact()`, sem e-mail nem token. O admin mostra a saúde do agendador e as linhas gravadas por dia; push para o dono se o agendador ficar mais de 15 minutos parado (etapa 2).
