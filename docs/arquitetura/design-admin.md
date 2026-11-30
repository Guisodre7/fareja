# Desenho do admin (etapa 2)

Plano visual feito com a skill `frontend-design`, dentro do `DESIGN.md` (paleta, Nunito Sans, voz). O admin é uma ferramenta de decisão de uma pessoa só: dizer, com números honestos, se a Fase 0 está provando valor e se a máquina está funcionando.

## Tokens
- **Cores:** as do `DESIGN.md`, sem cor nova. Marca `#176B57` / `#48B99A` só em navegação ativa, links e no "ponto raro" da régua. Achado, atenção e preço subiu só para estados, sempre com palavra.
- **Tipo:** Nunito Sans. Escala 13 / 15 / 17 / 21 / 28 / 40 px. 800 só nos números grandes; 700 em botões; 600 em rótulos. Algarismos tabulares em toda tabela.
- **Raio:** 12 px nas superfícies de seção, 999 px nas etiquetas de estado. Sem sombra decorativa.

## Layout
```
computador                                   celular
┌────────────┬───────────────────────────┐   ┌───────────────────────┐
│ R. Raero   │ Visão geral               │   │ R. Raero        Sair  │
│            │ frase do que está medido  │   ├───────────────────────┤
│ Visão geral│                           │   │ Visão geral  Fase 0 … │ ← rolagem lateral
│ Fase 0     │ ── régua da Fase 0 ────── │   ├───────────────────────┤
│ Lista      │  5%  ●────────┊──────     │   │ régua                 │
│ Cliques    │ 10%  ○──────┊────────     │   │ números               │
│ Fontes     │                           │   │ …                     │
│ Agendador  │ números em linha          │   └───────────────────────┘
│ Auditoria  │ tabelas                   │
│            │                           │
│ e-mail     │                           │
│ Sair       │                           │
└────────────┴───────────────────────────┘
```
Alinhado à esquerda, largura máxima de 1040 px no conteúdo.

## O elemento memorável
A **régua da Fase 0**: uma linha de 0% a 40% com a marca da meta (15%) e o ponto raro do logo na taxa medida. Ponto cheio = janelas fechadas (número definitivo); anel = parcial (datas que ainda não partiram). Acima, a frase com o número primeiro, como pede a voz: "Em 12 de cada 100 vezes o preço caiu 10% ou mais depois que alguém começaria a acompanhar." Sem veredito quando a amostra é pequena (menos de 30 ativações fechadas; decidido por padrão, revisável).

Todo o resto é quieto: números em linha (sem um cartão por número), tabelas com divisórias, gráficos de barra de uma série só na cor da marca, com dica ao passar o mouse e a tabela equivalente logo abaixo.

## Revisão contra os padrões genéricos
- Não usar "cartão por número" (kit de SaaS): os números ficam em linha, separados por espaço.
- Sem rótulo em caixa alta acima dos títulos, sem "·" juntando metadados, sem fonte monoespaçada.
- Sem animação: o `DESIGN.md` reserva o movimento para a busca do radar.

## Acessibilidade
Link "pular para o conteúdo", `aria-current` na navegação, foco visível, contraste do `DESIGN.md`, gráficos com `<title>` e tabela equivalente, estados sempre com palavra, nada só pela cor.
