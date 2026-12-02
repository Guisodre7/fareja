# Prompt para o Claude in Chrome — pendências da Cloudflare e do GitHub

Cole o bloco abaixo no Claude in Chrome, com a Cloudflare (dash.cloudflare.com) e o GitHub logados.

```
Você vai concluir configurações do meu site raero.com.br na Cloudflare e no GitHub. Sou o dono das contas e autorizo só estas ações. Trabalhe em abas novas, uma etapa por vez, e no fim me mostre um resumo com os valores pedidos.

REGRAS
- Não apague nada. Não mexa em DNS, em Workers, em segredos nem em outras aplicações do Access além das descritas.
- Se aparecer pedido de pagamento, cartão, troca de plano ou qualquer coisa fora do roteiro, PARE e me pergunte.
- Os valores "AUD" e o domínio da equipe NÃO são segredo: pode mostrá-los no resumo.

ETAPA 1 — Zero Trust: dados da aplicação do admin
1. dash.cloudflare.com → Zero Trust → Access (Access controls) → Applications.
2. Abra a aplicação de admin.raero.com.br. Copie o "Application Audience (AUD) Tag".
3. Descubra o domínio da equipe (team domain), algo como NOME.cloudflareaccess.com: fica em Zero Trust → Settings (Custom pages ou General), ou aparece na URL da tela de login do Access.

ETAPA 2 — Zero Trust: nova aplicação para as viagens do dono
1. Applications → Add an application → Self-hosted.
2. Nome: "Raero — minhas viagens". Public hostname: subdomínio "app", domínio "raero.com.br", caminho (path) "viagens". Atenção: o caminho é obrigatório; NÃO proteja o app.raero.com.br inteiro.
3. Política: nome "Dono", ação Allow, Include → Emails → o meu e-mail (o mesmo da política "Dono" da aplicação do admin). Duração da sessão: 1 mês. Não ligue a opção de MFA.
4. Autenticação: deixe "Accept all available identity providers" (One-time PIN). Salve.
5. Copie o "Application Audience (AUD) Tag" desta aplicação nova.

ETAPA 3 (opcional) — Tela de login do Access com a marca
Zero Trust → Reusable components (ou Settings) → Custom pages → Access login page: nome "Raero", logo https://raero.com.br/brand/raero-logo.svg, cor de fundo #F7F8F6. Se o plano grátis não permitir, pule e me avise.

ETAPA 4 — R2 para o backup do banco
1. dash.cloudflare.com → R2 Object Storage. Se pedir para habilitar o R2 e isso exigir cartão ou pagamento, PARE e me pergunte.
2. Create bucket: nome "raero-backups", localização automática, acesso privado (não ligue acesso público nem domínio).
3. (Opcional) No bucket → Settings → Object lifecycle rules: apagar objetos com mais de 90 dias.
4. Perfil → API Tokens: encontre o token que eu criei para o GitHub (feito com o modelo "Edit Cloudflare Workers"; o nome pode ser esse). Edite e adicione a permissão de conta "Workers R2 Storage: Edit" (ou "R2 Storage: Edit"), mantendo as que já existem. Salve sem gerar um token novo; se a tela exigir gerar outro valor, PARE e me pergunte.
5. github.com/Guisodre7/fareja → Actions → workflow "Backup do banco" → Run workflow. Espere terminar e me diga se ficou verde.

FIM
Me mostre: (a) o domínio da equipe, (b) o AUD do admin, (c) o AUD da aplicação "Raero — minhas viagens", (d) se a página de login foi personalizada, (e) se o bucket raero-backups existe e o backup rodou verde. Diga qualquer etapa que não deu certo e por quê.
```
