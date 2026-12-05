# Prova do post 7 — São Paulo → João Pessoa, ida em 11/01/2027

Guardada para atender ao CDC (art. 36, parágrafo único, e art. 38), como a prova do post 2.

- **Fonte:** medição da Fase 0 do Raero, tabela `research_observations` do banco D1 `radar-aereo` (produção). Cada linha é gravada quando o menor preço por pessoa daquela data muda (ou na primeira leitura); consultas sem mudança não geram linha.
- **Origem do preço:** Travelpayouts / Aviasales Data API, `/aviasales/v3/prices_for_dates` (`one_way=true`, `currency=brl`, `market=br`): preços encontrados em buscas recentes (últimas 48 h). "SAO" = todos os aeroportos de São Paulo; "JPA" = João Pessoa.
- **Consultado em:** 05/12/2026, pelo Head de Marketing.
- **Consulta:**

```sql
SELECT observed_at, price_per_pax, currency FROM research_observations WHERE route_key='SAO-JPA' AND depart_date='2027-01-11' AND observed_at <= '2026-12-05T14:30:00Z' ORDER BY observed_at
```

## As 6 leituras

| observed_at (UTC) | Brasília | Menor preço por pessoa, só ida | Moeda | Mudança |
|---|---|---|---|---|
| 2026-11-29T17:20:57.311Z | 29/11 14h20 | R$ 752 | BRL |  |
| 2026-11-29T23:25:57.240Z | 29/11 20h25 | R$ 745 | BRL | -7 |
| 2026-12-02T06:25:57.296Z | 02/12 03h25 | R$ 509 | BRL | -236 |
| 2026-12-02T12:30:57.345Z | 02/12 09h30 | R$ 511 | BRL | +2 |
| 2026-12-02T18:30:57.367Z | 02/12 15h30 | R$ 509 | BRL | -2 |
| 2026-12-05T00:20:57.291Z | 04/12 21h20 | R$ 1.035 | BRL | +526 |

## O que a peça afirma e o que não afirma
- Afirma: em 29/11 20h25 o menor preço visto era R$ 745; a leitura de 02/12 às 3h25 (Brasília) foi a primeira a ver R$ 509; em 04/12 21h20 a leitura foi R$ 1.035.
- **Não** afirma a hora exata da queda na fonte: ela aconteceu entre a última consulta sem mudança e a leitura das 3h25 (por isso o título diz "o Raero viu cair às 3h25"). Também não afirma quanto tempo o R$ 509 durou: as leituras mostram pelo menos até 02/12 15h30.
- É registro do que foi visto, não oferta.
