# 0002 — Login do admin: Cloudflare Access, com o token conferido no Worker

**Situação:** aceita. Etapa 1 implementa a conferência do token; a etapa 2 tira a senha do admin.

**Contexto.** admin.raero.com.br já tem o Cloudflare Access com código por e-mail (One-time PIN). Mesmo assim o painel pede uma segunda senha, que é uma só para tudo e não identifica quem fez o quê.

**Decisão.**
- O Access é o login do admin. O Worker confere o token `Cf-Access-Jwt-Assertion` em todo pedido: algoritmo RS256, assinatura pelas chaves da equipe, emissor e público (AUD) da aplicação, validade. Assinatura sozinha não basta: o AUD garante que o token é desta aplicação ([Cloudflare: Validate JWTs](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/)).
- Implementação própria com WebCrypto (`src/access.ts`), sem biblioteca nova. Chaves guardadas em memória por 1 hora; busca de novo se aparecer uma chave desconhecida.
- Compatível: sem `ACCESS_TEAM_DOMAIN` e `ACCESS_AUD_ADMIN` o admin segue como hoje (senha) e o log avisa. Para o app.raero.com.br (endereço novo) é o contrário: sem a configuração ele fica fechado.
- Papéis (etapa 2): tabela `admin_users` com o e-mail confirmado pelo Access e o papel `dono` ou `leitura`. Toda alteração vai para o `audit_log` com o e-mail como autor.
- A tela de login é a do Access. O dono personaliza logo, cores e textos em Zero Trust → Reusable components → Custom pages ([docs](https://developers.cloudflare.com/cloudflare-one/reusable-components/custom-pages/access-login-page/)). Modelos HTML completos só existem nos planos pagos do Zero Trust ([changelog](https://developers.cloudflare.com/changelog/post/2026-10-27-access-custom-pages/)). Não foi confirmado se o plano grátis permite logo e cor. As telas que são nossas (acesso restrito, sem permissão, você saiu) seguem o DESIGN.md.

**Alternativas.** Manter a senha única (sem identidade, sem revogação); login próprio para o admin (reinventa o que o Access já faz, grátis até 50 pessoas: [preços](https://www.cloudflare.com/plans/sase-zero-trust.md)).

**Consequências.** Se o Access for mal configurado, o admin fica inacessível até o dono corrigir no painel da Cloudflare. Isso é preferível a ficar aberto.
