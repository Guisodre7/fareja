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

## Validação da régua nova da Fase 0 (ADR 0019, branch `fase0-estrategia` 444bd85), 04/12/2026

Pedido do CEO via Engenheiro: validar antes de publicar. **Situação: não validada.** Pareceres enviados ao Engenheiro.

Reproduzi a conta com o código da branch, sobre produção (só SELECT, 13h17 UTC, 1.418 mudanças, 518 séries, 24 rotas). Recorte "atende" (7+ dias), tudo parcial (janelas abertas):

| Medida | Como na branch | Corrigida (só datas já medidas no início) |
|---|---|---|
| Data fixa, 5% | 7,0% (113/1.612) | igual |
| Flexibilidade ±3 dias, 5% e R$ 50 | 10,9% (205/1.887), mediana R$ 116 | **5,2% (99/1.887), mediana R$ 104** |
| Flex, 7 a 20 dias | 3,4% (24/712) | 2,1% (15/712) |
| Flex, 21 a 60 dias | 15,4% (139/900) | 9,2% (83/900) |
| Flex, 61+ dias | 15,3% (42/275) | 0,4% (1/275) |
| Hora boa (acerto do sinal) | 99,1% (115/116) | linha de base sem sinal: 93,0% (1.499/1.612) |

Correções pedidas:

1. **Bloqueante:** na flexibilidade, base e "menor depois" usam conjuntos de datas diferentes. Uma data medida só depois entra mais barata e conta como queda, e isso responde por cerca de metade dos acertos. É preciso fixar o conjunto de datas com preço no momento de começar.
2. O R$ 50 não é o que derruba a faixa de 7 a 20 dias (sem ele, continua 3,4%). Quem derruba é o uso do menor preço da janela.
3. A hora boa só pode ser mostrada ao lado da linha de base sem sinal, e só com janelas fechadas.
4. As âncoras se sobrepõem: para o critério de 30 janelas fechadas e para a mediana, contar janelas distintas.

**Atualização 04/12/2026, 13h22 UTC: validada** a versão corrigida (`fase0-estrategia` 757487a). Recalculei em produção (1.433 mudanças): data fixa 7,0% (113/1.612); flexibilidade 5,2% (99/1.887), sendo 7 a 20 dias 2,1%, 21 a 60 dias 9,2% e 61+ 0,4%; 51 de 428 janelas distintas com acerto, todas abertas; mediana de R$ 99 por pessoa (um valor por janela); hora boa 115/116, mostrada com a linha de base. Tudo parcial: sem janela fechada, nada se compara com a meta de 15%.

## Método das alavancas da taxa (ADR 0020, eddf33a), 04/12/2026

**Validado com 4 correções** (parecer enviado ao Engenheiro):

1. **B, preço por aeroporto:** o preço da pessoa é o menor entre os aeroportos da cidade em cada instante, com o conjunto de aeroportos fixo no início. "Algum aeroporto caiu" não conta. A comparação vale só onde a consulta por cidade e a por aeroporto devolveram preço. Reportar também quantas vezes o menor por aeroporto ficou abaixo do menor da cidade.
2. **A, hora em hora:** nada de comparar períodos diferentes. No mesmo período, comparar a série de hora em hora com ela mesma afinada para a grade antiga de 3 em 3 h, sempre com a duração das quedas novas.
3. **Regra de decisão antes de coletar:** a medida, a amostra mínima e o ganho mínimo (sugestão: +2 pontos, com o intervalo de 95% acima de zero) ficam registrados na ADR.
4. **O número ao CEO é sempre a mesma régua (0016/0019),** com a coleta nova ao lado da antiga.

**Conferência da coleta B, 05/12/2026 (só SELECT, 00h00 a 12h55 UTC).** 184 fotos, 440 respostas de aeroporto, 39 nulas (8,9%). Em 1.596 pares (horário, data), o menor por aeroporto foi **igual** ao da cidade em 100% dos casos e **menor em 0%**. Ainda não é veredito: a leitura combinada é em 19/12. O sinal inicial é de que a consulta por cidade já devolve o mínimo dos aeroportos. As 4 datas vistas só no aeroporto seguem a regra do conjunto fixo e não contam como queda.

## Gatilho "promoção fora da janela" (ADR 0021, fe1a89f), 05/12/2026

**Validado com 5 correções** (parecer enviado ao Engenheiro):

1. "Caiu 20% em 24 h" exige preço anterior daquela data nas 24 h. Data nova ou que reaparece não dispara (viés de cobertura).
2. O caminho pelo teto da pessoa vale só se a data também ficar abaixo do menor preço da janela.
3. Economia mínima de R$ 50 por pessoa abaixo do menor preço da janela.
4. Recontagem com denominador (janelas avaliadas), datas-promoção distintas (rota + data) e quanto tempo cada preço durou.
5. Regra de desligar, registrada antes: se menos de 50% dos avisos forem confirmados na SerpApi nas 2 primeiras semanas, o gatilho desliga.

O gatilho fica fora da régua da Fase 0. Se vem ligado por padrão, decide o CEO.

