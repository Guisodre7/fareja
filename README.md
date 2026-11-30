# Raero

O radar das passagens (antes "Radar Aéreo" e, por pouco tempo, "Fareja"). Domínio: raero.com.br. Monitor de passagens aéreas para famílias: busca configurável pelo painel, consultas automáticas, alertas no celular, histórico de preços e links para conferir e comprar nos sites oficiais.

- **Stack:** um único Cloudflare Worker (TypeScript), banco Cloudflare D1, interface web instalável servida pelo próprio Worker e um Cron Trigger. Sem framework de frontend e sem etapa de build.
- **Decisões de marca e interface:** `DESIGN.md`. **Regras para quem programa:** `CLAUDE.md`.
- **Nome técnico:** o Worker e o banco continuam `radar-aereo` para não quebrar o endereço já publicado.

> **Preços podem mudar a qualquer momento antes da compra.** O sistema não reserva assentos e nunca inventa preços, disponibilidade, bagagem ou horários.

## Endereços

- `https://raero.com.br/` — página pública (promessa, como funciona, preço, lista de espera, privacidade em `/privacidade`).
- `https://admin.raero.com.br/` — admin de operação (`/admin/`: Fase 0, lista de espera, convites, usuários, cliques, fontes, agendador, auditoria), atrás do Cloudflare Access. O painel pessoal antigo continua em `/painel/` até o Access do app existir.
- `https://app.raero.com.br/` — app do público na Alfa (só por convite): entrar por link ou código, viagens, avisos, minha conta.
- `app.raero.com.br/viagens/` — painel pessoal do dono no endereço novo, atrás do Cloudflare Access (só o caminho /viagens).
- O endereço `radar-aereo.radar-aereo.workers.dev` serve só o site público, como reserva; `/painel` ali vai para o admin.
- Arquitetura da Fase Alfa, decisões e plano: `docs/arquitetura/`.
- `POST /api/lista` — lista de espera, sem sessão, limitada por IP; a contagem aparece no cartão "Medição da Fase 0".

## Fase 0 (dezembro de 2026)

- **Marca Raero e paleta decidida** (verde-azulado; vermelho só para preço que subiu).
- **Rotas de medição:** 24 rotas Sudeste/Centro-Oeste ↔ Nordeste (configuráveis em Configurações → Rotas de medição), coletadas pela Travelpayouts a cada 6 horas, com prioridade menor que as viagens do usuário. Grava só as mudanças de preço.
- **Taxa de resultado:** no Painel, o cartão "Medição da Fase 0" mostra em quantas vezes o menor preço caiu 5% e 10% depois que alguém começaria a acompanhar, e quanto tempo dura um preço que caiu. Rota da API: `GET /api/metrics`.
- **Identificador de afiliado:** "Abrir oferta" passa por `/api/go/<id>`, que registra o clique e acrescenta o SubID (`marker=SEU_ID.o<id da oferta>`) aos links da Aviasales. Nas estatísticas da Travelpayouts, cada venda aparece com o número da oferta.
- **Skills do projeto** em `.claude/skills` (frontend-design, animate, review-animations, web-design-guidelines, accessibility-engineering), auditadas e com licença.

Para ativar o SubID, cadastre o seu marcador de parceiro (número em Travelpayouts → Perfil):

```bash
npx wrangler secret put TRAVELPAYOUTS_MARKER
```

Para publicar esta versão:

```bash
npx wrangler d1 migrations apply radar-aereo --remote
```

```bash
npx wrangler deploy
```

---

## 1. Fontes de preço: o que foi investigado e o que está integrado

| Fonte | Situação | Por quê |
|---|---|---|
| **Travelpayouts / Aviasales Data API** (`/aviasales/v3/prices_for_dates`) | **Integrada** (ativa quando há `TRAVELPAYOUTS_TOKEN`) | Cadastro gratuito no programa de afiliados, sem cartão. Retorna preços do **cache** de buscas de usuários da Aviasales (últimos ~2 dias), **para 1 adulto**. → sempre **INDICATIVO**; total do grupo = preço unitário × passageiros (rotulado como estimativa). Uma chamada cobre um par origem/destino para o mês inteiro. |
| **SerpApi – Google Flights API** | **Integrada** (ativa quando há `SERPAPI_KEY`) | O plano gratuito da SerpApi oferece 250 buscas/mês (segundo o changelog da SerpApi de jul/2025). Consulta com a composição exata do grupo e da classe. → **INDICATIVO** ("cotado para o grupo"). Cota pequena: por padrão, no máximo 1 consulta a cada 6 h por data, 20/dia e 200/mês. |
| Amadeus Self-Service | Não integrada | O portal self-service foi **desativado em 17/07/2026** e as chaves foram desligadas. Só restou o Enterprise (contrato comercial). |
| Kiwi.com Tequila | Não integrada | O cadastro self-service foi fechado; o acesso exige aprovação como parceiro B2B. |
| Duffel | Não integrada | O modo live exige verificação da empresa, e o serviço cobra por "excess search" (US$ 0,005 por busca acima de 1.500 buscas por reserva). Há risco de custo, o que viola a regra de custo zero. |
| Skyscanner, Kayak, Decolar | Só links manuais | As APIs são restritas a parceiros comerciais. |
| GOL, LATAM, Azul | Só links manuais | Não há API pública. Os sites têm proteção antibot e o scraping violaria os termos de uso. |
| Skills/MCPs de voo do Claude Code (flightclaw, fast-flights, google-flights MCP etc.) | Não adotadas | Todas raspam o Google Flights diretamente ou automatizam o navegador, às vezes com proxies residenciais. Isso viola os termos do Google e é frágil. Nenhuma oferece uma fonte autorizada. |

