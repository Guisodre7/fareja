# Diário da Alfa

Uma entrada por etapa publicada: o que entrou no ar, como testar, o que vem depois.

## Etapa 1 — NO AR desde 30/11/2026, 02:51 UTC

**O que muda quando for publicada**
- workers.dev mostra só o site público; `/painel` ali leva para admin.raero.com.br; links antigos de "Abrir oferta" continuam funcionando.
- raero.com.br e workers.dev não expõem mais a API privada (só `/api/health` e `/api/lista`).
- admin.raero.com.br: igual a hoje até o AUD do Access ser cadastrado; depois disso, o Worker confere o login do Access em todo pedido.
- app.raero.com.br/viagens/: o mesmo painel, para as suas viagens pessoais. Fica fechado até a aplicação do Access dele existir.
- Migration 0005: log de auditoria (quem fez o quê no painel) e prova de consentimento na lista de espera.

**Como testar depois de publicar**
1. Abrir `https://radar-aereo.radar-aereo.workers.dev/painel/`: deve ir para o admin.
2. Abrir `https://radar-aereo.radar-aereo.workers.dev/api/dashboard`: deve dar 404.
3. Entrar no admin, tocar em "Enviar notificação de teste": deve chegar.
4. Cadastrar um e-mail de teste na lista de espera em raero.com.br: deve dar certo.

**Próximo:** etapa 2 (admin novo, só operação).

**Conferido em produção (pela API da Cloudflare):** migration 0005 aplicada; versão nova ativa; app.raero.com.br ligado ao Worker; o cron seguiu rodando a cada 5 minutos depois da publicação (02:55:57 UTC).

**Correção publicada junto (30/11):** o runtime do Workers recusava iniciar porque o arquivo principal exportava constantes de texto (`ADMIN_HOST`). O roteamento foi para `src/router.ts`; um teste impede que volte. `npm run dev` agora usa `--local-upstream`, porque sem isso o Worker local se via como raero.com.br.

## Etapa 2 — publicada em 30/11/2026

**O que muda**
- admin.raero.com.br abre o **admin novo** (`/admin/`): Visão geral, Fase 0, Lista de espera, Cliques, Fontes e cotas, Agendador e Auditoria. Só leitura, exceto reativar uma fonte (só o papel dono, registrado na auditoria).
- A régua da Fase 0 mostra a taxa de resultado (quedas de 5% e de 10%) contra a meta de 15%, separando número definitivo (data já partiu) de parcial. Sem veredito com menos de 30 ativações fechadas.
- Lista de espera com e-mails mascarados, semanas e rotas pedidas; cliques por dia, fonte, tela e SubID.
- Entrada: enquanto o Access não estiver configurado no Worker, uma tela de entrada com a marca pede a senha; depois, o login é só o do Access, e "Sair" usa o logout do Access.
- O painel antigo continua em admin.raero.com.br/painel/ ("Minhas viagens" no menu). Quando `ACCESS_AUD_APP` existir, ele passa sozinho para app.raero.com.br/viagens/.
- Migration 0006: `admin_users` (papéis dono e leitura).

**Verificação feita:** 84 testes; Worker rodando localmente com dados sintéticos; capturas no computador e no celular, claro e escuro; axe-core 4.13.0 (versão do script do repositório) sem violações em todas as telas; checklist `web-design-guidelines`.

**Como testar depois de publicar**
1. Abrir https://admin.raero.com.br/: deve abrir o admin novo (entrar com a senha, até o Access ser ligado no Worker).
2. Visão geral: conferir a régua e os números da lista de espera.
3. Menu → Minhas viagens: deve abrir o painel antigo, com as viagens.

## Etapa 3 — contas no app: NO AR desde 30/11/2026, 03:02 UTC (cron confirmado às 03:05:57)

**O que muda**
- **app.raero.com.br** passa a ter: Entrar (link + código de 6 dígitos por e-mail, sem senha), Convite (cria a conta com o consentimento registrado) e Minha conta (aparelhos conectados, sair de um ou de todos, e-mails de novidades liga/desliga, baixar meus dados em JSON, excluir a conta com confirmação).
- **Alfa só por convite:** quem não tem conta não recebe e-mail, e a resposta é sempre a mesma (não revela quem tem conta).
- **Admin → Lista de espera:** botão "Convidar" em cada pessoa; **Admin → Convites:** situação de cada convite (enviado, aceito, vencido, e-mail não enviado).
- O painel pessoal provisório fica em app.raero.com.br/viagens/ (atrás do Access) e a API dele em /viagens/api.
- Política de privacidade atualizada (contas, Cloudflare e Brevo, prazos, excluir pela própria conta).
- Migration 0007: `users`, `sessions`, `login_tokens`, `consents`, `invites`.

**Segurança:** link e código só como hash no banco, 15 minutos, uso único, 5 tentativas por código, limite por IP e por pessoa; cookie `__Host-` HttpOnly, Secure, SameSite=Lax, guardado como hash, 30 dias sem uso ou 90 no total; cabeçalho anti-CSRF em todo pedido que muda dados; testes de isolamento entre contas.

**Enquanto a chave da Brevo não existir:** nada quebra. Convites ficam registrados como "e-mail não enviado" e a tela de entrar mostra um aviso.

**Verificação:** 96 testes; telas do app no celular (claro e escuro) e no computador, com axe-core sem violações.

**Como testar depois de publicar (com a chave da Brevo cadastrada)**
1. Entre na lista de espera em raero.com.br com um e-mail seu de teste.
2. Admin → Lista de espera → Convidar. O e-mail "Sua vaga no Raero abriu" deve chegar.
3. Abra o link, marque a primeira caixa e crie a conta: deve abrir "Minha conta".
4. Saia, entre de novo pelo código, baixe os dados e, por fim, exclua a conta.

## Etapa 4 — viagens por pessoa e consultas compartilhadas: NO AR desde 30/11/2026, ~03:08 UTC