**Atualização 06/12/2026: números da ADR 0021 validados** (3ee87dd). De 30/11 12h a 05/12 12h UTC: 16 de 1.518 instantes (1,05%), 7 de 318 janelas, 5 datas-promoção distintas, todas de SAO, cada uma durando 30 h ou mais. Conferi 2 casos na medição: SAO-JPA 11/01 (745 → 509, cerca de 66 h, depois subiu para 1.035) e SAO-SSA 15/01 (562 → 340, ainda 339–343 dois dias depois). Pode implementar desligado até a decisão do CEO.

## Regra de desligar da promoção fora da janela (ADR 0021), fechada em 07/12/2026

Registrada antes de ligar. Vale do primeiro aviso real (`trip_alerts.tipo = 'promo'`, conta externa, fora o `user_id` 1) até 14 dias depois.

**Medida principal (decide):** confirmação no Google Flights.
- Numerador: avisos de promoção com `price_proofs.conferencia = 'confirmado'` (Google até 10% acima do preço avisado, `TOLERANCIA` em `src/confirm.ts`).
- Denominador: avisos de promoção conferidos (`confirmado` + `diferente`). `sem_cota`, `sem_dado`, `erro` e `desligado` ficam fora da conta e são reportados à parte. Se forem mais da metade dos avisos, a medida não vale e isso é dito.
- **Menos de 50% confirmados: o gatilho desliga (`PROMO_FORA_JANELA` volta para "0") e volta para a Receita.**
- Amostra mínima: 5 avisos conferidos. Com menos de 5 em 14 dias, a janela se estende até chegar a 5, no máximo 28 dias. Com menos de 5 em 28 dias, desliga por falta de prova e volta para a Receita. Nenhuma decisão é tomada com 1 ou 2 avisos.

**Medida secundária (só informa, não decide):** preço ainda lá no clique. O clique não guarda a data do voo nem o aviso (`offer_clicks` tem `sub_id` da viagem, `via` e hora). Por enquanto conta um clique na mesma viagem até 48 h depois do aviso de promoção; "ainda lá" quer dizer que o último preço de `target_price_history` daquela data antes do clique está até 10% acima do preço avisado. Se a viagem também teve aviso de queda nessas 48 h, o clique é ambíguo e sai da conta. Pedido ao Engenheiro, sem urgência: gravar no clique a data do voo e o id do aviso, para essa medida ser exata.

**Relatório:** no dia 14 (ou quando chegar a 5 conferidos), nos números do dia: avisos, conferidos, confirmados (n e %), sem conferência por motivo, cliques, preço ainda lá (n/n) e economia mediana por pessoa contra o menor preço da janela. A decisão de desligar é automática pela regra; religar depende de nova validação da Receita.

## CAC máximo oficial para o Teste 1 de Meta Ads (pedido do Head de Marketing, 07/12/2026)

**Hoje não há dado real** (0 pessoas externas ativadas, 0 cliques externos, nenhuma comissão registrada). Por isso o valor oficial é uma **faixa de hipóteses**, por pessoa ativada, receita de 1 ano, margem de 50%, sem contar parentes convidados:

| Cenário | Compram pelo link no ano | Compras/ano | Valor da compra | Comissão | Receita/ano | **CAC máximo** |
|---|---|---|---|---|---|---|
| Pessimista | 10% | 1 | R$ 2.400 | 1,0% | R$ 2,40 | **R$ 1,20** |
| Base (o EXEMPLO de `aquisicao.md`) | 30% | 1 | R$ 2.400 | 2,5% | R$ 18 | **R$ 9** |
| Otimista | 50% | 1,5 | R$ 2.400 | 3,0% | R$ 54 | **R$ 27** |

Todas as linhas são hipóteses. A Aviasales paga uma parte da receita dela, não um % da passagem (`contexto-raero.md`). Por isso os 2,5% da base não estão confirmados e podem ser otimistas. Só Kiwi (3%) e Trip.com (1–5,5%) pagam % declarado. **Para a regra do teste vale a base, R$ 9**, com a faixa ao lado.

**Quando passa a ter dado real:** a primeira atualização sai no fechamento do mês seguinte à primeira comissão que aparecer no painel do afiliado com o SubID de uma conta externa. A comissão aparece no painel semanas depois da compra. "Dado real" de verdade exige pelo menos 10 compras rastreadas. No ritmo da Alfa (até 50 pessoas), isso não acontece antes do fim do Teste 1. Reviso a faixa em todo fechamento de mês (01/01, 01/02, 01/03).

**Parecer sobre a regra de decisão do teste:**
1. **≤ 1× é inalcançável com a amostra do teste.** Gastar R$ 1.500 a R$ 9 por pessoa exige cerca de 167 ativados, e o teste tem até 30 vagas. A comparação válida é pela estimativa (custo por inscrito ÷ taxa de ativação), declarada como estimativa e com intervalo.
2. **Amostra mínima:** com menos de 10 ativados vindos do pago, a taxa de ativação não é medida e não decide nada. Nesse caso o resultado é "custo por inscrito medido; custo por ativado indeterminado".
3. **"Continuar" não é escalar enquanto não houver comissão registrada.** Mesmo com ≤ 1×, a receita por pessoa ainda é hipótese. Continuar = novo teste do mesmo tamanho, até a primeira comissão real.
4. **Concordo com as faixas de 1× a 3× e > 3×,** desde que sejam calculadas contra a base (R$ 9) e reportadas também contra a faixa (R$ 1,20–27).
