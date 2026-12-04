# 0016 — Pegar mais quedas de preço (Fase 0 e avisos)

**Situação:** passo 1 no ar (03/12/2026); passo 2 aprovado pelo CEO pelo botão (pedido #9, 04/12/2026 12h18 UTC) e no ar; passos 3 e 4 propostos.

## Antes (produção, 03/12/2026 ~12h UTC, só leitura; régua nova do pedido 10)

- Medição: 24 rotas × 3 meses, 1.028 mudanças de preço em 440 combinações de rota e data, desde 29/11.
- **Faixa que o produto atende (7+ dias de antecedência):** nenhuma janela fechada ainda. Parcial (piso, só sobe): **≥ 5,9%** com queda de 5% (73 de 1.246 ativações) e **≥ 4,2%** com queda de 10% (52 de 1.246).
- Por faixa, queda de 5%, parcial: 7–20 dias 26/533 (4,9%); 21–60 dias 43/583 (7,4%); 61+ dias 4/130 (3,1%). Última hora (0–6 dias): 0/54 fechadas, 0/154 parciais.
- **Duração de uma queda:** mediana de **6,1 h** em 165 quedas encerradas, e só 1 delas com até 6 h. Isso é sinal de régua grossa, não de mercado: a medição consultava cada rota e mês a cada **6 h**, então uma queda mais curta que isso nem é vista.

## Fatos das fontes

- Data API da Travelpayouts: preços encontrados por usuários da Aviasales nas últimas 48 h, guardados de 2 a 7 dias; recomenda cache de 24 h do nosso lado. Limite de `/v3/prices_for_dates`: 600 pedidos por minuto (desde 14/06/2024). Fontes: [Aviasales Data API](https://support.travelpayouts.com/hc/en-us/articles/203956163), [API rate limits](https://support.travelpayouts.com/hc/en-us/articles/4402565416594).
- Consequência: consultar mais vezes **não** deixa o dado mais novo do que as buscas dos usuários da Aviasales. Mas encurta o atraso entre um preço aparecer no cache e o Raero ver, e permite enxergar quedas curtas.
- SerpApi (Google Flights, preço ao vivo): cota configurada de 200 consultas por mês e 20 por dia. Cara demais para varrer, ótima para **confirmar**.

## Decisão

1. **(No ar) Medição a cada 3 h** em vez de 6 h: 24 × 3 × 8 = 576 consultas por dia, dentro do teto atual de 3 consultas por rodada do agendador e muito abaixo do limite da Travelpayouts. As viagens das pessoas já são consultadas a cada 60 min (ADR 0012).
2. **(No ar, 04/12/2026) Mais perto, mais vezes:** fonte nova `pesquisa-perto` consulta o mês atual e o seguinte a cada 1 h (a consulta da Travelpayouts é por mês, então cobre as datas a menos de 30 dias e um pouco além); a de 3 h fica com os meses seguintes, sem consulta repetida. Desligando `pesquisa-perto` no painel, a de 3 h volta a cobrir tudo. Migration 0019 subiu "Consultas por execução" de 3 para 6, com registro na auditoria. Texto original: depois de 7 dias de dados com 3 h, comparar quantas quedas novas apareceram. Se valer, levar as datas a menos de 30 dias para a cada 1 h. Isso exige subir "Consultas por execução" de 3 para 6 no painel (configuração salva; não custa dinheiro).
3. **(Proposto) SerpApi dirigida:** usar a cota só para confirmar, logo antes de mandar o aviso, uma queda candidata (≥ 5%, 7+ dias, viagem real de alguém). Guardar o resultado (confirmado, diferente ou indisponível) junto do aviso. Junta com o pedido "prova do preço": o app mostra "visto às hh:mm na fonte X" e, quando houver, "confirmado no Google Flights".
4. **(Proposto) Medir o frescor:** guardar a hora da consulta e, quando a fonte informar, a hora em que o preço foi encontrado, para saber quanto atraso vem da fonte e quanto vem de nós.

## Depois (compromisso)

Em **17/12/2026**, medir de novo com o mesmo método e as mesmas faixas: taxa parcial e fechada por faixa, número de quedas vistas por dia, duração mediana e quantas quedas duram até 3 h. Registrar aqui. Se o passo 1 não aumentar as quedas vistas por dia, voltar para 6 h e economizar consultas.
