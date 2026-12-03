# DESIGN.md — Raero

Decisões de marca e interface. Toda tela nova segue este arquivo; as skills de design em `.claude/skills` leem este arquivo antes de propor qualquer coisa. Fonte das decisões: "Radar Aéreo — Tese de marca, público e preço" e "Fareja — Plano de construção e lançamento" (documentos do projeto, 29/11/2026). O nome mudou de Fareja para Raero em 29/11/2026 (ver Nome).

## Nome

- **Raero** (junção de radar + aéreo). Domínio: raero.com.br (registrado em 29/11/2026, no CNPJ). Busca no INPI (classes 35, 39 e 42) pendente.
- Pronúncia: "ra-É-ro". Fixar em todo anúncio e vídeo desde o primeiro.
- Por que trocou de Fareja: "farejar" é verbo de animal, já existe um Fareja ativo no segmento pet (fareja.app.br) e nenhum domínio curto estava livre.
- Por que Raero: palavra própria (mais fácil de registrar e defender no INPI e de achar no Google), se fala quase igual em português, espanhol e inglês, todos reconhecem "aero" e o trocadilho com "raro" funciona nas três línguas.
- O mesmo nome em todos os idiomas; muda só o subtítulo e o slogan:
  - pt-BR: "o radar das passagens" — "Preço bom é raro. O Raero fica de olho."
  - es: "el radar de pasajes" — "Un buen precio es raro. Raero está atento."
  - en: "your fare radar" — "Good fares are rare. Raero keeps watch."
- O nome sozinho não diz o que é: no começo, sempre com subtítulo ou slogan ao lado.
- Domínio internacional livre em 29/11/2026: getraero.com (raero.com é de terceiros desde 2010).
- Nome técnico da infraestrutura continua `radar-aereo` (Worker, banco D1, endereço workers.dev).

## Público

- Primário: famílias de renda média que voam pouco, quase sempre para ver parentes; corredor Sudeste–Nordeste primeiro.
- Secundários: organizadores de grupos e eventos, caçadores de promoção, lazer de alta renda (promessa: tempo), pequenas empresas.
- Depois: grandes empresas (B2B, gestor de viagens).

## Personalidade

- Arquétipo: **Guardião** (principal) + **Sábio** (secundário), com linguagem de **Cara Comum**: simples, de família, sem pose de especialista nem cara de "tecnologia/IA". O Sábio aparece nos números honestos e no histórico, nunca no tom.
- Direção visual: "Tecnologia Humana" — acolhedora, contemporânea e discreta; sem cara de fintech, de companhia aérea ou de startup de IA.

## Cores (29/11/2026)

Tokens em `public/styles.css` (painel) e `public/site.css` (site). Contraste conferido por cálculo (WCAG).

| Papel | Claro | Escuro | Uso |
| --- | --- | --- | --- |
| Marca (`--accent`) | `#176B57` | `#48B99A` | logo, botão principal, links. Texto do botão: branco no claro (6,4:1), `#101A17` no escuro (7,3:1) |
| Texto e preços (`--text`) | `#172722` | `#F1F5F2` | todo texto; preço sempre nesta cor |
| Texto secundário (`--muted`) | `#52635C` | `#B2C1B9` | datas e apoio |
| Fundo / superfície | `#F7F8F6` / `#FFFFFF` | `#101A17` / `#182520` | |
| Superfície 2 | `#E8EEEA` | `#22332B` | campos e áreas destacadas |
| Linha (`--line`) | `#DCE4DF` | `#34463E` | só divisores (não serve para borda de campo) |
| Borda de campo (`--field`) | `#7A8981` | `#71857A` | formulários (≥ 3:1 em todos os fundos) |
| Achado (`--ok`) | `#145C3D` sobre `#E3F3EA` | `#9BE3B6` sobre `#193B2D` | preço caiu / oportunidade real |
| Atenção (`--warn`) | `#805400` sobre `#FFF1CC` | `#FFD27A` sobre `#3B2D12` | dado antigo, confirmar antes de comprar |
| Preço subiu (`--bad`) | `#A52828` sobre `#FCE8E6` | `#FFAAA3` sobre `#44201F` | só alta de preço, sempre com seta ou palavra |

