# Aquisição de usuários do Raero — estratégia e anúncios

Atualizado em 01/12/2026; decisão de canal em 05/12/2026 (abaixo). Lido junto com `docs/agentes/contexto-raero.md`. Tudo que é número de mercado aqui está marcado como **hipótese a medir**: nada foi inventado como fato.

> **Decisão do CEO, 05/12/2026:** os clientes vêm do **tráfego pago** (Meta Ads e Google Ads). Inbound/orgânico e parcerias não são canal; seguidores e posts não são meta. O Instagram @raero.app é **vitrine mínima** (9 posts fixos, publicados à mão). Na seção 4, os itens 2 (conteúdo), 4 (grupos) e 7 (imprensa e criadores) ficam **suspensos**; o item 1 (indicação "acompanhar junto", dentro do produto) continua, porque baixa o custo por ativado do pago. A ordem de execução da seção 7 passa a ser: UTM (feito) → **teste de Meta Ads para a lista de espera** (com o sim do CEO para a verba) → páginas de rota → Google Ads de cauda longa → decidir escalar pelo custo por ativado. Plano detalhado: `docs/empresa/areas/marketing-plano-lancamento.md`, seção 0.

## 1. A conta que manda em tudo

O Raero só ganha quando alguém **compra pelo link**. Então o quanto dá para pagar por um usuário (CAC máximo) sai desta conta:

```
receita por usuário no ano = (% de usuários que compram pelo link no ano)
                            × (compras por ano de quem compra)
                            × (valor médio da compra)
                            × (comissão média %)
CAC máximo = receita por usuário no ano × margem que você aceita (ex.: 50%)
```

**EXEMPLO (hipóteses, não dados):** 30% compram pelo link uma vez no ano; compra de uma família de 4 = R$ 2.400; comissão média 2,5% → R$ 60 por compra → R$ 18 por usuário por ano → com 50% de margem, **CAC máximo ≈ R$ 9**.

O que isso ensina, mesmo com números ainda incertos:
- **Anúncio pago sozinho dificilmente se paga** num produto grátis de comissão baixa. O pago serve para **acender** canais que depois andam sozinhos (indicação, conteúdo, busca), e para medir.
- As alavancas que mais mexem na conta são **% que compra pelo link** (produto: aviso certo na hora certa) e **comissão média** (Awin com GOL/Azul paga mais que a Aviasales). Por isso Awin aprovado vem antes de escalar anúncio.
- **Cada usuário traz a família**: uma viagem tem 3 ou 4 pessoas. Se cada viagem convidar mais um parente para acompanhar, o CAC efetivo cai pela metade. É a alavanca nº 1 de crescimento barato.

**Primeira tarefa do Analista quando houver dados:** trocar o EXEMPLO por números medidos (cliques em ofertas → compras informadas pelos painéis de afiliado).

## 2. O funil e o que medir

| Etapa | Evento | Onde medir |
|---|---|---|
| Viu o anúncio | impressão, clique | Meta/Google |
| Entrou na lista | `waitlist` (com `utm_source/medium/campaign` gravados) | D1 |
| Convidado → criou conta | `invites` aceito, `users` | D1 |
| **Ativou** | criou 1 viagem **e** ligou o push | D1 (`trips`, `push_subscriptions`) |
| Recebeu aviso útil | `trip_alerts` | D1 |
| Clicou para comprar | `offer_clicks` (SubID por pessoa/viagem) | D1 |
| Comprou | relatório do afiliado (SubID) | Travelpayouts / Awin |
| Indicou | convite de parente aceito | D1 (a construir) |

**Métrica que decide o anúncio:** custo por **pessoa ativada** (não por cadastro). Lead barato que não ativa é dinheiro jogado fora.

## 3. Rastreio sem quebrar a LGPD (pré-requisito técnico dos anúncios)

Hoje a política de privacidade diz que o site **não usa pixel nem rastreio de terceiros**. Antes do primeiro real em anúncio:
1. **UTM em todo link de anúncio** e gravar `utm_*` junto com a entrada na lista de espera (no servidor, sem cookie de terceiro). Isso já dá custo por cadastro e por ativação por campanha, cruzando com o gasto.
2. **Meta Conversions API (servidor) só com consentimento:** enviar o evento "Lead" pelo Worker, com e-mail em hash, apenas de quem marcou a caixa de consentimento de marketing. Atualizar a política de privacidade antes (o agente Jurídico revisa).
3. **Sem o pixel do navegador** na fase inicial: menos dado para o algoritmo da Meta, mas coerente com a promessa da marca. Revisitar se o custo por ativação ficar ruim e houver consentimento.
4. Google Ads: conversão importada por upload offline (cadastros com `gclid` guardado), também com consentimento.

## 4. Canais, em ordem de custo

