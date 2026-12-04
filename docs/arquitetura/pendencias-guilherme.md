# Pendências do Guilherme

O que só o dono pode fazer (o token desta sessão não tem DNS, Zero Trust, contas nem deploy). Marque com [x] quando fizer.

## Urgente (bloqueia toda publicação)
- [x] **Cadastrar o secret `CLOUDFLARE_API_TOKEN` no GitHub** (feito em 30/11/2026) (repositório → Settings → Secrets and variables → Actions → New repository secret). Sem ele o workflow "Publicar" para no passo das migrations e nada vai para o ar. O token precisa de: Workers Scripts (editar), D1 (editar), Workers Routes/Custom Domains (editar) e Account Settings (ler). Depois, em Actions → Publicar → "Run workflow" (ou o próximo push na main) publica.

## Para a etapa 1
- [x] Autorizar o agente a publicar as etapas sozinho (30/11/2026).
- [x] **AUD do admin:** (feito em 02/12/2026: valores em wrangler.jsonc → vars) Zero Trust → Access → Applications → aplicação do admin.raero.com.br → copiar o "Application Audience (AUD) Tag". Também o domínio da equipe (algo como `NOME.cloudflareaccess.com`, em Settings → Custom pages ou na própria URL do login). Esses valores não são segredo: podem ir no `wrangler.jsonc` (`vars`) ou por `npx wrangler secret put ACCESS_TEAM_DOMAIN` e `npx wrangler secret put ACCESS_AUD_ADMIN`.
- [x] **Aplicação do Access só para `app.raero.com.br/viagens`** (feito em 02/12/2026) (no campo de caminho da aplicação, coloque `viagens`), com política "só o meu e-mail". **Não proteja o app.raero.com.br inteiro:** desde a etapa 3, entrar, convite e conta são públicos e têm login próprio. Depois, o AUD dela em `ACCESS_AUD_APP`. Sem isso, /viagens responde "acesso restrito" (fechado de propósito) e as suas viagens continuam em admin.raero.com.br/painel/.
- [x] **Rota app.raero.com.br** (no ar desde 30/11/2026): já está no `wrangler.jsonc`. Se o deploy pelo GitHub falhar por permissão de domínio, dar ao token do GitHub a permissão de "Workers Routes/Custom Domains" (e DNS da zona) ou fazer este deploy uma vez pelo Mac.

## Para a etapa 2
- [x] **Seu e-mail de dono no admin** (cadastrado em 30/11/2026): `npx wrangler secret put ADMIN_OWNER_EMAIL` (o mesmo e-mail com que você entra no Access). Na primeira entrada ele vira o papel "dono". Sem isso, com o Access ligado no Worker, o admin responde "este e-mail não tem acesso".
- [x] Personalizar a tela de login do Access (feito em 02/12/2026): Zero Trust → Reusable components → Custom pages → Access login page → logo (`https://raero.com.br/brand/raero-logo.svg`), fundo `#F7F8F6`, nome "Raero". Conferir o que o plano grátis permite.

## Para a etapa 3 (contas)
- [x] **Remetente na Brevo:** (feito: avisos@raero.com.br verificado) cadastrar e verificar `avisos@raero.com.br` como remetente (Brevo → Senders). Para a Brevo mandar o e-mail de verificação, crie no Email Routing uma regra para `avisos@` (hoje só existe a de `contato@`). Se preferir usar `contato@raero.com.br` como remetente, me avise: muda a variável `EMAIL_FROM`.
- [x] **Caixa contato@raero.com.br:** já encaminhada pelo Email Routing.
- [ ] Decidir sobre o Workers Paid (ADR 0008).
- [x] **Chave da Brevo** (cadastrada; convite chegou de avisos@ em 02/12): importar os registros de `docs/dns/raero-brevo-registros.txt` (se ainda não fez), conferir a aprovação da conta para envio e cadastrar `npx wrangler secret put BREVO_API_KEY`. Sem ela, os convites ficam registrados como "e-mail não enviado" e a tela de entrar avisa que o e-mail está sendo ligado.
- [ ] Testar a entrega de um e-mail para Gmail e Outlook (o DMARC já está em `p=quarantine`).
- [ ] Rever a política de privacidade atualizada em 30/11 (contas, Cloudflare e Brevo, prazos) e, se quiser, a Resolução CD/ANPD nº 2/2022 com um advogado.

