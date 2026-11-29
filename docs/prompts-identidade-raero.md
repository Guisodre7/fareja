# Raero — prompts para criar a identidade visual no ChatGPT

Use na ordem, **na mesma conversa** (o ChatGPT precisa lembrar das respostas anteriores).
Ao fim de cada etapa, escolha uma opção antes de seguir. No fim, traga o resultado da etapa 8 para o Claude atualizar o `DESIGN.md`, o app e a página.

---

## 0. Contexto (cole primeiro, sozinho)

```
Você vai me ajudar a criar a identidade visual de uma marca brasileira. Antes de responder qualquer coisa, leia todo o contexto e me diga, em 5 linhas, o que entendeu. Não crie nada ainda.

MARCA: Raero (pronúncia: "ra-É-ro"). Junção de "radar" + "aéreo". Soa como "raro".
SUBTÍTULO: "o radar das passagens" (es: "el radar de pasajes"; en: "your fare radar").
SLOGAN ATUAL: "Preço bom é raro. O Raero acha." (es: "Un buen precio es raro. Raero lo encuentra."; en: "Good fares are rare. Raero finds them.")

O QUE É: um app/site gratuito que vigia o preço de passagens aéreas e avisa no celular quando o preço cai. A pessoa compra no site oficial da companhia ou agência. O Raero ganha comissão de afiliado; não vende passagem, não é agência, não tem assinatura.

PÚBLICO PRINCIPAL: famílias brasileiras de renda média que voam pouco, quase sempre para visitar parentes (corredor Sudeste ↔ Nordeste). Viajam em 3 ou 4 pessoas; cada R$ 100 por pessoa pesa.
SECUNDÁRIO: quem organiza viagem de grupo, caçadores de promoção, pessoas de alta renda sem tempo (a promessa para elas é tempo), pequenas empresas.

PERSONALIDADE: direto, calmo, honesto, do lado de quem paga. Um amigo atento que avisa na hora certa. Nunca pressiona: nada de "corra", "últimos lugares", "imperdível". Fala com número primeiro e com palavras da família ("ida", "volta", "mala"), não jargão de aviação.

RESTRIÇÕES:
- Evitar o azul das companhias aéreas, o laranja da GOL, o índigo e o coral da LATAM, o azul da Azul e o verde exato do WhatsApp.
- Vermelho nunca é cor de marca nem de preço comum (só para "o preço subiu").
- Bom e ruim nunca só pela cor (daltonismo): sempre com ícone, seta ou palavra.
- Contraste mínimo 4,5:1 em texto, no tema claro e no escuro.
- Precisa funcionar em ícone de app pequeno (notificação do celular, 24 px) e em post do Instagram.
- Nada parecido com marcas do setor: Decolar, Voopter, Hurb, Zarpo, 123milhas, MaxMilhas, Kayak, Skyscanner, Google Flights, Hopper, Wingo, Voepass.
- Movimento: um único momento animado (a busca, "o radar varrendo"); o resto estático.

PONTO DE PARTIDA (pode mudar, se você justificar): verde-azulado #0B7A61 (escuro: #3CCB9F) como cor de marca, texto #10232B, fundo #F6F8F7, atenção #9A6700, "preço subiu" #B42318. Ícone atual: avião branco com rastro pontilhado sobre o verde.
```

---

## 1. Estratégia da marca

```
Agora crie a plataforma da marca Raero, em português do Brasil:
1. Propósito (1 frase), promessa (1 frase) e o que o Raero NUNCA faz (3 itens).
2. 3 arquétipos possíveis (ex.: Guardião, Sábio, Cara Comum) com prós e contras para o público principal. Recomende um.
3. 5 adjetivos de personalidade e, para cada um, o "mas não" (ex.: "atento, mas não ansioso").
4. Tom de voz: 6 regras com exemplo certo e errado de cada.
5. Como a marca soa em 3 situações: notificação de preço que caiu, preço que subiu, erro do sistema.
Me apresente tudo de forma enxuta. Termine perguntando qual arquétipo eu escolho.
```

## 2. Conceito visual (antes de cor e logo)

```
Com o arquétipo escolhido, proponha 3 direções visuais bem diferentes entre si para o Raero. Para cada uma:
- nome da direção e a ideia central em 1 frase (ex.: "radar calmo", "céu de fim de tarde", "bilhete de papel");
- de onde vem a metáfora (radar, raro/joia, céu, rastro de avião, sinal);
- como ela fala com uma família que voa pouco E com alguém de alta renda sem tempo;
- 3 referências de clima (sem citar marcas concorrentes);
- risco principal (o que pode dar errado).
Recomende uma e explique por quê. Não gere imagem ainda.
```

