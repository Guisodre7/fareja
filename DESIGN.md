# DESIGN.md — Raero

Decisões de marca e interface. Toda tela nova segue este arquivo; as skills de design em `.claude/skills` leem este arquivo antes de propor qualquer coisa. Fonte das decisões: "Radar Aéreo — Tese de marca, público e preço" e "Fareja — Plano de construção e lançamento" (documentos do projeto, 29/11/2026). O nome mudou de Fareja para Raero em 29/11/2026 (ver Nome).

## Nome

- **Raero** (junção de radar + aéreo). Domínio: raero.com.br (registrado em 29/11/2026, no CNPJ). Busca no INPI (classes 35, 39 e 42) pendente.
- Pronúncia: "ra-É-ro". Fixar em todo anúncio e vídeo desde o primeiro.
- Por que trocou de Fareja: "farejar" é verbo de animal, já existe um Fareja ativo no segmento pet (fareja.app.br) e nenhum domínio curto estava livre.
- Por que Raero: palavra própria (mais fácil de registrar e defender no INPI e de achar no Google), se fala quase igual em português, espanhol e inglês, todos reconhecem "aero" e o trocadilho com "raro" funciona nas três línguas.
- O mesmo nome em todos os idiomas; muda só o subtítulo e o slogan:
  - pt-BR: "o radar das passagens" — "Preço bom é raro. O Raero acha."
  - es: "el radar de pasajes" — "Un buen precio es raro. Raero lo encuentra."
  - en: "your fare radar" — "Good fares are rare. Raero finds them."
- O nome sozinho não diz o que é: no começo, sempre com subtítulo ou slogan ao lado.
- Domínio internacional livre em 29/11/2026: getraero.com (raero.com é de terceiros desde 2010).
- Nome técnico da infraestrutura continua `radar-aereo` (Worker, banco D1, endereço workers.dev).

## Público

- Primário: famílias de renda média que voam pouco, quase sempre para ver parentes; corredor Sudeste–Nordeste primeiro.
- Secundários: organizadores de grupos e eventos, caçadores de promoção, lazer de alta renda (promessa: tempo), pequenas empresas.
- Depois: grandes empresas (B2B, gestor de viagens).

## Cores

| Papel | Claro | Escuro | Uso |
| --- | --- | --- | --- |
| Marca e "achado" | `#0B7A61` | `#3CCB9F` | logo, botão principal, selo de preço bom |
| Texto e preços | `#10232B` | `#E7EEF0` | todo texto; preços sempre nesta cor |
| Fundo | `#F6F8F7` | `#0E1A1F` | superfícies |
| Preço subiu | `#B42318` | `#FF8A7A` | só alertas de alta, sempre com seta ou palavra |
| Atenção | `#9A6700` | `#F2C14E` | dado antigo, confirmar antes de comprar |

Regras:
- Vermelho nunca é cor de marca nem de preço comum.
- Bom e ruim nunca só pela cor: sempre com ícone, seta ou palavra (daltonismo atinge 6% a 10% dos homens).
- Contraste mínimo 4,5:1 em texto, nos dois temas.
- Evitar azul de companhia aérea, laranja da GOL, índigo e coral da LATAM e o verde exato do WhatsApp.

## Tipografia

A definir na direção visual (três propostas lado a lado antes da Fase Alfa). Até lá, fonte do sistema.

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
