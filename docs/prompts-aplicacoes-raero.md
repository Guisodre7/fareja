# Raero — prompts de aplicações (Instagram, site, anúncios, WhatsApp, e-mail)

Use num **chat novo** do ChatGPT, na ordem e na mesma conversa. O bloco 0 já traz tudo que foi decidido, então ele não precisa da conversa antiga.

**Antes de começar, anexe ao bloco 0 estas imagens** (estão no projeto):
- `docs/marca/raero-logo-previa.png` — o logo em todos os tamanhos;
- `public/og.png` — o logo com o slogan;
- `public/icon-512.png` — o ícone (é a foto de perfil).

O ChatGPT **não consegue redesenhar o logo igualzinho**. Por isso os prompts pedem imagens **sem o logo e sem texto em cima**: o texto e o logo de verdade entram depois, no Canva ou pelo Claude.

---

## 0. Contexto da marca (cole primeiro, sozinho, com as 3 imagens)

```
Você vai criar as aplicações práticas de uma marca brasileira que já está definida. NÃO mude nome, cores, fonte, logo, slogan nem regras. Antes de criar qualquer coisa, me diga em 5 linhas o que entendeu.

MARCA: Raero (pronúncia "ra-É-ro"; junção de radar + aéreo; soa como "raro").
SLOGAN: "Preço bom é raro. O Raero fica de olho."
ASSINATURA: "O radar das passagens."
FRASE DE APOIO: "A gente acompanha os preços das passagens e avisa quando aparece uma oportunidade."
SITE: raero.com.br — hoje tem lista de espera (o app abre aos poucos). Contato: contato@raero.com.br.

O QUE O PRODUTO FAZ (só isto; não invente funções):
- A pessoa diz de onde, para onde, as datas que servem e quantas pessoas vão; pode dizer quanto acha justo pagar.
- O Raero consulta fontes de preço várias vezes por dia e guarda o histórico da rota.
- Quando o preço cai abaixo da meta, chega uma notificação no celular com o valor por pessoa e o total.
- A compra é no site da companhia aérea ou da agência. O Raero não vende passagem, não é agência e não pede cartão.
- É grátis. O Raero ganha comissão de afiliado quando a pessoa compra pelo link; o preço para ela é o mesmo.
- Funciona no celular pelo navegador. No iPhone (iOS 16.4+): abrir no Safari e "Adicionar à Tela de Início".
- Começa por voos dentro do Brasil, principalmente Sudeste/Centro-Oeste ↔ Nordeste.
- Quando a fonte não confirma se a mala está incluída, o aviso diz isso.

PÚBLICO: famílias de renda média que voam pouco, quase sempre para visitar parentes; viajam em 3 ou 4. Secundários: quem organiza viagem de grupo; quem tem pouco tempo (promessa: tempo); pequenas empresas.

PERSONALIDADE: Guardião (principal) + Sábio (secundário), com linguagem de Cara Comum. Um amigo atento que avisa na hora certa. Direto, calmo, honesto, do lado de quem paga. Sem cara de fintech, de companhia aérea ou de "startup de IA".

VOZ:
- Número primeiro, sempre dizendo se é por pessoa ou do grupo.
- Palavras da família: ida, volta, mala, parada no caminho. Nada de "trecho", "tarifa", "OW".
- Cidade, não código de aeroporto: "Salvador → São Paulo".
- "Você", sem presumir gênero.
- Erro diz o que houve e o que vem depois, sem "ops".

NUNCA:
- "menor preço", "garantimos economia", "o mais barato", prever se o preço vai subir ou cair;
- urgência falsa: "corra", "últimos lugares", "imperdível", contagem regressiva;
- preço inventado. Se precisar de número numa peça de exemplo, escreva "EXEMPLO" bem visível. Conta simples pode ("R$ 100 a mais por pessoa, em 4 pessoas, são R$ 400");
- nome, logo ou cor de companhia aérea ou concorrente (GOL, Azul, LATAM, Decolar, 123milhas, Hurb, Voopter, Google Flights...).

IDENTIDADE VISUAL:
- Cores (claro): marca #176B57, texto #172722, texto secundário #52635C, fundo #F7F8F6, superfície #FFFFFF, superfície 2 #E8EEEA, achado #145C3D sobre #E3F3EA, atenção #805400 sobre #FFF1CC, preço subiu #A52828 sobre #FCE8E6.
- Cores (escuro): marca #48B99A, texto #F1F5F2, fundo #101A17, superfície #182520.
- Vermelho só para "preço subiu", sempre com seta ou palavra.
- Fonte: Nunito Sans (400, 600, 700, 800). Títulos em 800.
- Logo: símbolo "R." (o R com um arco de radar em volta do bojo e um ponto depois da perna; o ponto é a passagem boa que o radar encontrou) + "Raero" em Nunito Sans ExtraBold. Ícone: R. branco sobre quadrado verde #176B57.
- Estilo: limpo, muito respiro, fotos reais de famílias brasileiras (diversas, sem pose de banco de imagem), aeroportos e reencontros; ilustração plana só se for simples. Nada de avião genérico decolando com céu azul.
- Movimento: só um, o radar varrendo.
```

---

## 1. Perfil do Instagram

```
Crie o perfil do Instagram do Raero:
1. Nome de usuário: 5 opções (ex.: @raero.app, @raerobr) e qual escolher.
2. Nome exibido (com palavra-chave para busca, até 30 caracteres).
3. Bio com até 150 caracteres: o que é, que é grátis e o link. 3 versões.
4. 6 destaques (stories fixos) com nome curto e descrição do que vai em cada um (ex.: "Como funciona", "É grátis?", "iPhone", "Dúvidas").
5. Descrição das capas dos destaques: ícone simples de linha, cor #176B57 sobre #E3F3EA.
6. Primeiro story fixado de boas-vindas (texto de 3 telas).
```