**O que muda**
- **Minha conta → Suas viagens:** a pessoa escolhe de onde sai e para onde vai (cidades, não códigos), o mês, opcionalmente uma faixa de dias, adultos, crianças e bebês no colo, "só voo direto" e um valor máximo por pessoa. Até 3 viagens ativas (pausar, retomar, apagar).
- Cada viagem mostra o menor preço por pessoa na faixa escolhida, o total estimado do grupo, quanto caiu desde o início, o voo (companhia, horário, paradas) e quando o preço foi visto, sempre como **indicativo**. "Ver no site de compra" registra o clique com SubID `t<número da viagem>`.
- **Consultas compartilhadas:** uma consulta por rota + mês + "só direto", não importa quantas pessoas. Mais ou menos de hora em hora, até 4 por batida do cron, com limites próprios (`alvos`: 60/h, 1.000/dia, 25.000/mês), separados dos do painel pessoal.
- **Avisos por pessoa:** a primeira medição é o ponto de partida (não avisa); depois, avisa quando o preço cai 5% ou mais em relação ao último aviso (ou ao início) e fica abaixo do limite da pessoa, no máximo um aviso a cada 6 horas por viagem. Aviso no app e push só nos aparelhos daquela pessoa.
- **Isolamento do push:** o painel pessoal manda só para os aparelhos dele (sem dono); os aparelhos de usuários só recebem os próprios avisos.
- **Fase 0 protegida:** as consultas dos usuários não entram na série da medição (ADR 0006, revisto).
- Admin: números do app na Visão geral e tabela das consultas compartilhadas no Agendador.
- Migration 0008: `trips`, `targets`, `target_prices`, `trip_alerts`; colunas `user_id` em `push_subscriptions` e `offer_clicks`.

**Decidido por padrão, revisável:** o painel pessoal (/painel e, com o Access, /viagens) continua funcionando com a sua configuração completa. As suas viagens **não** foram migradas para o app, porque a configuração antiga tem opções que a viagem simples não tem (aeroportos alternativos, bagagem, horários). Quando o app cobrir o que você precisa, é só cadastrar as viagens lá e pausar o monitoramento do painel.

**Verificação:** 103 testes (inclui: duas pessoas na mesma rota = uma consulta; aviso só para o dono; push do painel não vaza para usuários); telas no celular e no computador com axe-core sem violações.

**Como testar depois de publicar:** com uma conta de teste, cadastre uma viagem; em até uma hora (com o token da Travelpayouts) aparece o preço; Admin → Agendador mostra a consulta compartilhada.

## Etapa 5 — operação (30/11/2026)

**O que muda**
- **Admin → Usuários:** contas com e-mail mascarado, desde quando, último login, viagens, avisos, aparelhos e sessões. O dono pode **desconectar** (derruba todas as sessões) e **excluir** (confirma digitando EXCLUIR; apaga tudo, como a exclusão feita pela própria pessoa). Tudo vai para a auditoria.
- **Staging:** Worker e banco próprios (`radar-aereo-staging`, banco já criado e com as migrations), só no workers.dev, sem cron; workflow manual "Publicar staging".
- **Backup semanal no R2:** workflow `backup.yml` pronto. Depende de você habilitar o R2 e criar o bucket (pendências).

**Adiado de propósito (com o motivo registrado nos ADRs)**
- **Fila de avisos (ADR 0007):** o volume da Alfa cabe no cron; o ADR lista os sinais que mandam implementar.
- **Passkeys (ADR 0004):** o login por link e código ainda nem foi usado; passkey entra com uso real.

**Verificação:** 105 testes; configuração de staging conferida com `wrangler deploy --dry-run --env staging`.

## Situação geral depois da etapa 5
- No ar: admin novo (só operação), contas por convite, viagens por pessoa com consultas compartilhadas, avisos por pessoa, auditoria, consentimento com versão, exportar e excluir dados.
- Falta de você para as pessoas começarem a usar: **chave e remetente da Brevo** (sem isso, nenhum convite chega). Para o login do Access no Worker e o /viagens: os AUDs. Para backup: o R2. Lista completa em `pendencias-guilherme.md`.
- Portão da Fase 0: Admin → Visão geral mostra a taxa medida contra a meta de 15%. Convidar é decisão sua.

## Etapa 6 — aquisição medida: NO AR desde 02/12/2026, 20:03 UTC (autorizada pelo dono; cron confirmado às 20:05:57)

**O que muda quando publicar**
- Cadastro da lista guarda a campanha do link (utm_*) e o código do clique do anúncio (90 dias), sem cookie.
- Admin → **Campanhas**: cadastros, contas, ativados e cliques por campanha e por criativo; números da indicação.
- App: em cada viagem, "Quem mais vai nessa viagem? Convide para acompanhar o preço junto". Quem aceita (página /junto) ganha a conta e a mesma viagem.
- Política de privacidade atualizada (origem do cadastro e convite para acompanhar junto).
- Migration 0009 (aditiva): colunas utm_*/gclid/fbclid em `waitlist`; tabela `trip_invites`.

**Verificação:** 111 testes; axe-core sem violações nas telas novas.

**Como usar nos anúncios:** todo link com `?utm_source=instagram&utm_medium=paid_social&utm_campaign=sao-joao&utm_content=video-1` (minúsculas, sem espaço).

## Sala de Gestão, etapas 1 e 2: NO AR desde 02/12/2026, ~23:48 UTC

**O que muda quando publicar**
- Admin ganha o grupo **Sala de Gestão**: Hoje (abre direto aqui), Conversas, Quadro, Organograma, Atas e boletins.
- **API dos agentes** em `https://agentes.raero.com.br/api/mesa/agente/...`, com `Authorization: Bearer <AGENT_API_TOKEN>`. Fica desligada (503) até o secret existir.
- Migration 0010 (aditiva): `org_roles` (22 cargos), `mesa_messages`, `tasks`, `approvals`, `mesa_reports`.
- Push para você a cada novo pedido de "sim".

**Verificação:** 118 testes (token, isolamento do endereço, "só o botão do CEO aprova", texto não aprova, auditoria); axe-core sem violações nas telas novas, no celular e no computador, claro e escuro.

