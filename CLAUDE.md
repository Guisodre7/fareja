# Raero (ex-Radar Aéreo, ex-Fareja)

Monitor de passagens aéreas para famílias: Cloudflare Worker (TypeScript) + banco D1 + interface web instalável (JS puro em `public/`), com notificações Web Push.

## Comandos

- `npm run check` — tipos + testes (rodar antes de todo commit).
- `npm run e2e` — ponta a ponta no Chromium (celular): sobe o Worker local com Brevo e Travelpayouts falsas e percorre lista → convite → conta → viagem → preço → link de compra → notificação. Roda no CI em todo push e antes de publicar; depois do deploy, `e2e/smoke.mjs` confere a produção.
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

## Regras do CEO (permanentes)

- **Todo pedido do CEO** entra em `docs/empresa/pedidos-do-ceo.md` no mesmo dia, com dono e situação; só sai quando estiver no ar e conferido.
- **Antes de levar qualquer código para a `main`:** revisão de código (skill `code-review`), `npm run check` e os testes de ponta a ponta. Link de compra e preço mostrado ao usuário são caminho crítico: teste que falhe se quebrarem.
- **Pendência não para o trabalho:** o que depende do CEO vai para `docs/arquitetura/pendencias-guilherme.md` e para a Sala de Gestão; siga com outro item enquanto isso.
- **Resultado primeiro:** o produto existe para avisar queda de preço real e levar à compra daquele voo; prove o preço que afirmou.

## Skills do projeto (`.claude/skills`)

Auditadas em 29/11/2026 (só texto, exceto o script de acessibilidade que roda axe-core e pa11y em versões fixas):

- `frontend-design` (Anthropic) — direção visual.
- `animate`, `review-animations` (Emil Kowalski) — movimento.
- `web-design-guidelines` (Vercel) — auditoria antes de publicar.
- `accessibility-engineering` (Addy Osmani) — acessibilidade.