**CONFIRMADO:** nenhuma fonte gratuita disponível consegue garantir preço e assentos para 4 passageiros, porque isso só acontece no fluxo de compra da companhia. Por isso nenhuma oferta é marcada como CONFIRMADA automaticamente. Depois de conferir no site da companhia, você pode clicar em **"Confirmei"** e informar o total. A oferta passa a aparecer como *CONFIRMADO (manual)* até expirar o prazo de validade da fonte. A arquitetura já aceita um adaptador com evidência de companhia aérea (`airline_confirmed`), caso surja um.

**Escopo do preço na SerpApi:** a documentação não diz se `price` é por pessoa ou do grupo. Na primeira consulta, o adaptador faz **uma** busca extra com 1 adulto (que conta na cota), compara os mesmos voos e grava o resultado da calibração. Enquanto isso não for verificado, o painel mostra o aviso "escopo do preço não verificado".

### Estados das ofertas

- **CONFIRMADO**: evidência da companhia ou confirmação manual sua, dentro do prazo de validade.
- **INDICATIVO**: preço encontrado, mas não garantido para o grupo.
- **DESATUALIZADO**: passou do prazo de validade da fonte (configurável) ou não apareceu na consulta mais recente.
- **INDISPONÍVEL**: a consulta falhou ou não trouxe resultado (aparece em "Cobertura das consultas").

---

## 2. Executar localmente (sem conta e sem custo)

Requisitos: Node 20 ou superior.

```bash
cd radar-aereo
```

```bash
npm install
```

```bash
cp .env.example .dev.vars
```

Edite `.dev.vars` e defina pelo menos `ADMIN_PASSWORD` (8 caracteres ou mais). Os tokens das fontes são opcionais: sem eles, o painel funciona apenas com os links manuais.

```bash
npm run db:migrate:local
```

```bash
npm run dev
```

Abra http://localhost:8787 e entre com a senha. Para simular o cron, rode em outro terminal:

```bash
curl "http://localhost:8787/__scheduled?cron=*/5+*+*+*+*"
```

Testes automatizados e verificação de tipos:

```bash
npm run check
```

---

## 3. Publicar no Cloudflare (plano Workers Free)

Faça o deploy só quando quiser. Nada foi publicado até agora.

1. Faça login:
   ```bash
   npx wrangler login
   ```
2. Crie o banco e copie o `database_id` exibido para `wrangler.jsonc`:
   ```bash
   npx wrangler d1 create radar-aereo
   ```
3. Aplique as migrations:
   ```bash
   npm run db:migrate:remote
   ```
4. Cadastre os secrets. O comando pede cada valor; nada fica no repositório:
   ```bash
   npx wrangler secret put ADMIN_PASSWORD
   ```
   ```bash
   npx wrangler secret put SESSION_SECRET
   ```
   ```bash
   npx wrangler secret put TRAVELPAYOUTS_TOKEN
   ```
   ```bash
   npx wrangler secret put SERPAPI_KEY
   ```
5. Publique:
   ```bash
   npm run deploy
   ```
   O painel fica em `https://radar-aereo.<seu-subdominio>.workers.dev` (serve no celular e no computador).

Proteção extra opcional e gratuita: coloque o domínio atrás do **Cloudflare Access** (Zero Trust, grátis até 50 usuários), exigindo login por e-mail antes mesmo da senha do painel.

### Como obter as credenciais

- **Travelpayouts:** crie uma conta gratuita em travelpayouts.com, entre no programa Aviasales e copie o token em *Profile → API token*. Opcionalmente, use o *marker* em `TRAVELPAYOUTS_MARKER`.
- **SerpApi:** crie uma conta no plano Free em serpapi.com. Segundo a SerpApi, não é preciso cartão. Copie a chave em *Manage API key*. **Não assine nenhum plano pago.**
- **Telegram (opcional):** crie um bot com o @BotFather, obtenha seu `chat_id` e cadastre `TELEGRAM_BOT_TOKEN` e `TELEGRAM_CHAT_ID`. Depois **marque** "Enviar também pelo Telegram" em Configurações. Sem isso, nenhuma mensagem externa é enviada.