## Backlog do CEO (03/12/2026), item 9: Markdown seguro na Sala de Gestão — publicado

- Boletins, números, atas, mensagens e descrições de tarefa aparecem formatados: títulos, listas, tabelas (números alinhados à direita), citações, negrito, itálico, código e links.
- Seguro: tudo é escapado antes de formatar (HTML cru vira texto); link só `https://` (abre em nova aba) ou caminho `docs/...` (mostrado como texto). Cada quebra de linha do agente é mantida.
- `public/admin/markdown.js`; 5 testes novos (inclui tentativa de injeção); axe-core sem violações.

## Backlog do CEO, item 1: experiência do app no celular — publicado (03/12/2026)

- **"Suas viagens" virou a tela principal:** avatar com iniciais, cartões de viagem com o preço grande, total do grupo, queda desde o início, voo e "Ver no site de compra"; estados de carregando (esqueleto), vazio (com chamada para a primeira viagem) e erro (com "Tentar de novo"). Os dados da conta ficaram recolhidos em "Sua conta".
- **Nova viagem em tela própria (`/nova-viagem`):** busca de cidade ou aeroporto com sugestões (cidade, aeroporto e estado; aceita "sampa", "floripa", "bh", sem acento), botão de trocar origem e destino, meses em botões, "Só alguns dias do mês" com seletor de datas preso ao mês, passageiros com − e +, valor com máscara de reais ("R$ 550,00"), "Só voo direto" como chave, validação em linha com foco no primeiro erro e botão principal fixo no rodapé.
- **Um único movimento:** o radar girando no botão enquanto a viagem é criada (respeita "reduzir movimento").
- Depois de criar, a conta mostra a confirmação e chama para ligar os avisos no celular.
- Correção encontrada no caminho: os meses empurravam a página além da tela e o navegador reduzia o zoom de tudo.
- Lista de cidades ampliada (37 opções, com aeroportos de São Paulo, Rio e BH separados).

**Verificação:** 122 testes; Playwright com iPhone 13 emulado, claro e escuro: conta, formulário vazio, erros, sugestões e preenchido; axe-core sem violações; sem erros nem avisos no console; sem rolagem lateral.

## Correção urgente: link de compra abria a página inicial da Aviasales — publicada (03/12/2026)

**O problema.** "Ver no site de compra" montava `search.aviasales.com/flights/?origin_iata=…`, formato antigo que hoje redireciona (301) para `https://www.aviasales.com/`, sem destino, data nem voo. Conferido com `curl -IL` em 03/12.

**A correção.**
- O clique abre o **bilhete daquele preço**: o link que a Data API manda em cada registro (`/search/SSA0912SAO1?t=…`, já com `expected_price_currency=brl`), com o número de passageiros trocado para o grupo da viagem (adultos, crianças, bebês: "2", "21", "201"). Guardado por data em `target_prices.link` (migration 0011) e nas ofertas do painel.
- Sem bilhete (ou se o bilhete for de outra rota ou data), abre a **busca da data exata**: `www.aviasales.com/search/ORIGEMDDMMDESTINO<pax>`.
- O marker com SubID continua (`marker=ID.t<viagem>` no app, `ID.o<oferta>` no painel), sem perder o `t=`.
- Ofertas antigas já gravadas no banco são convertidas na hora do clique.
- Moeda: o próprio bilhete já vem em BRL. Não acrescentei parâmetros de moeda ou idioma que não pude confirmar.

**Verificação:** `test/links.test.ts` falha se algum link virar página inicial ou perder rota, data ou grupo. 127 testes. Links gerados a partir de bilhetes reais seguidos com `curl -L`: HTTP 200, e a URL final mantém tudo.

**Teste manual (1 minuto, no celular):** em app.raero.com.br, numa viagem com preço, toque em "Ver no site de compra" e confira se abre a busca daquela rota e data, com o voo daquele preço e o botão de compra.

## Backlog do CEO, item 2: engajamento com dado real — publicado (03/12/2026)

- Em cada viagem ativa: **"Última consulta hoje às 21:12: menor preço visto R$ 512 por pessoa"** e **"Próxima consulta prevista em mm:ss"**, contando até a próxima consulta que o agendador realmente vai fazer (60 minutos depois da última, na batida seguinte do cron; respeita a espera depois de erro). Ao chegar a zero: "Consultando agora; o preço atualiza em alguns minutos". Não anuncia cada segundo para leitores de tela.
- **Mini-gráfico** em degraus do menor preço por pessoa nas datas da viagem, com resumo em texto ("de R$ 560 em 28/11 para R$ 512"), e **linha do tempo** das mudanças com ↓/↑ e porcentagem. Fonte escrita no cartão.
- Histórico novo: `target_price_history` (migration 0012), gravado só quando o preço de uma data muda.
- Depois de criar a viagem, se o aviso no celular ainda não está ligado, o bloco "Avisos no celular" fica destacado; no iPhone, o passo a passo vira uma lista de 4 passos.
- Nada de urgência inventada: tudo vem do agendador e dos preços registrados.

**Verificação:** 130 testes (próxima consulta, série só nas datas da viagem, histórico só quando muda); capturas no iPhone emulado, claro e escuro; axe-core sem violações.

## Backlog do CEO, item 3: e-mails transacionais com a marca — publicado (03/12/2026)

- Base única (`renderEmail` em `src/email.ts`): estrutura em tabela (funciona no Outlook), logo em PNG hospedado em `raero.com.br/brand/raero-logo-email.png` (gerado do SVG oficial; o Gmail não mostra SVG), botão com fundo verde, link alternativo caso o botão falhe, texto de prévia, versão em **texto puro** com o mesmo conteúdo, rodapé com contato, motivo do e-mail e política de privacidade; cartão claro com texto escuro, para o modo escuro não quebrar o contraste.
- Modelos: código e link de entrada, convite da lista, "acompanhar junto", **boas-vindas** (novo: enviado ao criar a conta, com os 3 passos) e **confirmação de e-mail** (pronto para o item 4).
- **Admin → Convites → "Enviar e-mails de teste para mim"**: manda os 5 modelos, com "[TESTE]" no assunto, para o seu e-mail (no máximo uma vez a cada 10 minutos).

