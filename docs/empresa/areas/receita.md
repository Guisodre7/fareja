# Área de Receita e Dados — como os números são feitos

Head de Receita e Dados. Atualizado em 04/12/2026. Regras: só SELECT/PRAGMA no banco de produção, só contagens (nunca dado pessoal), nunca número inventado.

## Taxa de resultado da Fase 0 (no arquivo diário a partir de 05/12/2026)

Pedido do Chefe de Gabinete em 04/12/2026: trocar "ver admin → Fase 0" pelo número, por limiar de 5% e 10%, com o tamanho da amostra.

**Fonte única da fórmula:** `resultRate()` em `src/metrics.ts`, a mesma função que o admin usa. Não reescrevo a conta. Leio os dados com SELECT e rodo essa função localmente, então o número sai igual ao do admin no mesmo instante.

Passos:

1. Ler as observações (sem dado pessoal: rota, data, preço):
   ```
   SELECT route_key, depart_date, observed_at, price_per_pax FROM research_observations
   WHERE observed_at >= strftime('%Y-%m-%dT%H:%M:%fZ','now','-120 days')
   ORDER BY route_key, depart_date, observed_at LIMIT 50000
   ```
   (`npx wrangler d1 execute radar-aereo --remote --json --command "..." > obs.json`)
2. Agrupar por `route_key|depart_date` e chamar `resultRate(series, agora, 5)` e `resultRate(series, agora, 10)`. Node 22 roda o `.ts` direto, sem instalar nada. Salvar fora do repositório como `taxa.mts` e rodar `node taxa.mts obs.json`:
   ```ts
   import { readFileSync } from 'node:fs';
   import { resultRate, type Series } from '/home/user/fareja/src/metrics.ts';
   const rows = JSON.parse(readFileSync(process.argv[2], 'utf8'))[0].results;
   const map = new Map<string, Series>();
   for (const r of rows) {
     const k = `${r.route_key}|${r.depart_date}`;
     let s = map.get(k);
     if (!s) map.set(k, (s = { routeKey: r.route_key, departDate: r.depart_date, points: [] }));
     s.points.push({ t: r.observed_at, price: r.price_per_pax });
   }
   const f = (r) => `${r.results}/${r.activations}` + (r.rate === null ? ' (sem dado)' : ` = ${(r.rate * 100).toFixed(1)}%`);
   for (const pct of [5, 10]) {
     const x = resultRate([...map.values()], new Date(), pct);
     console.log(pct, 'fechadas', f(x.closed), 'abertas', f(x.open), 'atende fechadas', f(x.atende.closed), 'atende abertas', f(x.atende.open));
   }
   ```
3. Publicar, para cada limiar: **resultados / ativações = taxa**, separando:
   - **janelas fechadas** (a partida já passou): é o número que vale para o portão;
   - **janelas abertas** (parcial: ainda pode haver queda até a partida);
   - recorte **"atende" (7 dias ou mais de antecedência)**, que é o público do produto.

Como ler:

- **Portão:** seguir forte se a taxa ficar em 15% ou mais. A meta do trimestre pede pelo menos **30 ativações fechadas por limiar** no recorte "atende" antes de qualquer veredito. Com menos que isso, publico o número com o aviso "amostra insuficiente".
- Janela aberta só sobe com o tempo (uma queda ainda pode acontecer), então não serve para veredito.
- O veredito é do CEO; eu só recomendo.

## Cliques em ofertas (no arquivo diário a partir de 05/12/2026)

Pedido do Chefe de Gabinete em 04/12/2026, com a resposta do Engenheiro:

- **Por caminho:** desde a migration 0017, `offer_clicks.via` grava o caminho do clique (`oficial`, `direto`, `awin`, `cia`). Cliques anteriores aparecem como "(sem via)".
- **Internos à parte:** cliques de contas internas (teste do CEO e da equipe) não entram como usuário real. Contas internas são identificadas só pelo `user_id` (nunca por e-mail):
  - `user_id = 1` (viagem 1, sub_id `t1`): conta de teste do CEO, confirmada pelo Engenheiro em 04/12/2026.
  - Contas novas só entram nesta lista com confirmação do CEO ou do Engenheiro.
- Consulta:
  ```
  SELECT COALESCE(via,'(sem via)') AS via,
         CASE WHEN user_id IN (1) THEN 'interno' ELSE 'externo' END AS tipo,
         SUM(created_at >= strftime('%Y-%m-%dT%H:%M:%fZ','now','-1 day')) AS c24,
         SUM(created_at >= strftime('%Y-%m-%dT%H:%M:%fZ','now','-7 days')) AS c7d,
         COUNT(*) AS total
  FROM offer_clicks GROUP BY 1, 2
  ```
- Situação em 04/12/2026: os 4 cliques registrados são internos (`user_id` 1, sub_id `t1`, "(sem via)"). A receita zero é a esperada, porque não houve compra. A conferência do sub_id no painel da Travelpayouts depende do CEO.
- A mesma regra vale para o funil: a conta `user_id = 1` conta como interna, não como pessoa ativada.

## Primeira leitura (04/12/2026, 7h49 de Brasília; 1.332 observações, 462 séries rota+data)

| Limiar | Atende (7+ dias), fechadas | Atende (7+ dias), abertas | Todas, fechadas | Todas, abertas |
|---|---|---|---|---|
| 5% | 0/0 (sem dado) | 103/1.246 = 8,3% | 0/81 = 0,0% | 105/1.373 = 7,6% |
| 10% | 0/0 (sem dado) | 81/1.246 = 6,5% | 0/81 = 0,0% | 81/1.373 = 5,9% |

As 81 ativações fechadas são todas de compra de última hora (0 a 6 dias), faixa que o produto não atende. Ainda não há nenhuma janela fechada no recorte que decide o portão.