## 2. Os 9 primeiros posts (a grade de lançamento)

```
Planeje os 9 primeiros posts do feed (1080x1350), pensando em como a grade fica vista junta (3x3, alternando verde, claro e foto).
Para cada post me dê:
- objetivo (apresentar, explicar, criar confiança, convidar para a lista);
- formato (estático, carrossel de até 7 telas ou reels);
- texto de cada tela, curto (máximo 12 palavras por tela);
- legenda completa (até 120 palavras), terminando com chamada para raero.com.br, sem urgência;
- 5 a 8 hashtags em português, sem hashtag de marca de companhia aérea;
- descrição da imagem de fundo (sem texto e sem logo).
Os 9 devem cobrir: o que é; como funciona em 3 passos; como o Raero ganha dinheiro (comissão, preço igual para você); o slogan; a conta da família (R$ 100 a mais por pessoa = R$ 400 em 4); "não somos agência"; como instalar no iPhone; para quem organiza viagem em grupo; convite para a lista de espera.
```

## 3. Imagens de fundo para os posts

```
Agora gere as imagens de fundo dos posts que levam foto ou ilustração, uma de cada vez, em 1080x1350:
- SEM nenhum texto, SEM logo, SEM marca de companhia aérea;
- deixe a parte de cima (ou de baixo) com área limpa para eu pôr o título;
- paleta puxando para os verdes e neutros da marca;
- pessoas brasileiras reais e diversas, luz natural, nada de banco de imagem forçado.
Depois de cada imagem, diga em qual post ela entra e onde fica a área para o texto.
```

## 4. Reels e stories

```
Crie 5 roteiros de reels (15 a 30 segundos), cada um com: gancho dos 2 primeiros segundos, cenas (o que aparece), texto na tela, fala ou narração e legenda.
Temas:
1. "Você ainda abre 5 sites por dia para ver passagem?" (a dor);
2. Tela do celular recebendo o aviso de preço (marque valores como EXEMPLO);
3. Como o Raero ganha dinheiro, em 20 segundos;
4. Instalar no iPhone em 3 toques;
5. Reencontro de família no aeroporto com o slogan no fim.
Depois, 10 ideias de stories do dia a dia (enquete, caixinha de perguntas, "você sabia?") que não prometam preço.
```

## 5. Conteúdo do site

```
O site raero.com.br já tem: abertura com o slogan, "O que cansa na hora de comprar passagem", "Como funciona" (3 passos), "O que a gente promete", "Feito para quem", "Quanto custa: grátis" (com a comissão explicada), lista de espera, compartilhar e dúvidas.
1. Revise os textos dessas seções no tom da marca e proponha melhorias (mostre antes/depois).
2. Sugira 6 perguntas novas para as Dúvidas, com respostas honestas.
3. Escreva a página "Sobre o Raero" (até 250 palavras): por que existe, o que promete e o que nunca faz.
4. Proponha 10 pautas para um blog que ajude famílias a comprar passagem (ex.: "Como saber se o preço da passagem está bom", "Mala incluída ou não: como conferir"). Para cada pauta: título, para quem é, a palavra-chave de busca e 3 tópicos.
5. Escreva o primeiro artigo completo (800 a 1.000 palavras), sem inventar dado. Quando citar número, diga de onde vem e marque [FONTE A CONFERIR] para eu checar.
```

## 6. Anúncios

```
Crie anúncios para quando formos divulgar a lista de espera:
1. Meta (Instagram e Facebook): 6 anúncios, cada um com texto principal (até 125 caracteres), título (até 40) e descrição da imagem. 2 para família, 2 para grupo, 2 para quem tem pouco tempo.
2. Google (pesquisa): 15 títulos (até 30 caracteres) e 4 descrições (até 90), e 20 palavras-chave para anunciar.
Regras: nunca anunciar em cima do nome de companhia aérea ou concorrente (nem como palavra-chave); nada de "menor preço" ou urgência; sempre dizer que é grátis e que a compra é no site oficial.
3. Para cada público, a mensagem que eu deveria testar primeiro e por quê.
```

## 7. WhatsApp e e-mail

```
1. Mensagem curta para eu mandar a amigos e família apresentando o Raero (3 versões: pessoal, grupo da família, grupo do trabalho).
2. Texto para o status do WhatsApp (3 opções).
3. E-mail de boas-vindas para quem entra na lista de espera: assunto (3 opções), texto curto, o que acontece agora, como sair da lista.
4. E-mail de convite quando abrir a vaga da pessoa: assunto, texto, passo a passo para instalar no Android e no iPhone e para cadastrar a primeira viagem.
5. Resposta padrão para "isso é golpe?" (como o Raero ganha dinheiro, que não pede cartão, que a compra é no site oficial).
```

## 8. Entrega para o Claude

```
Junte em um único bloco de texto, sem imagens, tudo o que eu aprovei:
- os textos revisados das seções do site (antes → depois);
- a página "Sobre";
- as perguntas novas das Dúvidas;
- as pautas do blog e o primeiro artigo;
- os e-mails de boas-vindas e de convite.
Use títulos claros para cada parte, porque o Claude vai colocar isso no site.
```

---

**Depois:** cole o resultado da etapa 8 no Claude Code, que ele coloca no site (página Sobre, Dúvidas, blog e e-mails). Mande também os posts que você montar no Canva antes de publicar, para uma conferida rápida de cores e de promessas.