**Verificação:** 134 testes (logo, botão, texto puro, contato e motivo em todos; código no texto; escape de HTML); capturas na largura de celular.

**Teste manual:** Admin → Convites → "Enviar e-mails de teste para mim" → abra no Gmail do celular (claro e escuro) e, se tiver, no Outlook.

## Backlog do CEO, item 4: conta com verificação de e-mail — publicado, DESLIGADO (03/12/2026)

- Fluxo pronto para abrir ao público sem reescrever: `/criar` pede o e-mail e o "concordo", manda link e código de 6 dígitos ("Confirme o seu e-mail"), e só cria a conta depois da confirmação (com consentimento registrado e boas-vindas). Vai direto para "Nova viagem".
- Mesmas proteções do login: hash no banco, 15 minutos, uso único, 5 tentativas, limite por IP e por e-mail; a resposta não revela se o e-mail já tem conta (quem já tem só entra).
- **Atrás da chave `CADASTRO_ABERTO`, desligada.** Enquanto isso, a Alfa continua só por convite e `/criar` explica isso. Migration 0013 (aditiva): `signups`.
- **Para abrir (decisão do CEO):** revisar a política de privacidade (hoje diz "conta só para quem recebeu convite") e pôr `"CADASTRO_ABERTO": "1"` em `wrangler.jsonc` → `vars`.

**Verificação:** 137 testes (fechado por padrão; código, link, tentativas, conta existente); tela verificada com a chave ligada só no ambiente local, axe-core sem violações.

## Backlog do CEO, item 7: console limpo no app — publicado (03/12/2026)

Medido em produção (Chromium, iPhone emulado) em app.raero.com.br/conta, /entrar e raero.com.br:

- **Erro:** a Cloudflare injeta sozinha o script do Web Analytics (`static.cloudflareinsights.com/beacon.min.js`) e a nossa CSP o bloqueia. Não liberamos na CSP: a política de privacidade não prevê esse rastreamento. Correção: as páginas agora saem com `Cache-Control: ... no-transform`, que pede à Cloudflare para não mexer no HTML.
- **Issue:** "NavigationEntryMarkedSkippable" — o app empilhava no histórico um redirecionamento automático (/conta → /entrar). Agora redirecionamento sem clique substitui a entrada (o botão Voltar não cai num endereço que só redireciona de novo).
- **Aviso:** `apple-mobile-web-app-capable` está obsoleto sozinho; a meta atual `mobile-web-app-capable` foi acrescentada (a da Apple fica para iPhones antigos).

**Verificação:** 140 testes; console local sem erros. Conferência em produção depois do deploy: ver abaixo.

**Conferido em produção (03/12, depois do deploy 3a17358):** `cache-control: public, max-age=0, must-revalidate, no-transform`; console de app.raero.com.br/conta, /entrar e raero.com.br sem erros nem issues (o beacon não é mais injetado).

## Backlog do CEO, item 6: viagens internacionais — publicado (03/12/2026)

- 19 destinos fora do Brasil (América do Sul, Caribe/EUA e Europa), com país na busca ("Humberto Delgado · Portugal"). Um lado da viagem sempre no Brasil. Preço em reais, mesma fonte e mesmos limites. ADR 0015.
- Ao escolher um destino de fora, um aviso honesto: o preço vem das buscas recentes na Aviasales; em rotas menos procuradas o primeiro preço pode demorar; taxas, bagagem e documentos se confirmam no site de compra.

**Verificação:** 144 testes (lista sem códigos repetidos, Brasil ↔ exterior aceito e exterior ↔ exterior recusado, consulta em reais com `market=br`, link de compra internacional com rota e data).

**Teste manual:** criar uma viagem São Paulo → Lisboa e ver, em até 1 hora, o preço ou "ainda sem preço".

## Backlog do CEO, item 5: foto de perfil — iniciais no ar, foto aguardando decisão (03/12/2026)

- O avatar com as iniciais (cor fixa por pessoa) já está em "Sua conta".
- Upload de foto **não foi feito**: precisa de um bucket R2 próprio e de **mudança na política de privacidade** (foto é dado pessoal), que pedem o "sim" do CEO. Registrado em `pendencias-guilherme.md` → "Decisões que são suas".

## Backlog do CEO, item 8: testes de ponta a ponta e conferência da produção — publicado (03/12/2026)

- **`npm run e2e`** sobe o Worker de verdade (`wrangler dev`, banco local novo) com a Brevo e a Travelpayouts **falsas** (`e2e/mock.mjs`, dados sintéticos) e percorre, no Chromium com tela de iPhone 13: lista de espera no site → convite pelo admin → e-mail com o link → conta → viagem Salvador → Lisboa (com o aviso de internacional) → agendador → **preço mostrado = preço da fonte** → **"Ver no site de compra" abre a Aviasales na rota e na data, com o bilhete daquele preço e o marker com SubID** → notificação push entregue ao service worker e mostrada, levando à viagem → console sem erros.
- Roda no CI em todo push (`ci.yml`) e **antes de publicar** (`deploy.yml`): se o fluxo quebrar, nada vai para o ar.
- **Depois de publicar**, `e2e/smoke.mjs` confere a produção só com leituras públicas: site com a marca, `/api/health`, app/entrar, `no-transform` nas páginas e admin pedindo o login do Access (3 tentativas).
- Duas chaves só de teste (`DEV_HOST_HEADER`, `DEV_UPSTREAM_URL`) deixam o `wrangler dev` fingir os endereços e as fontes. Valem só no endereço local; um teste garante que não estão no `wrangler.jsonc`.

**Verificação:** 147 testes; `npm run e2e` passou de ponta a ponta localmente; smoke test passou contra a produção.

**O que continua manual** (aparelho de verdade): link de compra no celular, e-mails no Gmail/Outlook, notificação real no iPhone instalado e no Android, viagem internacional — em `pendencias-guilherme.md`.