> Não consegui verificar no site oficial as condições atuais de cadastro da Travelpayouts e da SerpApi, porque a rede deste ambiente bloqueou os dois domínios. Confirme ao se cadastrar que não há cobrança nem exigência de cartão. Se houver, simplesmente não configure aquela fonte.

---

## 4. Custos e limites

Tudo foi pensado para caber no **plano Workers Free**. No plano gratuito, o Cloudflare **não cobra**: ao passar de um limite, as requisições falham até o limite ser renovado.

| Recurso (Free) | Limite | Uso estimado |
|---|---|---|
| Requisições Workers | 100.000/dia | Cron: 288/dia, mais o uso do painel |
| CPU por invocação | 10 ms (a espera de rede não conta) | Processamento enxuto e incremental (no máximo 3 consultas por batida do cron) |
| Subrequests | 50 por invocação | Poucas por execução; o D1 usa lotes (`batch`) |
| Cron Triggers | 5 por conta | Usa 1 |
| D1 | 5 milhões de linhas lidas/dia, 100 mil linhas gravadas/dia, 5 GB | Algo como 10 mil a 20 mil linhas gravadas/dia com as duas fontes ativas |
| Static Assets | Sem cobrança | Painel |

**Riscos de custo:**
- Se a sua conta Cloudflare estiver no **Workers Paid** (US$ 5/mês), o uso acima da franquia passa a ser cobrado. Com este projeto isso é improvável, mas confira em *Workers & Pages → Plans*.
- SerpApi e Travelpayouts: os limites de consumo do painel (por hora, dia e mês) param as consultas antes da cota. Os padrões da SerpApi (200/mês) deixam margem dentro das 250 gratuitas.
- Vercel e Firebase **não são usados**.

### Frequência real

O cron dispara a cada 5 minutos, mas cada fonte só é consultada quando o intervalo efetivo vence. O intervalo efetivo é o maior entre o configurado, o mínimo da fonte e o mínimo do adaptador. Valores padrão: Travelpayouts a cada 15 min por rota/mês (são dados de cache, consultar mais seria desperdício) e SerpApi a cada 6 h por data (cota de 250/mês). O painel mostra a frequência real de cada fonte em "Fontes e links".

---

## 5. Como usar

- **Painel**: melhor preço (dentro dos critérios), melhor confirmado, melhor indicativo, total do grupo, contagem de ofertas válidas e desatualizadas, última consulta bem-sucedida, próxima consulta, situação das fontes e a cobertura de cada consulta. As datas são chips: **"+ Adicionar data"** inclui, por exemplo, 13/11 em dois cliques, e o ✕ remove.
- **Ofertas**: tabela que vira cartões no celular. Tem filtros rápidos (menor preço, confirmado, diretos, orçamento, critérios), filtros por data, aeroporto, companhia e bagagem, e ordenação por preço, data, duração ou conexões. Cada oferta tem os botões "Abrir oferta", "Histórico" e "Confirmei".
- **Histórico**: uma série por data + rota + companhia + classe + bagagem + grupo + fonte (tarifas diferentes nunca se misturam), com gráfico e horário de cada observação.
- **Alertas**: prioritário (≤ R$ 500), desejado (≤ R$ 600), oportunidade (≤ R$ 700), queda relevante, oferta confirmada, fonte com falha e resultados desatualizados. Há deduplicação e intervalo de silêncio configurável.
- **Configurações**: todos os filtros de viagem, preço, bagagem, monitoramento (incluindo limites por fonte) e alertas. Você pode salvar, duplicar, ativar outra configuração e restaurar versões anteriores ou os valores iniciais.
- **Fontes e links**: situação, consumo e frequência real de cada fonte; links de pesquisa manual por data e destino (Google Flights, Aviasales, Skyscanner, Kayak, Decolar, LATAM, GOL e Azul); log das execuções.

---

## 6. Arquitetura

```
src/
  index.ts          fetch (API + arquivos estáticos) e scheduled (cron)
  api.ts            rotas REST e montagem do painel
  auth.ts           senha + cookie HMAC HttpOnly/SameSite=Strict, limite de tentativas de login
  config.ts         modelo, valores iniciais e validação da configuração
  db.ts             acesso ao D1 (configs, versões, trava, cotas, estados)
  scheduler.ts      rodada incremental: trava, prioridade (datas mais próximas), cache,
                    cotas, backoff exponencial e circuit breaker
  offers.ts         deduplicação, histórico, classificação de estado e critérios
  alerts.ts         regras, deduplicação/silêncio e Telegram opcional
  links.ts          links de pesquisa manual
  sources/          adaptadores independentes (travelpayouts.ts, serpapi.ts)
migrations/         schema D1
public/             painel (HTML/CSS/JS, CSP estrita, sem segredos)
test/               vitest com SQLite real (node:sqlite) rodando as mesmas migrations
```