Regras:
- **Tema claro é o padrão em todas as telas** (decisão do CEO, 03/12/2026: confiança). O escuro só entra se a pessoa escolher em "Sua conta → Aparência"; a escolha fica guardada no aparelho (`public/tema.js`, `:root[data-tema="escuro"]`). O tema do sistema não muda o Raero.
- Vermelho nunca é cor de marca nem de preço comum.
- Bom e ruim nunca só pela cor: sempre com ícone, seta ou palavra (daltonismo atinge 6% a 10% dos homens).
- Contraste mínimo 4,5:1 em texto e 3:1 em bordas de campo, nos dois temas.
- Evitar azul de companhia aérea, laranja da GOL, índigo e coral da LATAM e o verde exato do WhatsApp.

## Tipografia

- **Nunito Sans**, família única, pesos 400 (texto), 600 (rótulos e títulos de cartão), 700 (botões e destaques), 800 (logotipo e preços grandes).
- Servida pelo próprio site (`public/fonts/`, licença SIL OFL 1.1): nada de Google Fonts por link, para não vazar o IP de quem visita e para caber na política de segurança (CSP).
- Escolhida porque os algarismos já têm a mesma largura (preços alinham em lista). A DM Sans foi descartada por não ter algarismos tabulares.

## Logo

- Símbolo **"R."**: haste e bojo do R, um arco de radar em volta do bojo e o **ponto raro** depois da perna (o radar varre; o ponto é a passagem com preço bom que ele encontrou). Lê como "Raero." até em 16 px.
- Logotipo: "Raero" em Nunito Sans ExtraBold, convertido em curvas.
- Arquivos: `docs/marca/` (fonte, com `sym.py`/`build.py` para regenerar) e `public/brand/`. Ícones do app (`icon-192.png`, `icon-512.png`, `apple-touch-icon.png`), `favicon.svg` (muda com o tema) e `og.png` (prévia no WhatsApp) vêm do mesmo desenho.
- Cores: R `#176B57` e ponto `#145C3D` no claro; `#48B99A` e `#9BE3B6` no escuro; versão de uma cor em `#172722`; no ícone, tudo branco sobre `#176B57`.
- Não: girar, contornar, pôr sombra ou gradiente, trocar o ponto de lugar ou de cor fora da paleta.

## Slogan e assinaturas (29/11/2026)

- Slogan: **"Preço bom é raro. O Raero fica de olho."** (antes "O Raero acha": prometia achar sempre).
- Assinatura institucional: "O radar das passagens."
- Frase de apoio: "A gente acompanha os preços das passagens e avisa quando aparece uma oportunidade."
- Alternativas explicativas: "Passagem muda de preço. O Raero acompanha." / "Você escolhe o destino. O Raero acompanha o preço."
- Por público: família — "Mais economia para viajar todo mundo junto."; grupo — "Organize a viagem. O Raero acompanha os preços."; alta renda sem tempo — "Menos tempo procurando passagem. Mais tempo para viajar."; empresa — "Acompanhe as passagens antes de fechar a viagem."
- Nunca: "o menor preço", "garantimos economia", prever se vai subir ou cair, escassez ou contagem regressiva. Número sempre dizendo se é por pessoa ou do grupo.

## Voz

Direto, calmo, honesto, do lado de quem paga.

- Número primeiro: "R$ 512 por pessoa, R$ 2.048 para os 4".
- Palavras da família: ida, volta, mala, parada no caminho. Nada de "trecho", "tarifa Light", "OW".
- Cidade, não código: "Salvador → Campinas (Viracopos)".
- "Você", sem gênero presumido.
- Preço sempre como indicativo: "Esse preço pode mudar. Confira antes de pagar."
- Urgência só com dado medido ("Preços assim duraram cerca de 6 horas nesta rota"). Nunca "corra", "últimos lugares", "imperdível".
- Erro diz o que houve e o que vem depois, sem "ops".

Notificação:
- Título: "Salvador → São Paulo, 10/nov: R$ 512"
- Texto: "R$ 2.048 para os 4. Entre os 15% mais baratos da rota em novembro. Toque para ver."

## Movimento

Um único momento de movimento: a busca (o radar varrendo) quando a pessoa pede uma consulta. O resto é estático. Respeitar `prefers-reduced-motion`.

## Preço da Missão

R$ 19,90 até 2 pessoas, R$ 29,90 para 3 ou mais. Devolução automática se a economia não chegar a 3 vezes o valor pago.