## Pedido 10 do CEO: régua honesta da Fase 0 — publicado (03/12/2026)

- **O problema:** a Visão geral dizia "0 de cada 100" e "Abaixo da meta". Mas as únicas janelas fechadas eram datas que partiram entre 29/11 e 02/12, medidas só 0 a 4 dias antes: compra de última hora, quando o preço sobe. Não diziam nada sobre o produto.
- **Agora:** a taxa é separada por antecedência (0–6, 7–20, 21–60 e 61+ dias entre começar a acompanhar e a partida). A régua, a frase, a tabela por rota e o selo contam **só 7 dias ou mais**, a faixa que o produto atende.
- **Selo** ("Acima/Abaixo da meta") só com **30 ativações fechadas nessa faixa**. Até lá: "Sem selo: amostra ainda pequena", com a contagem de hoje.
- **Parcial** (datas que ainda não partiram) aparece como **piso**: "pelo menos N de cada 100". As quedas já vistas não somem, então o número só pode subir até a partida.
- Nova tabela "Por antecedência" na Visão geral e na Fase 0. A linha 0–6 dias aparece apagada, marcada como "última hora: fora do produto".
- `metrics.ts` não tinha erro de conta: o problema era ler a amostra errada. A conta continua a mesma, agora repartida por faixa (`byLead`, `atende`).

**Verificação:** 150 testes (última hora não gera selo; queda na faixa certa; faixas somam o total); tela conferida no iPhone emulado com dados sintéticos, sem erros no console.

## Pedido 10, parte 2: pegar mais quedas — passo 1 no ar (03/12/2026)

- Com os dados reais: as quedas duram em mediana 6,1 h, e só 1 de 165 durou até 6 h. Essa é exatamente a distância entre as consultas da medição (6 h): as quedas curtas não eram vistas.
- A medição da Fase 0 passa a consultar **a cada 3 h** (576 consultas por dia; o limite da Travelpayouts é 600 por minuto). ADR 0016 traz os números de antes, os próximos passos (datas próximas a cada 1 h, SerpApi para confirmar o aviso, frescor) e a nova medição marcada para 17/12.

## Pedido 11 do CEO: o app atualiza sozinho — publicado (03/12/2026)

- Com "Suas viagens" aberta e visível, o app consulta as viagens a cada 45 s (leitura leve, a mesma da tela; não dispara consulta às fontes de preço). Com a aba escondida, não consulta.
- Atualiza na hora ao **voltar para a aba ou para o app instalado**, ao voltar do cache do navegador e quando a internet volta.
- **Push com a tela aberta:** o service worker avisa a tela, que atualiza na hora, sem esperar o toque na notificação. O toque numa notificação com a tela já aberta atualiza e rola até a viagem.
- Só redesenha se algo mudou, e não atropela quem está digitando um convite ou confirmando "apagar". A linha do tempo e o "convidar" abertos continuam abertos. Quando muda, mostra "Atualizado às hh:mm" (anunciado aos leitores de tela).
- Vale para o site e para o app instalado (mesma página, mesmo service worker).

**Verificação:** 150 testes. O e2e agora exige que o preço apareça **sem recarregar a página** e que a tela aberta receba o aviso do push.

## Pedido do CEO: link oficial de afiliado — publicado (03/12/2026)

- "Ver no site de compra" agora passa pelo **rastreador oficial da Travelpayouts** (`tp.media/r`, criado pela API de links com `trs` 608860, marker e `sub_id` da viagem). O rastreador registra o clique e leva ao mesmo bilhete na Aviasales, com o marker e o identificador do clique.
- Conferido com chamadas reais: o destino final mantém a rota, a data, os passageiros, o bilhete (`t=`), a moeda e o idioma (`currency=brl&locale=pt`).
- Reserva: se a API falhar ou demorar mais de 1,5 s, vale o link direto de antes. O e2e exige o link oficial; os testes de unidade cobrem a reserva. ADR 0017.

## Decisão do CEO: vendedores na ordem certa, fase 1 — publicada (03/12/2026)

- O CEO viu a Aviasales em inglês e em dólar. A aviasales.com só tem inglês e russo; o link pede `currency=brl` (o servidor dela reconhece), mas a preferência salva no navegador pode vencer.
- Voo da **GOL, Azul ou LATAM**: o botão principal agora é "Comprar no site da GOL". Nenhuma companhia documenta link com rota e data, então o site abre na página inicial e o cartão diz o que preencher (rota, só ida, data, grupo).
- O preço da Aviasales continua à mostra, no botão "Ver o preço de R$ X na Aviasales", com o aviso de inglês e dólar. Link da Awin pronto atrás de configuração.
- ADR 0018: fase 2 (SerpApi em reais para confirmar e provar o preço, os dois preços às claras, limite de 8% ou R$ 50 por pessoa para o mais barato ir para o destaque) e o custo, levado ao CEO em aprovações.

## Vendedores, correção da fase 1 (03/12/2026)

- O botão principal não abre mais a página inicial da companhia: sem busca preenchida conferida, o principal é o voo na Aviasales, e "Prefiro o site da GOL" fica como secundário, dizendo o que escolher lá.
- Os formatos de busca preenchida da Azul, GOL e LATAM foram testados num navegador real daqui: os três respondem 403 (bloqueio de robôs), e o CI teria o mesmo bloqueio. Ficam prontos atrás de `CIAS_VERIFICADAS`; a conferência num navegador de verdade está em pendências. O e2e falha se o botão principal não for o voo.

## Vendedores, fase 2: conferência e prova do preço — publicada (03/12/2026)

- Antes de cada aviso, uma busca no Google Flights em reais (SerpApi, 1 adulto). Fica dentro da cota grátis, com teto de 230 por mês somando o uso antigo.
- Cada aviso guarda a prova (migration 0014): fonte, valor, hora, link e o resultado da conferência. O aviso diz onde está o preço: "R$ 355 no site da GOL, em reais (conferido às 14:02)" ou "o mais barato está na Aviasales…". Sem cota, diz que não deu para conferir.
- O cartão mostra "✓ Conferido no Google Flights", os dois preços com a economia para o grupo e "Visto em … na fonte". O mais barato nunca some e vai para o destaque com economia de 8% ou R$ 50 por pessoa.