## Para a etapa 5 (operação)
- [x] **Backup no R2:** (R2 ativo e bucket raero-backups privado com regra de 90 dias em 02/12/2026; token do GitHub já tem R2 Storage: Edit) Cloudflare → R2 → habilitar (o plano grátis tem 10 GB) → criar o bucket privado `raero-backups` → (opcional) regra de ciclo de vida apagando arquivos com mais de 90 dias. Dar ao token do GitHub a permissão "R2 Storage: editar" e "D1: editar" (para exportar). Depois, GitHub → Actions → "Backup do banco" → Run workflow para testar.
- [ ] **Staging (opcional):** cadastrar os secrets do staging, diferentes dos de produção: `npx wrangler secret put ADMIN_PASSWORD --env staging` e `npx wrangler secret put SESSION_SECRET --env staging`. Publicar pelo GitHub → Actions → "Publicar staging". O endereço fica em `radar-aereo-staging.<subdomínio>.workers.dev`. Não cadastre lá os tokens das fontes nem a chave da Brevo, a não ser para testar algo específico.

## Para a Sala de Gestão (API dos agentes)
- [x] (feito em 02/12/2026) **Token dos agentes (1 minuto, você mesmo; não use o Chrome para isto).** Não fica em pasta nem em arquivo: vai direto para a Cloudflare e para o formulário seguro do Claude.
  1. No Terminal do Mac, entre na pasta do projeto Raero (a mesma de onde você já rodou `npx wrangler deploy`) e rode:
     `openssl rand -base64 48 | tr -d '\n' | pbcopy`
     Isso gera uma senha longa e copia para a área de transferência, sem mostrar na tela.
  2. Na mesma pasta: `npx wrangler secret put AGENT_API_TOKEN` → quando pedir o valor, Cmd+V → Enter.
  3. Quando aparecer o formulário seguro do Claude pedindo a credencial de `agentes.raero.com.br` (tipo Bearer), Cmd+V de novo → Salvar.
  4. Copie qualquer outra coisa para limpar a área de transferência.
- [x] (feito em 02/12/2026) **O resto das pendências da Cloudflare pelo Claude in Chrome:** roteiro pronto em `docs/prompt-claude-chrome-pendencias.md` (R2 e backup, permissões do token do GitHub, Access do admin e do /viagens). Cole o resumo final na sessão de arquitetura.
- [x] **Zero Trust:** nada a fazer (conferido: só admin e app/viagens têm Access), **desde que** não exista aplicação do Access cobrindo `*.raero.com.br` inteiro. Se existir, crie uma aplicação para `agentes.raero.com.br` com política **Bypass** (o próprio Worker confere o token).

## Decisões que são suas
- [ ] **Foto de perfil (item 5):** o avatar com as iniciais já está no app. Enviar foto exige guardar imagens (R2, já ativo para backups, mas num bucket separado) **e mudar a política de privacidade** (foto é dado pessoal). Me diga "pode fazer a foto" se quiser; até lá, ficam as iniciais.
- [ ] **Abrir o cadastro ao público** (item 4 pronto e desligado): exige revisar a política de privacidade e ligar `CADASTRO_ABERTO`. Me diga "pode abrir" quando quiser.

