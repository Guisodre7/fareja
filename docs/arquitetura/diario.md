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

## Etapa 3 — contas no app (30/11/2026)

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