## Pedido 14: e-mails fora de Promoções — parte do código publicada (03/12/2026)

- E-mails sem nenhuma imagem (o nome "Raero" em texto), um só link clicável (o botão), endereço alternativo e rodapé em texto, Reply-To contato@ e "é só responder este e-mail".
- A Brevo não deixa desligar o rastreamento de abertura e de clique por mensagem (só pelo painel ou pelo suporte): ficou como pendência, com o texto pronto para o suporte. ADR 0009 atualizado.

## Pedido 12: notificações no computador — publicado (03/12/2026)

- O envio já seguia o padrão aceito por Chrome, Edge, Firefox e Safari do Mac (VAPID, aes128gcm, TTL e Urgency). O que faltava era a tela.
- "Avisos neste aparelho": o app reconhece computador ou celular e o navegador, e diz "Ativar avisos neste computador", avisando que o navegador vai perguntar e que é para escolher "Permitir".
- Bloqueado: passo a passo para liberar no Safari do Mac, no Firefox, ou no Chrome/Edge (ícone ao lado do endereço).
- "Enviar um teste" agora diz o que conferir se não chegar: no Mac, Ajustes do Sistema → Notificações → navegador e o modo Foco; no Windows, Configurações → Sistema → Notificações e o Não incomodar.
- No computador, o aviso só chega com o navegador aberto (pode estar minimizado); a tela diz isso.

## Pedido 13: aviso de preço por e-mail — pronto e DESLIGADO (03/12/2026)

- Muda a política de privacidade (uso novo do e-mail), então só liga com o sim do CEO: texto proposto em aprovações #3. Chave `AVISO_EMAIL` (desligada).
- Com a chave ligada: em "Sua conta", a opção "Receber também por e-mail os avisos de queda de preço". A escolha vira um consentimento (`aviso_email`, versão `aviso-email-v1`), com registro na auditoria.
- No máximo 1 e-mail por viagem a cada 12 horas (migration 0015, `trips.last_emailed_at`). O e-mail segue o modelo leve do ADR 0009 e leva `List-Unsubscribe` de um clique (RFC 8058).
- "Parar de receber" sem login: link assinado (HMAC). Ao abrir o link, a página só mostra o botão, para robôs que abrem links não desligarem nada; o clique no botão, ou o "um clique" do cliente de e-mail, desliga.
- **Para ligar:** o sim do CEO no pedido #3 → atualizar a política (data e texto) → avisar quem já tem conta → `"AVISO_EMAIL": "1"` em `wrangler.jsonc → vars`.

## Tema claro como padrão e "desde o aviso" (03/12/2026)

- **Tema claro em todas as telas** (site, app, admin, painel, política, acesso restrito), mesmo com o celular ou o computador no modo escuro. O escuro só entra se a pessoa escolher em "Sua conta → Aparência", guardado no aparelho (`public/tema.js` roda antes de pintar a tela, sem piscar). Logo clara e escura trocam junto. Essa parte do pedido de UX vale para qualquer das 3 direções.
- **Desde o aviso:** no cartão, "↓ R$ 13 mais barato do que no aviso de 03/12 às 14:02" ou "↑ Subiu…", comparando o preço da mesma data. Se a data sumiu da consulta, o cartão diz isso.

## Decisões do CEO na Sala (03/12/2026, 19h01–19h04 UTC) e processo novo

- Lidas pela API da Sala: #1 aprovado (SerpApi dentro da cota grátis, já no ar), **#3 aprovado** (política para o aviso por e-mail) e #2 "ajuste: direção b" (**Direção B, Bilhete da família**).
- **#3 executado:** política atualizada em 03/12/2026 com o texto aprovado; `AVISO_EMAIL` ligado em `wrangler.jsonc`; quem já tem conta recebe, uma única vez, o e-mail "Mudamos a política de privacidade do Raero" (tarefa única do agendador, marcada em `app_state` e registrada na auditoria).
- **Processo (falha corrigida):** ninguém lia as decisões dos pedidos feitos em nome de `engenheiro` e `designer-produto`. A partir de agora, a cada retomada ou fim de item, esta sessão consulta `GET /api/mesa/agente/aprovacoes` e `GET /api/mesa/agente/mensagens` para **engenheiro, designer-produto e head-produto**, e responde ou executa.

## Direção B (Bilhete da família) no app — publicada (03/12/2026)

