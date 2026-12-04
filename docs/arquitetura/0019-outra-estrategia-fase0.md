# 0019 — Outra estratégia para a taxa de resultado da Fase 0

**Situação:** aceita (04/12/2026). Primeira versão não validada pelo Head de Receita (viés de cobertura, ver abaixo); versão corrigida (757487a) **validada** às 13h22 UTC, com a condição de a tela dizer que janelas vizinhas dividem datas. Pedido do CEO: "não estou contente com a taxa de queda por antecedência; dá para aplicar outra estratégia e trazer resultado melhor?"

## O problema da régua atual

A régua de ADR 0016 mede uma **data fixa**: a pessoa acompanha um dia exato e conta só se o preço daquele dia cair. O app não funciona assim: a pessoa escolhe o **mês inteiro** ou **dias X a Y**, e a medição já consulta pelo **código da cidade** (todos os aeroportos). A régua mede menos do que o produto entrega. Mas trocar a régua para inflar o número seria desonesto. Por isso as medidas ficam **lado a lado**, cada uma com a sua frase na tela.

## As três medidas (mesmas faixas de antecedência; dados de `research_observations`)

1. **Data fixa** (como hoje): o preço daquela data caiu 5% ou mais depois de começar a acompanhar.
2. **Com flexibilidade** (nova): para cada data, a janela de **±3 dias** em volta dela. Resultado: o **menor preço da janela** caiu **5% ou mais E pelo menos R$ 50 por pessoa** abaixo do menor preço da janela no momento de começar, antes da partida (datas que já partiram saem da janela). **O conjunto de datas fica fixo no momento de começar:** só entram as que já tinham preço; uma data medida pela primeira vez depois não conta como queda. Mostra a **economia mediana**, com **um valor por janela distinta** (rota e data), por pessoa e para um grupo de 4.
3. **Acerto da "hora boa"** (nova): quando o preço de uma data, no momento de começar, está no **quartil mais baixo** de tudo o que já medimos na janela (amostra mínima de 12 preços), o sinal "compre agora" **acerta** se aquele preço **não cair 5% ou mais** até a partida. Sempre ao lado da **linha de base sem sinal** (o mesmo acerto para todo momento de começar) e só com **30 janelas fechadas distintas**; antes disso, a coluna não aparece no admin.

Os aeroportos já entram juntos: a medição pede à Travelpayouts pelo código da cidade (SAO = GRU, CGH, VCP; RIO = GIG, SDU), e ela devolve o menor entre eles. Medir aeroporto por aeroporto fica para depois, se for preciso separar.

## Antes (produção, 04/12/2026 13h21 UTC; horizonte de 4 dias; 1.433 mudanças em 518 combinações de rota e data)

| Faixa (7+ dias, parcial = piso) | Data fixa | Com flexibilidade (corrigida) | Primeira versão (errada) |
|---|---|---|---|
| 7 a 20 dias | 5,7% (38/664) | 2,1% (15/712) | 3,4% |
| 21 a 60 dias | 9,3% (69/745) | 9,2% (83/900) | 15,4% |
| 61+ dias | 3,0% (6/203) | 0,4% (1/275) | 15,3% |
| **Total 7+** | **7,0%** (113/1.612) | **5,2%** (99/1.887) | 10,9% |

- **Correção da Receita (bloqueante):** na primeira versão, o "menor depois" usava datas que ainda não tinham preço no momento de começar; uma data medida só depois entrava mais barata e contava como queda. Isso respondia por cerca de metade dos acertos (na faixa de 61+, por quase todos). Com o conjunto fixo, os números batem com os da Receita.
- **Resultado honesto:** com 4 dias de dado, a flexibilidade **não** melhora a taxa; fica abaixo da data fixa em 7 a 20 e em 61+, e empata em 21 a 60. O mínimo de R$ 50 não é a causa (sem ele, 7 a 20 continua igual); a causa é medir o menor preço da janela, que já começa mais baixo e cai menos.
- Janelas distintas (rota e data, 7+ dias): 51 de 428 com queda, todas abertas. Economia mediana, um valor por janela: **R$ 99 por pessoa (R$ 396 para 4)**.
- "Hora boa": 115 de 116 sinais sem queda depois, **contra 93,0% (1.499/1.612) sem sinal nenhum**. 57 janelas, nenhuma fechada; 1.367 casos sem amostra. Não diz nada ainda. O histórico da janela é feito de mudanças de preço, então datas mais voláteis pesam mais no quartil (nota da Receita); o quartil de 25% e o mínimo de 12 são ponto de partida.
- Com 4 dias de medição, nenhuma das três se compara com a meta de 15%. A tela diz isso.

## Para pegar mais quedas

- **Datas próximas a cada 1 h** (passo 2 do ADR 0016, antecipado pelo CEO): pedido de aprovação **#9** na Sala (custo zero; cerca de 1.700 consultas por dia na Travelpayouts, que permite 600 por minuto). Feito pelo caminho auditado depois do sim.
- **Mais fontes:** promoções das companhias só por canais públicos que permitam uso (página ou feed oficial de ofertas), nunca raspando site contra os termos. Fica em pesquisa. As outras APIs da Travelpayouts (por exemplo, preços por mês e as "tendências" de preço) são avaliadas como complemento do cache.

## "Hora boa de comprar" no app

Só vai para o app quando a régua de acerto tiver **30 janelas fechadas distintas** e acerto **claramente acima da linha de base sem sinal**. Mostrar "compre agora" antes disso seria afirmar algo que ainda não medimos.

## Depois

A mesma tabela, com a medição a cada 3 h (ADR 0016) e, se aprovada, a cada 1 h nas datas próximas: em **10/12** e **17/12**, registrada aqui.
