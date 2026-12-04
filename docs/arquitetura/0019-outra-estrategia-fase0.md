# 0019 — Outra estratégia para a taxa de resultado da Fase 0

**Situação:** proposta (04/12/2026), em validação pelo Head de Receita antes de publicar. Pedido do CEO: "não estou contente com a taxa de queda por antecedência; dá para aplicar outra estratégia e trazer resultado melhor?"

## O problema da régua atual

A régua de ADR 0016 mede uma **data fixa**: a pessoa acompanha um dia exato e conta só se o preço daquele dia cair. O app não funciona assim: a pessoa escolhe o **mês inteiro** ou **dias X a Y**, e a medição já consulta pelo **código da cidade** (todos os aeroportos). A régua mede menos do que o produto entrega. Mas trocar a régua para inflar o número seria desonesto. Por isso as medidas ficam **lado a lado**, cada uma com a sua frase na tela.

## As três medidas (mesmas faixas de antecedência; dados de `research_observations`)

1. **Data fixa** (como hoje): o preço daquela data caiu 5% ou mais depois de começar a acompanhar.
2. **Com flexibilidade** (nova): para cada data, a janela de **±3 dias** em volta dela. Resultado: o **menor preço da janela** caiu **5% ou mais E pelo menos R$ 50 por pessoa** abaixo do menor preço da janela no momento de começar, antes da partida (datas que já partiram saem da janela). Mostra a **economia mediana** nos acertos, por pessoa e para um grupo de 4.
3. **Acerto da "hora boa"** (nova): quando o preço de uma data, no momento de começar, está no **quartil mais baixo** de tudo o que já medimos na janela (amostra mínima de 12 preços), o sinal "compre agora" **acerta** se aquele preço **não cair 5% ou mais** até a partida. Com a data ainda aberta, é um **teto** (ainda pode cair).

Os aeroportos já entram juntos: a medição pede à Travelpayouts pelo código da cidade (SAO = GRU, CGH, VCP; RIO = GIG, SDU), e ela devolve o menor entre eles. Medir aeroporto por aeroporto fica para depois, se for preciso separar.

## Antes (produção, 04/12/2026 ~13h UTC; horizonte de 4 dias; 1.418 mudanças em 518 combinações de rota e data)

| Faixa (7+ dias, parcial = piso) | Data fixa | Com flexibilidade |
|---|---|---|
| 7 a 20 dias | 5,7% (38/664) | 3,4% (24/712) |
| 21 a 60 dias | 9,3% (69/745) | **15,4%** (139/900) |
| 61+ dias | 3,0% (6/203) | **15,3%** (42/275) |
| **Total 7+** | **7,0%** (113/1.612) | **10,9%** (205/1.887) |

- Economia mediana nos acertos com flexibilidade: **R$ 116 por pessoa (R$ 464 para 4)**.
- Na faixa de 7 a 20 dias, a flexibilidade dá **menos**, porque o mínimo de R$ 50 corta quedas pequenas em preços baixos. Isso é dito na tela, não escondido.
- "Hora boa": 115 acertos em 116 sinais (teto, datas abertas). **Não vale nada ainda**: nenhuma data com sinal partiu, e 1.367 casos ficaram sem amostra. Só vira número com janelas fechadas.
- Com 4 dias de medição, nenhuma das três se compara com a meta de 15%. A tela diz isso.

## Para pegar mais quedas

- **Datas próximas a cada 1 h** (passo 2 do ADR 0016, antecipado pelo CEO): pedido de aprovação **#9** na Sala (custo zero; cerca de 1.700 consultas por dia na Travelpayouts, que permite 600 por minuto). Feito pelo caminho auditado depois do sim.
- **Mais fontes:** promoções das companhias só por canais públicos que permitam uso (página ou feed oficial de ofertas), nunca raspando site contra os termos. Fica em pesquisa. As outras APIs da Travelpayouts (por exemplo, preços por mês e as "tendências" de preço) são avaliadas como complemento do cache.

## "Hora boa de comprar" no app

Só vai para o app quando a régua de acerto tiver **janelas fechadas suficientes** (mesmo critério do selo: 30) e acerto bom. Mostrar "compre agora" antes disso seria afirmar algo que ainda não medimos.

## Depois

A mesma tabela, com a medição a cada 3 h (ADR 0016) e, se aprovada, a cada 1 h nas datas próximas: em **10/12** e **17/12**, registrada aqui.
