# 0021 — Promoção fora da janela

**Situação:** gatilho validado pela Receita com 5 correções (05/12/2026, 14h35 UTC), incorporadas abaixo; números da recontagem validados pela Receita em 06/12 (conferiu 2 dos 5 casos na medição). Implementado e desligado até a decisão do CEO sobre o padrão. Pedido do CEO (05/12): quando aparecer, na mesma rota, uma tarifa muito mais barata numa data fora da data ou da janela da pessoa, o Raero recomenda também. Exemplo que ele viu: Salvador → Rio, 29/12, R$ 255 na LATAM. Antes de avisar alguém: Receita valida o gatilho; CEO decide se vem ligado por padrão.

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

1. **Gatilho (com as correções da Receita):** data da mesma rota, fora da janela da viagem, a até 15 dias dela (mesmo mês na primeira versão, ver 5), com 7+ dias de antecedência, que:
   - tinha preço observado nas 24 h anteriores e **caiu 20% ou mais** desde então (data que aparece pela primeira vez, ou volta depois de sumir, não "caiu" e não dispara);
   - E está **30% ou mais e pelo menos R$ 50 por pessoa abaixo do menor preço da janela**, OU está **abaixo do teto da pessoa E abaixo do menor preço da janela** (abaixo do teto mas acima da janela não economiza nada).
2. **Prova e conferência:** igual aos avisos normais (ADR 0018): fonte, valor, hora e link guardados; conferência no Google Flights (SerpApi) dentro da cota; sem conferência, o aviso diz isso.
3. **Frequência:** no máximo 1 por viagem a cada 7 dias, e nunca a mesma data duas vezes.
4. **Texto** (voz do DESIGN.md, sem urgência nem "imperdível"): título "Fora das suas datas: {cidade} → {cidade}, {dia}: R$ {preço}"; corpo "Bem abaixo do que você está acompanhando ({dias}: a partir de R$ {menor da janela}). Se der para mudar a data, vale olhar. Preço indicativo: confira no site antes de pagar."
5. **Dados sem cota nova:** a consulta das viagens (Travelpayouts, ADR 0012) já traz o mês inteiro, e o histórico (`target_price_history`) já guarda a mudança. A primeira versão fica no mesmo mês da viagem (custo zero). Datas do mês vizinho (janela perto do começo ou do fim do mês) entram depois, se valer, com uma consulta a mais por viagem.
6. **Link de compra:** o mesmo botão de hoje, para AQUELA data (companhia brasileira com busca verificada, senão Aviasales), com o SubID da viagem.
7. **Escolha da pessoa:** "Avisar também promoções fora das minhas datas", na viagem. **Decisão do CEO:** ligado ou desligado por padrão (pedido na Sala). Recomendação: ligado só para viagens com janela de dias (quem escolheu o mês inteiro já recebe o mês todo), desligado para data fixa.
8. **Medida:** quantas promoções avisadas, quantas confirmadas no Google Flights, cliques e quanto a pessoa economizaria contra a janela. Na Fase 0, à parte das taxas (não entra na régua).

## Regra de desligar (registrada antes de ligar)

Nas 2 primeiras semanas: fração dos avisos confirmados na SerpApi e fração em que o preço ainda estava lá no clique (`offer_clicks.via` + preço). **Menos de 50% confirmados: o gatilho desliga e volta para a Receita.** As 2 semanas contam a partir do primeiro aviso real.

Observações da Receita para a tela: é pouco frequente (5 datas-promoção em 5 dias, todas de SAO), então nada de prometer frequência; a promoção acaba (SAO-JPA 11/01 voltou de R$ 509 para R$ 1.035 depois de ~66 h), então "confira no site antes de pagar" é obrigatório no aviso e no cartão (já está nos dois).

## Testes

Unitários do gatilho (data nova a R$ 200 não avisa; queda de 24 h; abaixo do teto mas acima da janela não avisa; menos de R$ 50 não avisa; distância da janela, 30% e preço máximo, frequência), prova guardada, link da data certa, preferência desligada não avisa; e2e: aviso de promoção aparece na conta com o botão da data dela.

## Implementado, desligado (06/12/2026)

- `src/promo.ts` (gatilho com as correções 1 a 3; testes em `test/promo.test.ts`), envio em `src/targets.ts` (prova, conferência compartilhada com os avisos, push, `trip_alerts.tipo = 'promo'`, `trips.last_promo_at`), cartão "Promoção fora das suas datas" com o botão daquela data e a escolha "Avisar também promoções fora das minhas datas" (`POST /api/app/viagens/:id/promo`). Migration 0023.
- Preço anterior só de 48 h a 24 h atrás (o histórico não grava quando uma data some).
- **Desligado** até: "validado" da Receita para os números da recontagem e decisão do CEO sobre o padrão. Liga com `PROMO_FORA_JANELA="1"` e `PROMO_PADRAO` = "todos" | "janela" | "nenhum" no `wrangler.jsonc`. Admin: `promos7d` à parte dos avisos de queda.
