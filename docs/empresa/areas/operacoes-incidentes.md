# Registro de incidentes e falhas de segurança — Operações

Base: LGPD art. 48 (comunicar à ANPD e ao titular o incidente "que possa acarretar risco ou dano relevante"). Prazo: 3 dias úteis pela Res. CD/ANPD 15/2024, contados de quando se sabe do incidente; 6 dias úteis para pequeno porte (Res. 2/2022, art. 14). Meta interna: 3 dias úteis. Toda falha de segurança corrigida entra aqui com a avaliação de risco. Comunicar é decisão do CEO, com a recomendação de Operações.

| Data | Falha (commit) | Dado exposto? | Risco relevante? | Comunicar? | Situação |
|---|---|---|---|---|---|
| 04/12/2026 | API do admin, da Sala e das contas respondia por app.raero.com.br/viagens/api (fd571cf) | Possível: dados do admin. Mas `/viagens` fica atrás do Cloudflare Access com política "só o e-mail do dono" (pendencias-guilherme, etapa 1), então só o próprio CEO alcançava o caminho | Provavelmente **não**, se o Access estava ativo o tempo todo | Não, **se** a conferência abaixo confirmar | **Conferir:** Head de Produto olha nos registros do Access/Cloudflare se outro e-mail ou IP acessou /viagens/api desde que a rota existe. Se houve acesso de terceiro, reabrir aqui no mesmo dia |
| 04/12/2026 | Código de 6 dígitos sem limite real de tentativas com pedidos simultâneos (ea89430) | Possível tomada de conta por força bruta | Baixo: Alfa com poucas contas, código de vida curta | Não, salvo sinal de abuso | **Conferir:** Head de Produto olha se houve rajada de tentativas por conta no log |
| 04/12/2026 | Exclusão de conta deixava cadastro pendente (correção na revisão ampla) | Dado que devia ter sido apagado ficava guardado (descumpre o que a política promete) | Baixo | Não | **Conferir:** quantas contas foram excluídas antes da correção, e apagar os restos (apagar dado = sim do CEO, mas aqui é cumprir um pedido do próprio titular) |
| 04/12/2026 | Aceite duplo do convite "junto" (679a0c6) | Não | Não | Não | Encerrado |