- Escolha do CEO na Sala (#2, "direção b"). Cada viagem em "Suas viagens" é um bilhete:
  - em cima, **a cidade em destaque e o código como detalhe** ("Salvador", e embaixo "SSA · Luís Eduardo Magalhães"), seguindo "cidade, não código";
  - o mês ou os dias, "só ida", e quem vai ("2 adultos e 1 criança");
  - picote, e embaixo o preço por pessoa, o total do grupo e o carimbo. O carimbo diz "↓ X% desde o início" só quando caiu 5% ou mais de verdade; senão, "Vigiando" ou "Pausada";
  - abaixo do picote, tudo o que já existia: consulta, conferência, os dois preços, histórico, onde comprar, pausar e apagar, convidar.
- A tela inicial abre com a saudação e um resumo real ("O Raero está acompanhando 2 viagens para você. Uma caiu 5% ou mais…"), e traz "Por que acompanhar com o Raero" (procurando sozinho x com o Raero).
- A régua da direção C não entrou (não foi pedida pelo CEO).
- **Verificação:** 172 testes; e2e completo; axe-core sem violações no claro e no escuro (o e2e salva capturas com `E2E_FOTOS` e roda o axe com `E2E_AXE`).

## Criação de viagem em etapas (Direção B) — publicada (03/12/2026)

- "Acompanhar uma viagem" virou 4 etapas, uma por vez: **Para onde → Quando → Quem vai → Preferências**, com "Etapa N de 4" anunciado aos leitores de tela, Voltar e Continuar, e o foco no título de cada etapa.
- No topo, um **bilhete de prévia** se monta a cada escolha (cidade em destaque e código como detalhe, mês e grupo).
- "Continuar" confere só a etapa atual; Enter avança. No envio final, se houver erro numa etapa anterior, a tela volta para ela. A API e os campos não mudaram.
- **Verificação:** e2e percorre as 4 etapas e confere a prévia; axe-core sem violações no claro e no escuro.

## Testes manuais viram prompt do Claude in Chrome (03/12/2026)

- Regra do CEO: tudo o que só um navegador de verdade confere vira etapa em `docs/prompt-claude-chrome-testes.md`, com etapas numeradas, travas de segurança e relatório OK/FALHOU com prints. Acrescentadas as etapas 6 (aviso por e-mail), 7 (aparência clara/escura) e 8 (bilhete e criação em etapas); a etapa 3 agora espera e-mails sem imagem.
- Situação do plano: Alfa (etapas 1 a 5) entregue. Abertos e datados: medição da Fase 0 depois do ADR 0016 (10/12 e 17/12). Dependem do CEO ou do relatório do Chrome: links das companhias (`CIAS_VERIFICADAS`), rastreamento da Brevo e moeda na Aviasales.

## Conferência de 03/12, 23h UTC

- Sala: nenhum pedido pendente nem mensagem nova do CEO (engenheiro, designer-produto, head-produto). Sem relatório do Claude in Chrome. Nada aberto que dependa só do engenheiro: aguardando o CEO. Próxima conferência em 3 horas.

## Relatório do Claude in Chrome (03/12) virou ajustes — publicado (04/12/2026)

1. **GOL e LATAM** no botão principal (`CIAS_VERIFICADAS = "G3,LA"`), com a busca preenchida no site da companhia; Azul falhou e fica secundária. Só com aeroporto nas duas pontas (o que foi conferido); com código de cidade, continua a Aviasales.
2. **Aviasales:** o botão agora diz "Ver os voos de <data> na Aviasales" (abre a busca da data, não um voo específico); o aviso diz que o site mostra em dólar (não há real na lista de moedas). Data do link conferida: sem erro de fuso.
3. **E-mails em Promoções:** "Sua vaga no Raero abriu" virou **"Seu acesso ao Raero está pronto"**, e o convite para acompanhar junto ganhou tom de mensagem pessoal ("<pessoa> quer acompanhar esta viagem com você"), sem "grátis", "oportunidade" ou "convite" no assunto. Brevo: chamado #5712007 em pendências.
4. **Notificações:** o botão não fica mais preso em "Ativando…": 25 s de prazo para a resposta do navegador, explicação e "Tentar de novo"; a tela se atualiza sozinha quando a permissão muda.
5. **Etapas:** os botões ficam no fluxo, logo abaixo da etapa, sem cobrir nada; o bilhete guarda o mês ao voltar para a etapa 1; depois de criar, só pede para ligar avisos se o aparelho ainda não estiver inscrito.
6. Prompt do Claude in Chrome: nomes atualizados ("+ Acompanhar uma viagem") e a **etapa 9** para conferir estas correções.

## Sala de Gestão: Marketing e Operações ativos; visão geral do Chefe de Gabinete (04/12/2026)

- Migration 0016: `head-marketing` e `head-operacoes` ativos no organograma, com registro na auditoria (`mesa.cargo_ativado`), por pedido do CEO.
- `GET /api/mesa/agente/visao-geral?cargo=chefe-gabinete`: aprovações (pendentes e decididas nos últimos 7 dias) e mensagens do CEO não lidas de **todos** os cargos, só leitura. Não marca nada como lido nem muda o "visto por último" de ninguém. Outros cargos recebem 403.

## Conferência de 04/12, 02h UTC

- Sala sem pedidos nem mensagens novas (engenheiro, designer-produto, head-produto). O relatório do Chrome de 03/12 já foi tratado (etapa 9 do prompt aguarda nova rodada). Aguardando o CEO; próxima conferência em 3 horas.

## Conferência de 04/12, 05h UTC

- Sala sem pedidos nem mensagens novas; sem relatório novo do Chrome. Aguardando o CEO; próxima conferência em 3 horas.

## Conferência de 04/12, 08h UTC

- Sala sem pedidos nem mensagens novas; sem relatório novo do Chrome. Aguardando o CEO; próxima conferência em 3 horas.

## Cliques: por qual caminho saíram (04/12/2026)

- Pergunta do Chefe de Gabinete: os 4 cliques "alvos" têm `sub_id` (`t1`), todos da viagem 1 e todos testes do CEO; 2 antes do rastreador oficial entrar no ar (03/12 12h42 UTC) e 2 depois. Receita zero é o esperado: comissão só vem de compra, e não houve compra.
- O banco não guardava o caminho; agora guarda (migration 0017, `offer_clicks.via`: oficial, direto, awin ou cia). A atribuição na Travelpayouts aparece no painel deles por `sub_id`, no dia seguinte.

## Sala: retirar o próprio pedido de aprovação (04/12/2026)

- Sugestão do Chefe de Gabinete. `POST /api/mesa/agente/aprovacoes/:id/retirar` (`cargo`, `motivo`): só o cargo que pediu, só enquanto estiver pendente, com motivo obrigatório e registro na auditoria (`mesa.aprovacao_retirada`).
- O pedido some da fila "Precisa do seu sim" e não pode mais ser decidido. Para os agentes, aparece como "retirado"; no histórico do admin, "Retirado por quem pediu", com o motivo. A tarefa ligada volta para "a fazer".
- Migration 0018 (aditiva): `approvals.retirado_em` e `retirado_motivo`. O status não ganhou um valor novo porque a restrição da coluna só muda recriando a tabela.

## Conferência de 04/12, 11h UTC

- Sala sem pedidos nem mensagens novas do CEO; sem relatório novo do Chrome. Entre as conferências: resposta ao Chefe de Gabinete sobre os cliques (migration 0017) e retirada de pedidos (0018). Aguardando o CEO; próxima conferência em 3 horas.

## Datas próximas de hora em hora (04/12/2026)

- Pedido #9 aprovado pelo CEO pelo botão (ADR 0016, passo 2). Fonte nova `pesquisa-perto`: mês atual e o seguinte a cada 1 h; a medição de 3 h fica com os meses seguintes. Não custa dinheiro (Data API da Travelpayouts, dentro do limite).
- Migration 0019: "Consultas por execução" 3 → 6 na configuração ativa, com linha na auditoria (`config.consultas_por_execucao`).
- Como conferir: no admin, Fontes mostra "Medição das datas próximas (Fase 0)" com consultas na última hora; a medição de 17/12 compara quedas vistas por dia.

## Três medidas da Fase 0 no admin (04/12/2026)

- ADR 0019, validado pelo Head de Receita depois da correção do viés de cobertura. O admin mostra, por antecedência, a data fixa e a taxa com flexibilidade (±3 dias, ≥5% e ≥R$ 50, conjunto de datas fixo no início), com janelas distintas e economia mediana por janela. A "hora boa" só aparece com 30 janelas fechadas, ao lado da linha de base sem sinal.
- Resultado honesto com 4 dias: flexibilidade 5,2% contra 7,0% da data fixa; não melhora a taxa. Nova medição em 10/12 e 17/12.

## Conferência de 04/12, 18h UTC

- Deploys de c387517 (#9), 93f250a (texto de aceite) e 01cb37c (ADR 0019) verdes. `pesquisa-perto` rodando de hora em hora desde 13h: 42 a 48 consultas por hora (limite 50), sem falha; a de 3 h segue nos meses seguintes.
- Sala sem pedidos nem mensagens novas para engenheiro, designer de produto e head de produto; sem relatório novo do Chrome (etapa 9). Próxima conferência em 3 horas.

## Evolução dia a dia das taxas da Fase 0 (04/12/2026)

- Pedido do CEO. O admin (Fase 0) ganha a tabela "Evolução dia a dia": data fixa e com flexibilidade, quedas de 5% e de 10%, 7+ dias. Cada linha é o que a medição sabia até o fim daquele dia.
- Migration 0020 (aditiva): `fase0_evolucao`. O cron grava o dia corrente no máximo uma vez por hora e um dia passado por rodada (o que falta, o que parou antes da meia-noite ou o de versão antiga da conta); o admin só lê. Os dias desde 29/11 se preenchem sozinhos nas primeiras rodadas.
- `loadSeries`: limite de 50 mil para 120 mil linhas; ao passar do teto, a série cortada sai inteira e o admin avisa ("Contas com corte de dados", na visão geral e na evolução). Próximo passo da revisão ampla: agregar em vez de carregar tudo.
- Ajustes da revisão de código: um retrato por rodada do cron; só os últimos 30 dias; dia passado só fica final 15 min depois da meia-noite; linhas de outra versão da conta ficam fora até serem refeitas; migration 0021 (índice por hora da observação); o admin carrega as séries uma vez só.

## Revisão ampla e UX (04/12/2026, 18h–23h UTC)

- Segurança (todas com teste que falha sem a correção): API do admin pelo /viagens/api do app (fd571cf); convites aceitos uma vez só e no convite certo, excluir conta apaga cadastro pendente (679a0c6); código de 6 dígitos com no máximo 5 tentativas mesmo em paralelo (ea89430); Sala: agente não muda tarefa que espera o CEO, decisão atômica (32accc2); pedir login no mesmo tempo com ou sem conta (6a91b0e). Head de Operações conferiu exposição: nenhuma (contas só do dono, 0 exclusões, 0 rajadas).
- Preço e link (caminho crítico): "confirmado" só para o preço conferido; bebê com assento no link; escala não informada não vira "direto" (7a0e386).
- Confiabilidade: aviso de uma viagem não derruba os outros; cota somada da SerpApi; datas próximas cobertas se a fonte de hora em hora parar (ff5e5db). LGPD: expurgos no cron (e589e72).
- Taxa de resultado: evolução dia a dia no admin (46c336c, ec56026); ADR 0020 com as alavancas, aguardando a Receita.
- UX: axe (WCAG 2.2 AA) em site, convite, nova viagem e conta, nos dois temas: sem violações (5224d5e). Conta: próxima consulta "em 1 h 2 min" e cartão dos avisos logo abaixo do "Pronto" (bbafed3).
- Ficaram para depois (sem ação do CEO): lista em pendencias-guilherme.md, seção "Revisão ampla de 04/12/2026".

## 05/12/2026: alavanca B, revisão do frontend e protótipo

- ADR 0020: correções da Receita e decisão registrada antes de coletar (571188e). Alavanca B no ar desde a grade das 00h UTC (7e0c692, 70f77f5): foto por horário (cidade e cada aeroporto) em `research_airport_slots`, cota própria `pesquisa-aeroportos`; primeira conferência: 7 fotos, 20 respostas, 1 sem resposta, nada da régua bloqueado. Leitura para a Receita em 19/12.
- Revisão do frontend (313d2e7): link de entrada que falha não prende a tela; "Confirmar: apagar" volta em 8 s (antes travava a atualização); horas todas em Brasília; avisos sem service worker em português; aviso sem endereço abre a conta; leitor de tela com "para" e nome da viagem nos botões; admin mostra as cotas da conferência e da medição por aeroporto. Axe sem violações nas 4 telas e 2 temas.
- Protótipo das telas do público (detalhe da viagem, entrar, página pública) no Claude Design, mandado ao CEO pela Sala (mensagem 18). Implementar só depois da resposta.

## 06/12/2026: promoção fora da janela pronta e desligada

- ADR 0021: gatilho e números validados pela Receita; implementado e publicado desligado (2be96e3, a9ab7ad); migration 0023 aplicada em produção. Liga com `PROMO_FORA_JANELA="1"` e `PROMO_PADRAO` quando o CEO responder A/B/C (Sala, mensagem 19).
- Conferência 14h43 UTC: sem resposta do CEO às mensagens 18, 19 e 20; deploys verdes; pico por hora: pesquisa-perto 48, pesquisa-aeroportos 74.
