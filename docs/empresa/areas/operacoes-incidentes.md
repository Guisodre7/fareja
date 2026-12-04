# Registro de incidentes e falhas de segurança — Operações

Base: LGPD art. 48 (comunicar à ANPD e ao titular o incidente "que possa acarretar risco ou dano relevante"). Prazo: 3 dias úteis pela Res. CD/ANPD 15/2024, contados de quando se sabe do incidente; 6 dias úteis para pequeno porte (Res. 2/2022, art. 14). Meta interna: 3 dias úteis. Toda falha de segurança corrigida entra aqui com a avaliação de risco. Comunicar é decisão do CEO, com a recomendação de Operações.

| Data | Falha (commit) | Dado exposto? | Risco relevante? | Comunicar? | Situação |
|---|---|---|---|---|---|
| 04/12/2026 | API do admin, da Sala e das contas respondia por app.raero.com.br/viagens/api (fd571cf) | **Não.** /viagens ficou fechado (403) até o Access do app ser ligado em 03/12 00:17 UTC; depois, só passa quem é autorizado pelo Access. A API do admin só aceita e-mails de admin_users (1: o dono). As 10 ações com autor no log de auditoria são todas do dono | Não | **Não comunicar** | **Encerrado em 04/12** (conferido pelo Engenheiro, só com contagens). Prova extra opcional: CEO em Zero Trust → Logs → Access |
| 04/12/2026 | Código de 6 dígitos sem limite real de tentativas com pedidos simultâneos (ea89430) | **Não.** Em produção, 1 pedido de código e 0 tentativas erradas; no máximo 2 tentativas por IP em 15 min | Não | **Não comunicar** | **Encerrado em 04/12** |
| 04/12/2026 | Exclusão de conta deixava cadastro pendente | **Não.** 0 contas excluídas até hoje; 0 cadastros pendentes sem conta | Não | Não | **Encerrado em 04/12** (nada a apagar) |
| 04/12/2026 | Aceite duplo do convite "junto" (679a0c6) | Não | Não | Não | Encerrado |
