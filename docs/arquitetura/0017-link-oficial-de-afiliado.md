# 0017 — Link oficial de afiliado (rastreador da Travelpayouts)

**Situação:** aceita e no ar (pedido do CEO, 03/12/2026).

## Contexto

O botão "Ver no site de compra" levava direto à Aviasales com `marker=ID.SubID` na URL. Num teste, a Aviasales redirecionou o endereço e apagou `t=` e `marker`. A comissão dependia só de a Aviasales guardar o marker antes desse redirecionamento, e daqui não dava para confirmar. O link curto que o CEO gerou no painel (aviasales.tpk.ro) passa pelo rastreador da Travelpayouts, que registra o clique antes.

## Verificado em 03/12/2026 (chamadas reais, sem dado de usuário)

- `POST https://api.travelpayouts.com/links/v1/create`, cabeçalho `X-Access-Token` (o mesmo token da Data API), corpo `{"trs":608860,"marker":798092,"shorten":false,"links":[{"url":"<destino>","sub_id":"t1"}]}`. Resposta: `result.links[0].code = "success"` e `partner_url = https://tp.media/r?campaign_id=100&marker=798092&p=4114&sub_id=t1&trs=608860&u=<destino>`. A resposta leva ~0,1 s.
- `trs` 608860 é o projeto Raero (a API aceitou, e é o mesmo do link curto do CEO).
- Seguindo os redirecionamentos (`curl -IL`): `tp.media/r?...` responde 302 para `https://www.aviasales.com/search/SSA0912CGH1?marker=798092.Zz2…-798092&currency=brl&locale=pt&t=G3_teste`. O destino final mantém a rota, a data, os passageiros, o bilhete (`t=`), a moeda e o idioma, e ganha o marker com o identificador do clique.
- Documentação: [API for Travelpayouts partner links](https://support.travelpayouts.com/hc/en-us/articles/25289759198226-API-for-Travelpayouts-partner-links). A página do help center fica atrás de verificação anti-robô; o formato foi confirmado na própria API.

## Decisão

- O clique (`/api/app/ir/:id` no app e `/api/go/:id` no painel) pede o link oficial à API com `sub_id` (`t<id da viagem>` ou `o<id da oferta>`) e redireciona para o `tp.media`. O destino vai **sem** marker, porque o rastreador põe o dele.
- **Reserva:** se faltar configuração (`TRAVELPAYOUTS_TRS`, token ou marker), se a API falhar ou passar de 1,5 s, o clique usa o link direto de antes (`marker=ID.SubID`) e registra `link_oficial_indisponivel` no log. O botão nunca quebra.
- Só para endereços da Aviasales. Outros (Google Flights do painel) seguem como estão.
- **Reais e português:** o destino leva `currency=brl&locale=pt`. A Aviasales mantém esses parâmetros no redirecionamento. Se a página os honra (preço em R$ e textos em português), só um teste no celular confirma: fica em pendências.
- `TRAVELPAYOUTS_TRS` fica em `wrangler.jsonc → vars` (não é segredo).

## Consequências

- Os cliques aparecem nas estatísticas da Travelpayouts por `sub_id` (viagem ou oferta), não mais só pelo sufixo do marker.
- Um pedido a mais por clique (~0,1 s). Se a API cair, o clique continua funcionando pelo formato antigo.

## Atualização (03/12/2026, teste do CEO e leitura da página)

- O CEO abriu o link: a Aviasales veio **em inglês e em dólar**.
- **Idioma:** a página da aviasales.com só oferece **inglês e russo** (a lista de idiomas do próprio HTML tem só `en` e `ru`). Não existe português, nem por parâmetro. Deixamos de mandar `locale=pt`.
- **Moeda:** sem parâmetro, o estado da página carrega `usd`; com `?currency=brl`, carrega `brl` (lido no HTML servido). O `currency=brl` continua. Se ainda aparecer dólar, o provável é a preferência salva no navegador (Aviasales → Currency) vencer o link. Novo teste em pendências.
- Consequência: para a família brasileira, a Aviasales sempre vai estar em inglês. É mais um motivo para o pedido "vendedores na ordem certa" (ADR 0018): o botão principal leva ao site da companhia brasileira, em português e em reais, quando o voo for dela.

## Teste do CEO (03/12/2026, Claude in Chrome)

- O botão abriu a **busca da data** (lista com LATAM, GOL, Azul), não o bilhete específico: o `t=` chega à Aviasales (conferido no redirecionamento), mas a página não abre o bilhete por ele, provavelmente porque o bilhete do cache já não vale. O texto virou **"Ver os voos de <data> na Aviasales"**, sem prometer "este voo".
- **Moeda:** a lista de moedas da aviasales.com não tem o real; o aviso honesto ("mostra os preços em dólar") fica. Não achamos versão da Aviasales em português e reais para o Brasil; pergunta levada ao suporte da Travelpayouts (pendências).
- **Data:** o código da data no link é montado do texto AAAA-MM-DD, sem fuso (9/12 → `0912`), e a página mostrou "Wed, December 9". O "08.12" vinha do título que a própria Aviasales põe na aba.
