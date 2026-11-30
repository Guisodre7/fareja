# 0012 — Escopo da Alfa

**Situação:** decidido por padrão, revisável. São as respostas recomendadas às perguntas que o dono ainda não respondeu.

| Pergunta | Decisão padrão |
|---|---|
| Quantas pessoas e viagens? | Até 50 pessoas convidadas, até 3 viagens ativas cada |
| O que a pessoa configura? | Viagem simples: origem, destino, mês ou datas, passageiros, "só voo direto?", "até quanto por pessoa" |
| Como recebe o aviso? | Push. E-mail só para login, convite e assuntos da conta |
| Quem entra no admin? | Só o dono (papel `dono`); papel `leitura` existe para um convidado futuro |
| Plano da Cloudflare | Ver ADR 0008 |

**Por quê.** Viagem simples deixa a consulta compartilhada (0006) quase de graça; 50 pessoas cabem no Access grátis caso seja preciso e mantêm o envio de push dentro do cron (0007). Nada disso é construído para escala grande antes de a Fase 0 provar valor (portão de taxa ≥ 15%).
