# Prompt para o Claude in Chrome — pendências da Cloudflare (sem segredos)

Cole o bloco abaixo no Claude in Chrome. Antes, deixe aberta e logada a aba da Cloudflare (dash.cloudflare.com).
**Nada aqui envolve chave secreta.** O token dos agentes (AGENT_API_TOKEN) você faz sozinho, em 1 minuto, pelo terminal (ver `docs/arquitetura/pendencias-guilherme.md`): o Chrome não deve ver nem digitar segredos.

```
Você vai configurar a Cloudflare do meu site raero.com.br. Eu sou o dono da conta e autorizo estas ações, só estas. Trabalhe em abas novas, uma etapa por vez, e no fim me mostre o resumo pedido na ETAPA 5.

REGRAS
- Não apague nada. Não mexa em DNS, Workers, pagamentos, nem em nada fora deste roteiro.
- Se aparecer pedido de pagamento, cartão, verificação por telefone ou algo fora do roteiro, PARE e me pergunte.
- Não copie, não mostre e não cole nenhum token ou chave secreta. Os valores "AUD" e o "team domain" NÃO são segredos e podem aparecer no resumo.

ETAPA 1 — R2 (armazenamento para backup)
1. No menu da conta, abra R2 Object Storage. Se pedir para habilitar o plano grátis (R2 Free, 10 GB) SEM cobrança, habilite. Se pedir cartão ou mostrar cobrança, PARE e me pergunte.
2. Create bucket → nome: raero-backups → localização automática → Create. Deixe o bucket PRIVADO (não ative acesso público nem domínio público).
3. No bucket raero-backups → Settings → Object lifecycle rules → Add rule: apagar objetos com mais de 90 dias, para todo o bucket. Salve.

ETAPA 2 — Permissões do token usado pelo GitHub
1. Abra My Profile → API Tokens. Encontre o token usado pelo GitHub para publicar o Raero (o nome deve lembrar GitHub, Raero ou publicar). Se houver dúvida sobre qual é, PARE e me mostre a lista de nomes.
2. Edit (editar o token existente; NÃO use "Roll" nem crie outro). Acrescente as permissões, na conta do Raero: "Account → Workers R2 Storage → Edit" e "Account → D1 → Edit" (se já tiver, mantenha). Salve. O valor do token não muda.

ETAPA 3 — Cloudflare Access: dados do admin
1. Abra Zero Trust (one.dash.cloudflare.com) → Access → Applications.
2. Abra a aplicação de admin.raero.com.br → aba Overview/Basic information. Anote o "Application Audience (AUD) Tag".
3. Em Settings → Custom Pages (ou Reusable components → Custom pages) anote o "Team domain" (algo como NOME.cloudflareaccess.com).
4. Confira a lista de aplicações: se existir alguma aplicação para "*.raero.com.br" (todos os subdomínios), me avise no resumo.

ETAPA 4 — Cloudflare Access: aplicação só para o painel de viagens
1. Access → Applications → Add an application → Self-hosted.
2. Nome: Raero viagens. Domínio: app.raero.com.br  e, no campo de caminho (Path), escreva: viagens
   ATENÇÃO: o caminho é obrigatório. Não proteja o app.raero.com.br inteiro.
3. Política: nome "Só o dono", ação Allow, regra Emails = o meu e-mail (o mesmo da política do admin). Login por One-time PIN, como no admin.
4. Salve e anote o "Application Audience (AUD) Tag" desta aplicação.
5. (Opcional) Custom Pages → Access login page: nome "Raero", cor de fundo #F7F8F6, logo https://raero.com.br/brand/raero-logo.svg — só se o plano grátis permitir sem cobrança.

ETAPA 5 — Resumo
Me mostre, em texto:
- R2: habilitado? bucket raero-backups criado e privado? regra de 90 dias criada?
- Token do GitHub: nome do token editado e permissões acrescentadas.
- Team domain: ...
- AUD do admin: ...
- AUD do app/viagens: ...
- Existe aplicação para *.raero.com.br? sim/não
```

Depois, cole o resumo da ETAPA 5 na sessão de arquitetura. Com o team domain e os dois AUD, eu ligo a conferência do Access no Worker (eles não são segredos e vão no `wrangler.jsonc`).
