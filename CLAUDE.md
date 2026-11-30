# Raero (ex-Radar Aéreo, ex-Fareja)

Monitor de passagens aéreas para famílias: Cloudflare Worker (TypeScript) + banco D1 + interface web instalável (JS puro em `public/`), com notificações Web Push.

## Comandos

- `npm run check` — tipos + testes (rodar antes de todo commit).
- `npm run dev` — servidor local com cron simulado (`/__scheduled`).
- `npm run db:migrate:local` / `npm run db:migrate:remote` — migrations D1.
- Publicação: automática pelo GitHub Actions (`.github/workflows/deploy.yml`) a cada push na `main`, depois de `npm run check` passar; aplica as migrations novas e roda `wrangler deploy`. Para publicar, é só levar a mudança para a `main`. Manual (emergência): `npx wrangler deploy` no Mac do dono.

## Regras do projeto

- Interface, textos e mensagens em português do Brasil; voz, cores e nome em `DESIGN.md`. Ler `DESIGN.md` antes de mexer em qualquer tela.
- Nunca inventar preço, disponibilidade, bagagem ou urgência. Dado sintético só em `test/`, marcado como tal.
- Segredos só como secrets do Cloudflare (`wrangler secret put`) ou `.dev.vars` local. Nunca no código, nos logs ou no frontend.
- Toda fonte de preço é um adaptador independente em `src/sources/`; a falha de uma não derruba as outras.
- Mudança de banco = nova migration em `migrations/` (nunca editar uma já aplicada).
- Nome técnico da infraestrutura continua `radar-aereo` (Worker, D1) até a troca de domínio.

## Skills do projeto (`.claude/skills`)

Auditadas em 29/11/2026 (só texto, exceto o script de acessibilidade que roda axe-core e pa11y em versões fixas):

- `frontend-design` (Anthropic) — direção visual.
- `animate`, `review-animations` (Emil Kowalski) — movimento.
- `web-design-guidelines` (Vercel) — auditoria antes de publicar.
- `accessibility-engineering` (Addy Osmani) — acessibilidade.
