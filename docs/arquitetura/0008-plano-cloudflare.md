# 0008 — Plano da Cloudflare

**Situação:** decidido por padrão, revisável (o dono não respondeu à pergunta; esta é a recomendação).

**Decisão.** Ficar no Workers Free durante a Fase 0 e as etapas 1 e 2. Assinar o **Workers Paid (US$ 5/mês)** antes do primeiro convite (etapa 3).

**Por quê** ([limites](https://developers.cloudflare.com/workers/platform/limits/), [preços](https://developers.cloudflare.com/workers/platform/pricing/), [D1](https://developers.cloudflare.com/d1/platform/pricing/)):
- CPU por execução: 10 ms (grátis) → 30 s (pago);
- chamadas externas por execução: 50 → 10.000;
- D1: 100 mil linhas gravadas/dia, com bloqueio desde 01/09/2026 → 50 milhões/mês incluídas;
- Time Travel do D1: 7 → 30 dias;
- habilita o Cloudflare Email Service, se um dia substituir a Brevo.

**Se o dono preferir não assinar:** o desenho continua o mesmo, mas a fila de avisos (0007) entra já na etapa 4 e os limites por usuário ficam mais baixos.