## 3. Paleta

```
Para a direção escolhida, monte a paleta completa do Raero em tema claro E escuro:
- cor de marca, cor de texto/preço, fundo, superfície, linha, texto secundário;
- cor de "achado" (preço bom), "atenção" (dado antigo, conferir antes) e "preço subiu";
- para cada cor: hexadecimal, nome, uso e o que ela NÃO pode fazer;
- tabela de contraste (texto sobre fundo, texto sobre marca, botão) com a razão calculada, mínimo 4,5:1;
- verifique se alguma cor fica perto das cores das companhias e marcas listadas no contexto e me avise;
- diga se o verde #0B7A61 continua ou deve mudar, e por quê.
Entregue também a paleta como variáveis CSS (:root e @media (prefers-color-scheme: dark)).
```

## 4. Tipografia

```
Escolha a tipografia do Raero. Regras: fontes gratuitas do Google Fonts com licença livre para uso comercial e app; ótima leitura de números (preços como "R$ 1.234") e de acentos do português; no máximo 2 famílias.
Proponha 3 pares (título + texto) e, para cada um: por que combina com a personalidade, como fica o "R$ 512" e o "Preço bom é raro.", e o peso de cada uso (título, texto, preço, botão).
Recomende um par.
```

## 5. Logo

```
Agora o logo. Primeiro em texto, depois em imagem.
A) Proponha 5 conceitos de símbolo para o Raero (ex.: radar + avião; sinal de radar formando um "R"; ponto raro brilhando num rastro; arco de radar como sorriso; asa + seta para baixo de preço). Para cada um: a ideia, por que é memorável, se funciona a 24 px e em uma cor só, e o risco de parecer com marcas existentes.
B) Para o logotipo (a palavra "Raero"), proponha 3 tratamentos com a tipografia escolhida (caixa, peso, espaçamento, algum detalhe no "R" ou no "ae").
Depois que eu escolher, gere imagens do símbolo e do logotipo: fundo branco, cores chapadas da paleta, sem gradiente, sem sombra, sem texto extra, estilo vetorial limpo. Mostre também a versão em uma cor e o ícone de app (quadrado com cantos arredondados).
```

## 6. Slogan e assinaturas

```
Crie a família de frases do Raero:
1. Avalie o slogan "Preço bom é raro. O Raero acha." de 0 a 10 em memorização, clareza e honestidade (ele não pode prometer que sempre acha). Proponha 5 alternativas no mesmo espírito.
2. Assinaturas curtas para cada público: família, grupo, alta renda sem tempo, empresa.
3. As versões em espanhol e inglês das 3 melhores, mantendo o trocadilho raro/Raero quando possível.
4. 10 frases para posts e anúncios, sem urgência falsa e sem prometer preço.
```

## 7. Aplicações

```
Mostre como a identidade se aplica:
1. Ícone do app (512 px) e a versão pequena da notificação.
2. A notificação de preço que caiu, com título e texto no tom da marca (use valores fictícios marcados como "exemplo").
3. A primeira dobra da página raero.com.br (descreva o layout e gere uma imagem de referência).
4. 3 posts para o Instagram (feed 1080x1350): um explicando o que é, um sobre "como o Raero ganha dinheiro" (comissão, preço igual para você), um com o slogan.
5. Foto de perfil e capa para Instagram e WhatsApp Business.
```

## 8. Resumo para o Claude (cole a resposta no Claude Code)

```
Feche tudo em um único bloco de texto, sem imagens, para eu passar ao time de desenvolvimento:
- arquétipo, adjetivos e regras de voz escolhidos;
- paleta final (claro e escuro) em hexadecimal, com o papel de cada cor e as razões de contraste;
- tipografia final (nomes exatos no Google Fonts e pesos);
- descrição exata do símbolo e do logotipo escolhidos (formas, proporções, cores) para ser redesenhado em SVG;
- slogan principal e assinaturas em pt, es e en;
- o que NUNCA fazer com a marca (lista).
```

---

**Cuidados**
- Imagem gerada pelo ChatGPT vem em bitmap. Traga a escolhida que o Claude redesenha o logo em SVG para o app e a página.
- Antes de usar o logo, faça uma busca de imagem reversa (Google Lens) para ver se ele não se parece com o de outra empresa.
- Valores de preço em peças de exemplo têm de aparecer marcados como "exemplo". Na página e nos anúncios de verdade, só números reais.