1. **Indicação dentro do produto (grátis):** "Quem mais vai nessa viagem? Convide para acompanhar o preço junto." Cada convite aceito = um usuário a custo zero. Construir junto com a Alfa.
2. **Conteúdo com dado próprio (grátis, é o diferencial):** a medição da Fase 0 gera fatos reais todo dia ("Salvador → São Paulo em julho caiu X% entre tal e tal data", "preços assim duraram cerca de N horas nesta rota"). Ninguém mais tem esse dado com essa honestidade. Vira post, reels, story e página.
3. **SEO de rotas (grátis, lento, duradouro):** uma página por rota do corredor (ex.: "Passagem Salvador → São Paulo: quando o preço costuma cair"), com histórico real e um botão "vigiar esta rota". Busca de intenção alta ("passagem barata recife são paulo julho").
4. **Grupos e comunidades (grátis):** grupos de nordestinos em SP/RJ, de famílias, de formaturas. Conteúdo útil, não spam.
5. **Meta Ads (pago):** para alcançar a família que não procura ativamente. Ver seção 5.
6. **Google Ads de busca (pago):** intenção alta, mas leilão caro em "passagem"; usar só termos de cauda longa (rota + mês + "alerta"/"quando comprar"). Nunca nome de companhia.
7. **Imprensa e criadores (grátis a barato):** pauta com dado próprio ("quanto o preço da passagem para o São João cai") e criadores nordestinos em SP.

**Referências qualitativas do setor (sem números):** serviços de alerta de passagem que cresceram fora do Brasil apoiaram-se em indicação, conteúdo/newsletter com achados reais e imprensa, mais do que em anúncio pago; no Brasil, os maiores sites de promoção de passagem cresceram com conteúdo e redes sociais. O Agente de Pesquisa confirma com fontes antes de citar qualquer um em material público.

## 5. Meta Ads — como rodar o primeiro teste

**Objetivo:** aprender custo por ativação, não "escalar".

- **Verba de teste:** R$ 1.500 a R$ 3.000 no total (do plano de negócio), em 3 a 4 semanas. Só com o "sim" do dono.
- **Campanha:** objetivo "Cadastros" (Leads) apontando para raero.com.br com UTM; **público amplo** (Brasil, 25–55 anos, sem empilhar interesses): hoje o algoritmo acha o público pelo **criativo**, então quem segmenta é a mensagem. Uma campanha, um conjunto, 6 a 10 criativos.
- **Criativos (o que de fato se testa):** 3 ângulos × 2 a 3 formatos.
  - Ângulo **família/saudade:** "Vai ver a família no São João? Deixa o Raero de olho no preço." Voz próxima, nordestina, reencontro no aeroporto.
  - Ângulo **conta da família:** "R$ 100 a mais por pessoa, em 4, são R$ 400. O Raero avisa quando cai."
  - Ângulo **tempo:** "Pare de abrir 5 sites por dia. O Raero olha por você."
  - Formatos: vídeo vertical 9:16 (tela do celular recebendo o aviso, com valores marcados como EXEMPLO), estático 4:5 com a régua da marca, carrossel "como funciona".
- **Regra de corte:** depois de ~R$ 150 por criativo, desligar os piores em custo por cadastro; depois de 2 semanas, julgar pelo **custo por ativação**.
- **Calendário (Brasil):** anunciar **antes** da compra, não na viagem. São João (junho) e férias de julho → anunciar de março a maio. Natal/Ano-Novo e férias de janeiro → anunciar de agosto a outubro. Dezembro é tarde para Natal.
- **Políticas:** a Meta revisa anúncio de viagem e finanças; nada de prometer economia garantida. O agente Jurídico revisa todo criativo antes.

## 6. Google Ads — busca de cauda longa

- Palavras: "alerta de preço passagem", "quando comprar passagem [rota]", "passagem [cidade] [cidade] [mês] barata" para as rotas do corredor. Correspondência de frase; lista de negativas com nomes de companhias, "milhas", "emprego", "grátis".
- Anúncio leva para a página da rota (seção 4.3), não para a home.
- Começar só depois das páginas de rota existirem.

## 7. Ordem de execução recomendada

1. Awin aprovado + GOL/Azul pedidos (melhora a comissão).
2. UTM gravada na lista de espera + política de privacidade revisada (pré-requisito).
3. Indicação "convide quem vai na viagem" no app.
4. Rotina de conteúdo com dado da Fase 0 (Instagram) — orgânico primeiro, 4 semanas.
5. Páginas de rota (SEO).
6. Teste de Meta Ads (seção 5), com o "sim" do dono para a verba.
7. Google Ads de cauda longa nas páginas de rota.
8. Decidir escalar ou não pelo custo por ativação e pela receita por usuário medida.
