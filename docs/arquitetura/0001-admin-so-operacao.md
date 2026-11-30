# 0001 — Admin é só métricas e operação

**Situação:** aceita (pedido do dono, 30/11/2026).

**Contexto.** O painel em admin.raero.com.br nasceu como o painel de um usuário só: viagens, ofertas, alertas e configurações, com a medição da Fase 0 e as fontes misturadas no meio. Na Alfa haverá muitas pessoas, e o dono precisa de uma visão de operação, não da tela de um usuário.

**Decisão.**
- admin.raero.com.br: só métricas e operação (Fase 0, lista de espera, cliques e conversão, fontes e cotas, saúde do agendador, auditoria; depois usuários e convites).
- app.raero.com.br: tudo o que é de usuário (viagens, ofertas, alertas, configurações).
- Transição: o painel atual passa, sem mudanças, para app.raero.com.br/viagens/, atrás do Cloudflare Access liberado só para o e-mail do dono. O agendador, o banco e o push não mudam, então o dono continua acompanhando as viagens pessoais. Quando o app tiver contas (etapa 3), as viagens dele viram as do usuário nº 1 e o painel provisório sai.

**Alternativas.** (a) Aba escondida de "minhas viagens" no admin: mistura de novo o que se quer separar. (b) Esperar o app ficar pronto para refazer o admin: atrasa o admin.

**Consequências.** Dois endereços privados no mesmo Worker; a separação é por endereço (`src/index.ts`, `hostRole`). Uma aplicação a mais no Access (pendência do dono).
