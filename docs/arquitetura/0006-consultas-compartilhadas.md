# 0006 — Consultas compartilhadas por "alvo"

**Situação:** aceita (etapa 4).

**Contexto.** Hoje o agendador consulta por configuração (`query_state` é por `config_id`). Duas pessoas acompanhando a mesma rota e mês gerariam duas consultas iguais.

**Decisão.** Um **alvo** é fonte + origem + destino + mês + "só voo direto". Cada viagem aponta para seus alvos. O agendador consulta alvos, não pessoas:
- 100 pessoas em Salvador→São Paulo de março = 1 consulta a cada intervalo;
- o preço da Travelpayouts é de 1 adulto, então o número de passageiros só multiplica depois: o compartilhamento é total;
- prioridade: quantas pessoas acompanham o alvo e quão perto está a data;
- as rotas de medição viram alvos: o que os usuários acompanham também alimenta a medição da Fase 0;
- as ofertas já são guardadas uma vez só (`offers.offer_key`); os alertas são avaliados por pessoa a partir delas.

**Onde quebra primeiro (ordem provável).**
1. CPU de 10 ms por execução no plano grátis (avaliar todas as pessoas e criptografar push dentro do cron). Medir antes de afirmar números.
2. Linhas gravadas no D1: 100 mil/dia no grátis, e desde 01/09/2026 as consultas falham acima do limite ([changelog](https://developers.cloudflare.com/changelog/post/2026-09-01-d1-free-tier-limit-enforcement/)).
3. SerpApi (250 buscas/mês): não atende usuários; vira só calibração no admin.
4. 50 chamadas externas por execução no plano grátis ([limites](https://developers.cloudflare.com/workers/platform/limits/)).
5. Travelpayouts: a página de limites indica 600 para `prices_for_dates` ([fonte](https://support.travelpayouts.com/hc/en-us/articles/4402565416594)), provavelmente por minuto (confirmar nos cabeçalhos `X-Rate-Limit-*`). Longe de ser o gargalo.

**Consequência.** O admin mostra linhas gravadas por dia contra o limite, para a decisão de escala ser feita com número medido.
