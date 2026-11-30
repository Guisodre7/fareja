# 0007 — Envio de avisos por fila

**Situação:** aceita; entra quando o volume pedir (etapa 5), não antes.

**Decisão.** Quando um alvo atualiza, o agendador calcula o que mudou para cada pessoa e põe na fila um aviso por pessoa; um consumidor separado envia o push. Cloudflare Queues existe no plano grátis: 10 mil operações por dia, cerca de 3 por mensagem, retenção de 24 h ([changelog](https://developers.cloudflare.com/changelog/post/2026-02-04-queues-free-plan/), [preços](https://developers.cloudflare.com/queues/platform/pricing/)). Com o escopo da Alfa (ADR 0012), o envio direto no cron cabe; a fila entra se o tempo de CPU medido passar do limite.

**Alternativa.** Durable Objects por usuário: poderoso, mas desnecessário nesta escala.
