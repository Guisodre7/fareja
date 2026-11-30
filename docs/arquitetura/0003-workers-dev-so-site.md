# 0003 — workers.dev serve só o site público

**Situação:** aceita (etapa 1).

**Contexto.** O Access protege admin.raero.com.br, mas o endereço reserva `radar-aereo.radar-aereo.workers.dev` servia o painel e a API inteiros, protegidos só pela senha. Era um caminho que contornava o Access.

**Decisão.** No workers.dev (inclusive nos endereços de prévia): site público, `/api/health` e `/api/lista`. `/painel` redireciona para o admin. `/api/go/<id>` (links de notificações antigas) redireciona para o mesmo caminho no admin. O resto da API responde 404. O raero.com.br segue a mesma regra para a API.

**Alternativas.** Desligar o workers.dev (`workers_dev: false`): perde-se a reserva do site e as notificações já inscritas por esse endereço. A Cloudflare também oferece Access de um clique no workers.dev ([changelog](https://developers.cloudflare.com/changelog/post/2025-10-03-one-click-access-for-workers/)); dá para somar depois.

**Consequências.** Aparelhos inscritos no push pelo workers.dev continuam recebendo; ao tocar, caem no admin (Access).
