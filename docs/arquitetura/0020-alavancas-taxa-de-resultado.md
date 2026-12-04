# 0020 — Taxa de resultado o mais alta possível, sem inflar a régua

**Situação:** método validado pelo Head de Receita com 4 correções (04/12/2026, 23h13 UTC), incorporadas abaixo. Coleta paralela de B autorizada; nenhum número de A ou B vai para a tela antes de passar pela Receita. Pedido do CEO: "a taxa de resultado mais alta possível, com data fixa e com flexibilidade; se for possível, eu quero".

## Regra de todas as alavancas

1. **Mudar o produto ou a coleta, nunca a régua.** A conta da taxa (ADR 0016, 0019) continua a mesma; o que muda é quantas quedas reais a gente enxerga e avisa.
2. **Antes e depois com o mesmo método**, na tabela "Evolução dia a dia" do admin (no ar desde 04/12), por faixa de antecedência.
3. **Amostragem igualada:** toda coleta nova entra também como coleta separada, e a comparação usa só o que as duas versões mediram nas mesmas rotas, datas e horários. Foi assim que a Receita achou o viés de cobertura da flexibilidade (ADR 0019): uma data medida só depois parecia queda.
4. **Validação da Receita** antes de publicar qualquer número novo.

## Alavancas, em ordem de custo

| # | Alavanca | O que muda | Custo | Como medir |
|---|---|---|---|---|
| A | **Hora em hora nas datas próximas** | no ar desde 04/12 (#9) | zero | quedas vistas por dia e duração mediana, antes (29/11–03/12) e depois (05/12–17/12), só nos meses 0 e 1 |
| B | **Preço por aeroporto nas rotas de cidade** | hoje a Travelpayouts devolve o menor da cidade (SAO = GRU, CGH, VCP). Consultar também cada aeroporto mostra quedas que o mínimo da cidade esconde | zero (Data API); 3× consultas nas rotas de SAO e RIO | coleta paralela por 14 dias; taxa "cidade" x "melhor aeroporto" nas mesmas datas e horários |
| C | **Outro endpoint da Travelpayouts como segunda opinião** (preços do mês e "tendências") | cache diferente, às vezes mais fresco | zero | para cada queda vista por uma, quanto tempo antes a outra viu; só entra se antecipar quedas |
| D | **Alvos que o produto usa de verdade** (janela de dias da viagem e aeroportos) | a medição passa a ter, além da data fixa, o "melhor preço da janela da viagem" | zero | mesma régua de flexibilidade da 0019, com o conjunto de datas fixo no início |
| E | **Promoções das companhias** | só canal público que permita uso (página ou feed oficial de ofertas); nunca raspar contra os termos | a pesquisar | quantas promoções coincidem com quedas que a Travelpayouts não viu |
| F | **"Hora boa de comprar"** | sinal no app | zero | só com 30 janelas fechadas e acerto claramente acima da linha de base sem sinal (0019) |

## Correções da Receita (valem para todas as alavancas)

1. **B, alvo definido antes de medir.** A pessoa aceita qualquer aeroporto da cidade, então o preço dela é o **menor entre os aeroportos** naquele instante. Base = menor entre os aeroportos que tinham preço no momento de começar (conjunto fixo, como na 0019). Acerto = esse menor ficar 5% **e** R$ 50 abaixo da base. Não conta "algum aeroporto caiu". Comparação só nos (rota, data, horário) em que a consulta por cidade **e** a por aeroporto devolveram preço. Junto, a contagem de vezes em que o menor por aeroporto ficou abaixo do menor da cidade no mesmo horário (é o que mostra se o cache da cidade esconde preço).
2. **A, sem comparar períodos diferentes.** No mesmo período, a série de hora em hora é afinada para a grade antiga de 3 h (só os pontos dos horários antigos); mesma régua nas duas, por faixa. A diferença é o efeito da alavanca. Sempre com a duração mediana das quedas novas (queda de menos de 1 h quase ninguém compra).
3. **Decisão registrada antes de coletar** (tabela abaixo).
4. **"Taxa mais alta possível" = enxergar mais quedas reais.** O número que vai ao CEO é sempre a mesma régua (0016/0019) com a coleta nova, ao lado da antiga.

## Decisão registrada antes de coletar

| Alavanca | Medida | Amostra mínima | Fica se |
|---|---|---|---|
| A (hora em hora) | atende 7+, data fixa e flex; hora em hora x mesma série afinada para 3 h, mesmo período | 30 janelas fechadas distintas por medida | ganho ≥ +2 pontos e intervalo de 95% (bootstrap por janela) acima de zero, com duração mediana das quedas novas ≥ 1 h |
| B (aeroportos) | atende 7+, data fixa e flex, alvo = menor entre aeroportos (conjunto fixo); só (rota, data, horário) com as duas consultas | 30 janelas fechadas distintas; para as abertas, 200 janelas distintas, só como sinal | ganho ≥ +2 pontos e IC 95% acima de zero; e o menor por aeroporto abaixo do da cidade em pelo menos 5% dos horários comparados |
| C, D, E, F | como na tabela acima | 30 janelas fechadas distintas | ganho ≥ +2 pontos e IC 95% acima de zero; F, acerto claramente acima da linha de base sem sinal |

Uma alavanca por vez entra em produção; as que não passarem saem, e o resultado fica registrado aqui mesmo assim.

## O que não fazer

- Baixar o mínimo de 5% ou de R$ 50 para a taxa subir.
- Contar como queda uma data, aeroporto ou fonte medida pela primeira vez depois do início.
- Mostrar ao usuário taxa de uma alavanca que ainda não passou pela Receita.

## Próximo passo

Começar por **B** (maior chance de quedas novas, custo zero), como coleta paralela de 14 dias, sem mudar o que o app mostra. Resultado registrado aqui e no diário.

## B em coleta (desde 05/12/2026)

- Liga/desliga: variável `MEDICAO_AEROPORTOS` ("1") no `wrangler.jsonc`. Migration 0022 (`research_airport_slots`).
- Na mesma tarefa da medição por cidade (mesmo horário), só na grade de 3 em 3 h (00h, 03h, … UTC) e só se a cidade respondeu: consulta cada aeroporto da cidade (SAO = GRU, CGH, VCP; RIO = GIG, SDU; BHZ = CNF, PLU) e grava uma foto por horário: o menor preço por data da cidade e de cada aeroporto (null = não respondeu ou veio vazio; o horário não conta para ele).
- As chamadas por aeroporto têm cota própria (`pesquisa-aeroportos`: 200 por hora, 1.600 por dia), para não tirar vaga da medição por cidade, que é a régua. Limite de uso ou credencial recusada param a coleta e pausam a fonte.
- A análise segue a correção 1 da Receita, sobre as fotos: alvo = menor entre aeroportos com preço no início (conjunto fixo), comparação só nos horários em que cidade e aeroportos responderam, e a contagem de horários em que o menor por aeroporto ficou abaixo do da cidade. Primeira leitura com 14 dias (19/12/2026), para a Receita.
