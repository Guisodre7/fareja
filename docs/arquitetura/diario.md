# Diário da Alfa

Uma entrada por etapa publicada: o que entrou no ar, como testar, o que vem depois.

## Etapa 1 — pronta na branch `alfa-1`, ainda NÃO publicada (30/11/2026)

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
