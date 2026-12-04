# 0018 — Vendedores na ordem certa para a família brasileira

**Situação:** aceita (decisão do CEO, 03/12/2026). Fase 1 no ar; fase 2 proposta, com custo levado ao CEO.

## Contexto

O CEO testou o botão de compra. A Aviasales abriu o voo certo, mas **em inglês e em dólar**. A aviasales.com só tem inglês e russo (ADR 0017), e os vendedores que ela mostra primeiro (Kiwi, Trip.com, Wingie) cobram em dólar. A família brasileira confia em GOL, Azul e LATAM e paga em reais, Pix ou parcelado. Mas o CEO **não quer esconder** um vendedor estrangeiro quando ele for mais barato.

## O que foi verificado (03/12/2026)

- **Links com rota e data nos sites das companhias:** GOL, Azul e LATAM **não documentam** nenhum formato (busca na web: só aparecem endereços internos em e-mails antigos, sem garantia). Montar esses links seria apostar em formato não documentado, que pode quebrar sem aviso.
- **Volume hoje (produção, só leitura):** 1 viagem ativa, 1 aviso enviado no total. Nas datas com preço, a companhia do menor preço é GOL em 15 de 19, LATAM em 3 e Azul em 1.
- **SerpApi:** a busca do Google Flights (`gl=br`, `hl=pt-BR`, `currency=BRL`) traz preço por companhia em reais. As opções de reserva (incluindo o site da própria companhia) exigem uma **segunda** busca com `booking_token` ([documentação](https://serpapi.com/google-flights-booking-options)). Preços públicos ([serpapi.com/pricing](https://serpapi.com/pricing), conferir antes de contratar): grátis 250 buscas por mês; Starter US$ 25 por 1.000; Developer US$ 75 por 5.000. Hoje a configuração limita a SerpApi a 200 por mês e 20 por dia, **divididas** com o painel antigo.

## Decisão

### Fase 1 (no ar, sem custo)
- Quando o menor preço é de voo **GOL, Azul ou LATAM**, o botão principal é **"Comprar no site da GOL"**. Como não há link documentado, o site abre na página inicial, e a tela diz exatamente o que preencher: "Salvador → São Paulo, só ida, 9 de dez., 2 adultos e 1 criança. Lá o preço é em reais e pode ser diferente do visto aqui."
- O preço visto na Aviasales **continua à mostra**, num botão secundário: "Ver o preço de R$ X na Aviasales", com o aviso de que o site é em inglês e alguns vendedores cobram em dólar (IOF e câmbio).
- Voo de companhia estrangeira: só o botão da Aviasales, com o mesmo aviso.
- **Awin pronta atrás de configuração:** com `AWIN_AFFILIATE_ID` e `AWIN_MIDS` (`{"G3":"<id do anunciante>"}`), o clique passa por `awin1.com/cread.php?awinmid=…&awinaffid=…&ued=<site>&clickref=c<viagem>`. Sem isso, vai direto ao site.
- Cliques registrados como `cia` (ou `cia-awin`), separados dos da Aviasales.

### Fase 2 (proposta)
1. **Confirmar antes de avisar:** quando uma queda vira candidata a aviso, uma busca na SerpApi (Google Flights, BRL) para aquela rota e data traz o preço **da própria companhia** e o mais barato entre todos. O resultado (valor, hora e fonte) fica guardado com o aviso: é a **prova do preço**.
2. **Os dois preços às claras no cartão:** "R$ X por pessoa no site da GOL (em reais, conferido às hh:mm)" e "Mais barato em outro vendedor: R$ Y (vendedor; cobra em dólar, com IOF e câmbio): economia de R$ Z para o grupo".
3. **Limite para o mais barato ir para o destaque:** economia de **8% ou mais, ou R$ 50 ou mais por pessoa**, o que vier primeiro. Abaixo disso, a companhia brasileira fica em primeiro, porque a diferença não paga o risco do câmbio e do IOF. Acima, o mais barato vai para o destaque, com o aviso de cobrança em dólar. **Nunca esconder o mais barato.**
4. **O aviso usa o menor preço que a pessoa consegue pagar** e diz onde está ("R$ 380 no site da GOL" ou "R$ 340 na Aviasales, vendedor X, em dólar").
5. Link com rota e data no site da companhia: só se a SerpApi trouxer a opção de reserva da própria companhia (segunda busca). Caso contrário, continua a página inicial com o que preencher.

## Custo da fase 2 (levado ao CEO em aprovações; nada contratado)

- **1 busca por confirmação** (preço por companhia), mais **1** se quisermos o link de reserva da companhia: de 1 a 2 buscas por aviso.
- **Grátis (250 por mês, divididos com o painel antigo):** de ~100 a ~200 confirmações por mês, se o painel antigo deixar de usar a SerpApi; hoje sobra menos. O volume atual (1 aviso no total) cabe com folga.
- **Para cobrir todos os avisos quando o app crescer:** cada pessoa ativa gera, pela taxa medida na Fase 0 (≥ 5,9% das ativações com queda de 5%), algo da ordem de **1 a 4 avisos por mês por viagem** (com o silêncio de 6 h e o limite por pessoa). Com 300 viagens ativas, são ~300 a 1.200 avisos, ou seja, 600 a 2.400 buscas por mês: **Starter (US$ 25, 1.000)** até ~500 avisos; **Developer (US$ 75, 5.000)** até ~2.500 avisos.
- Até o CEO decidir: confirmação só dentro da cota grátis; sem cota, o aviso sai sem a confirmação e diz isso.

## Correção da fase 1 (03/12/2026, regra "nunca página inicial")

- A primeira versão abria a **página inicial** da companhia como botão principal. Isso fere a regra do CEO: a pessoa não pode ter de redigitar a busca. Foi corrigido.
- **Teste dos formatos de busca preenchida** (usados por metabuscadores, sem documentação oficial), num navegador real (Chromium) daqui, rota SSA → CGH, 20/12/2026:

| Companhia | Formato testado | Resultado |
|---|---|---|
| Azul | `voeazul.com.br/br/pt/home/selecao-voo?c[0].ds=…&c[0].std=MM/DD/AAAA&c[0].as=…&p[0].t=ADT…&cc=BRL` | **Não verificado:** 403 "Access Denied" (Akamai) |
| GOL | `b2c.voegol.com.br/compra/busca-parceiros?pv=br&tipo=DF&de=…&para=…&ida=DD-MM-AAAA&ADT=…` | **Não verificado:** 403 "Access Denied" (Akamai) |
| LATAM | `latamairlines.com/br/pt/oferta-voos?origin=…&outbound=AAAA-MM-DDT12:00:00.000Z&…&trip=OW` | **Não verificado:** 403 ("Por motivos de seguridad…") |

- Os três sites bloqueiam acesso automatizado a partir de data centers. Os servidores do GitHub (CI) também são data center, então o teste automático lá teria o mesmo bloqueio. Não tentamos contornar o bloqueio.
- **Regra no ar:** sem formato conferido, o botão principal é **o voo na Aviasales** (página do bilhete). A companhia fica como secundário: "Prefiro o site da GOL", que abre a página inicial e diz o que escolher lá.
- **Os três formatos estão prontos no código** (`airlineSearchUrl`) atrás da chave `CIAS_VERIFICADAS` (ex.: `"G3,AD,LA"` em `wrangler.jsonc → vars`). A companhia só entra na lista depois de alguém abrir o link num navegador de verdade (celular ou Chrome) e ver a lista de voos da rota e da data certas. Daí ela vira o botão principal, com a busca preenchida, e o preço da Aviasales continua à mostra.
- O e2e falha se o botão principal não for o voo (rota e data).

## Fase 2 sem gasto (correção da sessão principal)

- O volume atual cabe na cota grátis da SerpApi, então não há gasto a aprovar agora. A fase 2 pode ser feita **dentro da cota grátis**, com um teto que nunca a ultrapasse. A aprovação fica só para o dia de subir para um plano pago. O pedido #1 na Sala foi ajustado para dizer isso.

## Fase 2 no ar (03/12/2026, dentro da cota grátis)

- **Antes de cada aviso**, uma busca no Google Flights pela SerpApi (`gl=br`, `hl=pt-BR`, `currency=BRL`, 1 adulto, só ida). Cidade com vários aeroportos vira a lista deles (ex.: SAO → GRU, CGH, VCP).
- **Teto:** a conta soma o uso antigo da SerpApi (painel, parado desde 12/11) e as conferências, e para em **230 por mês** (abaixo das 250 grátis). Ainda há 15 por dia e 6 por hora. Sem cota, sem chave ou com erro, o aviso sai mesmo assim e diz: "Preço visto na Aviasales; não deu para conferir em tempo real agora."
- **Prova do preço** (migration 0014, `price_proofs`, ligada ao aviso por `trip_alerts.proof_id`): fonte, valor, hora em que foi visto, link do bilhete, companhia e o resultado da conferência (confirmado, diferente, sem cota, sem dado, erro ou desligado), com o menor preço do Google, o da companhia brasileira e o link do Google Flights.
- **O aviso diz onde está o preço:**
  - "R$ 355 por pessoa no site da GOL, em reais (conferido no Google Flights às 14:02)", quando a companhia brasileira está a menos de 8% e menos de R$ 50 do mais barato;
  - senão, "O mais barato (R$ 330) está na Aviasales, em que alguns vendedores cobram em dólar. No site da GOL: R$ 355.";
  - se o Google mostrar mais de 10% acima: "o preço pode ter mudado".
- **No cartão:** "✓ Conferido no Google Flights às hh:mm", com os dois preços (o da companhia em reais e o mais barato, com a economia para o grupo) e "Visto em … na fonte". Com busca preenchida conferida e sem economia grande, o botão principal é o da companhia; com economia de 8% ou R$ 50 por pessoa, o mais barato vai para o destaque. O mais barato nunca some.

## Conferência num navegador de verdade (CEO pelo Claude in Chrome, 03/12/2026)

- **GOL:** a busca preenchida abriu a lista certa (SSA → CGH, 20/12, 1 adulto), com preço em reais no site da própria companhia. **Ligada.**
- **LATAM:** abriu a lista certa. **Ligada.**
- **Azul:** "Ops! Tivemos um problema", resumo vazio. **Continua secundária** (página inicial, com o que preencher).
- `CIAS_VERIFICADAS = "G3,LA"` em `wrangler.jsonc`. A conferência foi com **aeroporto** (CGH): quando a viagem usa **código de cidade** (SAO, RIO, BHZ…), esse formato não foi conferido, então o botão principal continua sendo a Aviasales.
