# 0007 — Envio de avisos por fila

**Situação:** aceita; **adiada de propósito na etapa 5 (30/11/2026)**. Com o volume da Alfa, o envio direto no cron cabe. A fila entra quando um destes sinais aparecer nos logs do Worker (Workers Logs) ou no admin:
- erro de CPU ou de limite de chamadas na batida do cron (eventos `targets_fatal` ou `run_error`);
- consultas compartilhadas atrasadas: Admin → Agendador mostrando alvos com a última consulta há mais de 3 horas;
- mais de ~200 aparelhos com aviso ligado.

Implementar antes disso seria construir para uma escala que a Fase 0 ainda não provou.

**Decisão.** Quando um alvo atualiza, o agendador calcula o que mudou para cada pessoa e põe na fila um aviso por pessoa; um consumidor separado envia o push. Cloudflare Queues existe no plano grátis: 10 mil operações por dia, cerca de 3 por mensagem, retenção de 24 h ([changelog](https://developers.cloudflare.com/changelog/post/2026-02-04-queues-free-plan/), [preços](https://developers.cloudflare.com/queues/platform/pricing/)). Com o escopo da Alfa (ADR 0012), o envio direto no cron cabe; a fila entra se o tempo de CPU medido passar do limite.

**Alternativa.** Durable Objects por usuário: poderoso, mas desnecessário nesta escala.
