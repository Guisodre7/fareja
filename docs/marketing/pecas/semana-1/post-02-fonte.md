# Prova do post 2 — São Paulo → Maceió, ida em 25/12/2026

Guardada para atender ao CDC (art. 36, parágrafo único, e art. 38): o anunciante mantém os dados que sustentam a mensagem.

- **Fonte:** medição da Fase 0 do Raero, tabela `research_observations` do banco D1 `radar-aereo` (produção). Cada linha é gravada quando o menor preço por pessoa daquela data de partida muda (ou na primeira leitura).
- **Origem do preço:** Travelpayouts / Aviasales Data API, `/aviasales/v3/prices_for_dates` (`one_way=true`, `currency=brl`, `market=br`): preços encontrados em buscas recentes (últimas 48 h). "SAO" = todos os aeroportos de São Paulo; "MCZ" = Maceió.
- **Consultado em:** 04/12/2026, pelo Head de Marketing; conferido de forma independente pelo Head de Operações (revisão R1, 04/12/2026).
- **Consulta:**

```sql
SELECT observed_at, price_per_pax, currency FROM research_observations WHERE route_key='SAO-MCZ' AND depart_date='2026-12-25' AND observed_at <= '2026-12-03T23:59:59Z' ORDER BY observed_at
```

## As 12 leituras (11 mudanças)

| observed_at (UTC) | Brasília | Menor preço por pessoa, só ida | Moeda | Mudança |
|---|---|---|---|---|
| 2026-11-29T16:10:57.265Z | 29/11 13h10 | R$ 1.398 | BRL |  |
| 2026-11-29T22:15:57.289Z | 29/11 19h15 | R$ 1.432 | BRL | +34 |
| 2026-11-30T16:30:57.381Z | 30/11 13h30 | R$ 1.723 | BRL | +291 |
| 2026-11-30T22:35:57.231Z | 30/11 19h35 | R$ 1.726 | BRL | +3 |
| 2026-12-01T04:35:57.344Z | 01/12 01h35 | R$ 1.029 | BRL | -697 |
| 2026-12-01T16:45:57.276Z | 01/12 13h45 | R$ 1.030 | BRL | +1 |
| 2026-12-01T22:45:57.279Z | 01/12 19h45 | R$ 1.032 | BRL | +2 |
| 2026-12-03T05:00:57.243Z | 03/12 02h00 | R$ 1.487 | BRL | +455 |
| 2026-12-03T14:05:57.280Z | 03/12 11h05 | R$ 1.486 | BRL | -1 |
| 2026-12-03T17:05:57.295Z | 03/12 14h05 | R$ 1.489 | BRL | +3 |
| 2026-12-03T20:10:57.312Z | 03/12 17h10 | R$ 1.504 | BRL | +15 |
| 2026-12-03T23:15:57.264Z | 03/12 20h15 | R$ 1.508 | BRL | +4 |

## Contas usadas na peça
- Maior: R$ 1.726 (30/11, 19h35). Menor: R$ 1.029 (01/12, 1h35). Diferença: R$ 697 por pessoa; × 4 = **R$ 2.788** (só ida).
- As 3 maiores mudanças: +R$ 291, −R$ 697, +R$ 455 ("em 3 delas, entre R$ 291 e R$ 697"). As outras 8 ficaram entre R$ 1 e R$ 34.
- É registro do que foi visto, não oferta: o preço pode não estar mais disponível.
