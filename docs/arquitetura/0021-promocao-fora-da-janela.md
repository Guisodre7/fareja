# 0021 — Promoção fora da janela

**Situação:** proposta (05/12/2026). Pedido do CEO (05/12): quando aparecer, na mesma rota, uma tarifa muito mais barata numa data fora da data ou da janela da pessoa, o Raero recomenda também. Exemplo que ele viu: Salvador → Rio, 29/12, R$ 255 na LATAM. Antes de avisar alguém: Receita valida o gatilho; CEO decide se vem ligado por padrão.

## O dado que define o gatilho (produção, 05/12, só leitura; 24 rotas da medição, retratos a cada 6 h, janelas de ±3 dias, 7+ dias de antecedência)

| Gatilho | Quanto dispara |
|---|---|
| Alguma data a até 15 dias da janela custa 10% menos | 55,6% das janelas |
| … 30% menos | 23,5% |
| … 40% menos | 10,5% |
| **Data fora da janela caiu 20% ou mais em 24 h E está 30% ou mais abaixo do menor da janela** | **1,1% dos instantes (7 janelas distintas em 5 dias)** |
| … caiu 15% em 24 h e 20% abaixo | 2,1% (13 janelas) |

"Mais barato fora da janela" é o normal do calendário (sexta x terça, feriado), não promoção: um gatilho só por diferença avisaria metade das viagens. O que o CEO descreveu é uma tarifa que **apareceu ou caiu agora**. Por isso o gatilho tem as duas partes.

## Proposta

1. **Gatilho:** data da mesma rota, fora da janela da viagem, a até 15 dias dela (mesmo mês na primeira versão, ver 5), com 7+ dias de antecedência, cujo preço **caiu 20% ou mais nas últimas 24 h** e que está **30% ou mais abaixo do menor preço da janela** OU **abaixo do preço máximo** que a pessoa definiu.
2. **Prova e conferência:** igual aos avisos normais (ADR 0018): fonte, valor, hora e link guardados; conferência no Google Flights (SerpApi) dentro da cota; sem conferência, o aviso diz isso.
3. **Frequência:** no máximo 1 por viagem a cada 7 dias, e nunca a mesma data duas vezes.
4. **Texto** (voz do DESIGN.md, sem urgência nem "imperdível"): título "Fora das suas datas: {cidade} → {cidade}, {dia}: R$ {preço}"; corpo "Bem abaixo do que você está acompanhando ({dias}: a partir de R$ {menor da janela}). Se der para mudar a data, vale olhar. Preço indicativo: confira no site antes de pagar."
5. **Dados sem cota nova:** a consulta das viagens (Travelpayouts, ADR 0012) já traz o mês inteiro, e o histórico (`target_price_history`) já guarda a mudança. A primeira versão fica no mesmo mês da viagem (custo zero). Datas do mês vizinho (janela perto do começo ou do fim do mês) entram depois, se valer, com uma consulta a mais por viagem.
6. **Link de compra:** o mesmo botão de hoje, para AQUELA data (companhia brasileira com busca verificada, senão Aviasales), com o SubID da viagem.
7. **Escolha da pessoa:** "Avisar também promoções fora das minhas datas", na viagem. **Decisão do CEO:** ligado ou desligado por padrão (pedido na Sala). Recomendação: ligado só para viagens com janela de dias (quem escolheu o mês inteiro já recebe o mês todo), desligado para data fixa.
8. **Medida:** quantas promoções avisadas, quantas confirmadas no Google Flights, cliques e quanto a pessoa economizaria contra a janela. Na Fase 0, à parte das taxas (não entra na régua).

## Testes

Unitários do gatilho (queda de 24 h, distância da janela, 30% e preço máximo, frequência), prova guardada, link da data certa, preferência desligada não avisa; e2e: aviso de promoção aparece na conta com o botão da data dela.