Para adicionar uma fonte, implemente `SourceAdapter` (`src/sources/types.ts`) e registre-a em `src/sources/index.ts`. Falhas de uma fonte nunca afetam as outras.

Segurança: o painel exige `ADMIN_PASSWORD` e fica bloqueado se ela não estiver definida. A sessão usa um cookie assinado. As requisições que alteram dados exigem o cabeçalho anti-CSRF. As respostas têm cabeçalhos CSP, `X-Frame-Options` e `noindex`. Logs e erros passam por `redact()`. Tokens nunca aparecem em URL de log, no frontend ou no repositório. `.env` e `.dev.vars` estão no `.gitignore`.

---

## 7. O que foi testado e o que está pendente

**Testado (executado):**
- 50 testes automatizados (`npm run check`), cobrindo: mudança, inclusão (13/11) e remoção de datas; passageiros; orçamento; total para 4; confirmado × indicativo; desatualizado; deduplicação de ofertas e de alertas; falha de uma fonte isolada; backoff e circuit breaker; limites de consulta; cache e trava; persistência; proteção de credenciais; ausência de resultados; nenhuma API configurada; calibração da SerpApi; Telegram desligado por padrão. Os adaptadores foram testados com **respostas sintéticas** (`test/fixtures/synthetic.ts`, marcadas como tal).
- Execução local real no runtime do Workers (`wrangler dev` + D1 local): login, cron simulado, "Pesquisar agora", adição de 13/11 e persistência.
- Interface no Chromium em 1366 px e 390 px: sem erros de JavaScript nem de CSP e sem rolagem horizontal no celular. Adicionar data e salvar configuração persistem após recarregar a página.

**Pendente (depende de você):**
- **Nenhuma chamada real** à Travelpayouts ou à SerpApi foi feita: a rede deste ambiente bloqueia esses domínios e ainda não há tokens. O formato das respostas segue a documentação pública. Na primeira consulta real, confira a aba "Fontes e links". Se algo não bater, o erro aparece lá, sem derrubar o sistema.
- O deploy no Cloudflare (seção 3) depende do seu login e da sua autorização.
- Os links manuais "não oficiais" (Google Flights, Skyscanner, Kayak, Decolar) usam formatos públicos de URL sem documentação oficial; os das companhias abrem a página inicial.
- Ainda sem suporte: ida e volta, e-mail (não há serviço SMTP gratuito configurado) e confirmação automática junto às companhias.

## 8. Notificações no celular (push nativo, sem Telegram)

**iPhone (iOS 16.4 ou mais recente):**
1. Abra o painel no **Safari** → botão **Compartilhar** → **Adicionar à Tela de Início**.
2. Abra o RADAR AÉREO **pelo ícone** na tela de início e entre com a senha.
3. Aba **Alertas** → **Ativar notificações** → **Permitir**.
4. Toque em **Enviar notificação de teste**.

Android e computador: basta abrir o painel no navegador e fazer os passos 3 e 4.

Cada rodada com novidades gera **uma** notificação (o alerta mais importante + quantos outros). Tocar nela abre a aba Alertas, onde cada alerta tem o botão **Abrir oferta**. Implementação: Web Push padrão (VAPID + aes128gcm) com WebCrypto, sem serviço pago. A chave VAPID é gerada no primeiro uso e guardada no D1; para usar um secret próprio, defina `VAPID_PRIVATE_JWK` (JWK de uma chave ECDSA P-256).

**Alerta "novo menor preço":** além das faixas de R$ 500/600/700, avisa sempre que o melhor preço por pessoa (dentro dos critérios) cair pelo menos R$ 10 (configurável) em relação ao menor já avisado nas últimas 24 h, e informa o melhor preço atual quando não houve aviso nas últimas 24 h.

**Modo de busca individual (padrão):** o Google Flights é consultado para 1 passageiro, revelando assentos baratos avulsos que a busca para 4 esconde. Compre um por vez; o total exibido é estimativa (preço unitário × passageiros). Pode ser trocado para "grupo inteiro" em Configurações.

**Telegram (opcional):** continua disponível — crie um bot no @BotFather, cadastre `TELEGRAM_BOT_TOKEN` e `TELEGRAM_CHAT_ID` com `npx wrangler secret put` e marque a opção em Configurações.