- [x] **Aviso de preço por e-mail (pedido 13):** aprovado em 03/12 (#3) e ligado. Muda a política de privacidade; o texto proposto está em "Precisa do seu sim" (#3). Com o seu sim, eu atualizo a política, aviso quem já tem conta e ligo.

## Testes manuais (só um aparelho de verdade faz)
**Regra desde 03/12/2026:** o que só um navegador de verdade confere vai como etapa do prompt para o **Claude in Chrome**, em `docs/prompt-claude-chrome-testes.md` (hoje, 8 etapas: companhias, link de compra em R$, e-mails/Promoções, notificação no computador, viagem internacional, aviso por e-mail, aparência, bilhete e criação em etapas). Basta colar o prompt no Claude in Chrome e mandar o relatório para a sessão principal. Os itens abaixo ficam como referência.
- [ ] **Busca preenchida nas companhias (3 min, você ou o Claude in Chrome):** abra os 3 links abaixo no navegador de sempre e diga, para cada um, se caiu **na lista de voos de Salvador → São Paulo (Congonhas) em 20/12, 1 adulto** (e não na página inicial ou num erro). Os sites bloqueiam robôs, por isso só um navegador de verdade confere. A companhia que funcionar vira o botão principal ("Comprar no site da GOL").
  - Azul: https://www.voeazul.com.br/br/pt/home/selecao-voo?c[0].ds=SSA&c[0].std=12/20/2026&c[0].as=CGH&p[0].t=ADT&p[0].c=1&p[0].cp=false&f.dl=3&f.dr=3&cc=BRL
  - GOL: https://b2c.voegol.com.br/compra/busca-parceiros?pv=br&tipo=DF&de=SSA&para=CGH&ida=20-12-2026&ADT=1&CHD=0&INF=0
  - LATAM: https://www.latamairlines.com/br/pt/oferta-voos?origin=SSA&outbound=2026-12-20T12:00:00.000Z&destination=CGH&inbound=null&adt=1&chd=0&inf=0&trip=OW&cabin=Economy&redemption=false&sort=RECOMMENDED
- [ ] **Link oficial em reais (1 min):** a Aviasales **não tem português** (só inglês e russo). Para a moeda: toque de novo em "Ver no site de compra" (clique novo, depois de 03/12 09h42) e veja se os preços vêm em R$. Se vierem em dólar, troque uma vez a moeda no próprio site (canto superior, Currency → BRL) e me diga se resolveu. No dia seguinte, veja no painel da Travelpayouts se o clique aparece com o sub_id (ex.: t12).
- [ ] **Link de compra (1 min):** no celular, app.raero.com.br → numa viagem com preço → "Ver no site de compra" → deve abrir a Aviasales na rota e na data da viagem, com o voo daquele preço e o botão de compra (não a página inicial).

- [ ] **E-mails (2 min):** Admin → Convites → "Enviar e-mails de teste para mim". Confira os 5 no Gmail do celular, no modo claro e no escuro (e no Outlook, se tiver): logo, botão, código e rodapé.

- [ ] **Viagem internacional (1 min + 1 hora):** crie uma viagem São Paulo → Lisboa e veja, em até 1 hora, o menor preço ou "ainda sem preço". Se rotas de fora ficarem sempre sem preço, me avise.

- [ ] **Notificação real (2 min):** no iPhone com o app instalado na tela de início e num Android, ligue os avisos em "Sua conta" e toque em "Enviar um teste" (se não aparecer, me avise). O teste automático cobre o service worker, não o aparelho.

- [ ] **E-mails em Promoções (5 min, você ou o Claude in Chrome, sem segredos):** no painel da Brevo, procure em Transacional → Configurações (ou Settings → Tracking) se dá para **desligar o rastreamento de abertura e de clique** dos e-mails transacionais e desligue. Se não houver a opção, mande ao suporte da Brevo: "Please disable open and click tracking for transactional emails sent from avisos@raero.com.br". Depois, Admin → Convites → "Enviar e-mails de teste para mim" e veja se chegam em **Principal** no Gmail.

- [ ] **Notificação no computador (5 min):** em app.raero.com.br/conta, no Chrome do Mac (e, se tiver, no Edge/Chrome do Windows e no Safari do Mac): "Ativar avisos neste computador" → Permitir → "Enviar um teste". Se não aparecer, siga o passo que a própria tela mostra e me diga o que aconteceu.

- [ ] **Brevo, rastreamento:** não há opção no painel; chamado **#5712007** aberto pelo CEO em 03/12. Acompanhar a resposta.
- [ ] **Travelpayouts (suporte):** junto com a pergunta da LATAM, perguntar se existe versão da Aviasales em **português e em reais** para o Brasil e se o programa permite usá-la.

## Rotina
- [ ] Uma vez por mês, até o backup automático existir: `npx wrangler d1 export radar-aereo --remote --output=backup-AAAA-MM.sql` (guardar fora do repositório: o arquivo tem e-mails da lista de espera).

## Revisão ampla de 04/12/2026 — itens conhecidos que ficaram para depois (sem ação do CEO)

- Viagem que falha depois de guardar a prova do preço tenta de novo na hora seguinte e gasta outra conferência da SerpApi. É raro e aparece no log (`aviso_viagem_erro`). Corrigir com um intervalo de espera por viagem.
- Trava da rodada (4 min) pode vencer numa rodada muito lenta; reserva de cota não é atômica. Renovar a trava entre consultas.
- Gráfico da viagem: o limite de 5000 pontos é para todas as viagens da pessoa juntas; limitar por rota.
- Sessão do painel antigo (senha) não é revogável no servidor; o admin novo usa o Access.
- Expurgos da LGPD (convite não aceito em 30 dias, gclid/fbclid em 90 dias) rodam só quando alguém novo entra; mover para o cron.
- Aviso de política por e-mail: marcar só depois do envio e respeitar o limite diário da Brevo (vale para a próxima mudança de política).
