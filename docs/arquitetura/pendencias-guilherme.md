# Pendências do Guilherme

O que só o dono pode fazer (o token desta sessão não tem DNS, Zero Trust, contas nem deploy). Marque com [x] quando fizer.

## Para a etapa 1
- [ ] **Confirmar, diretamente na sessão de arquitetura**, que o agente pode levar etapas prontas para a main (o que publica em produção pelo `deploy.yml`). Até lá, o código fica na branch `alfa-1`.
- [ ] **AUD do admin:** Zero Trust → Access → Applications → aplicação do admin.raero.com.br → copiar o "Application Audience (AUD) Tag". Também o domínio da equipe (algo como `NOME.cloudflareaccess.com`, em Settings → Custom pages ou na própria URL do login). Esses valores não são segredo: podem ir no `wrangler.jsonc` (`vars`) ou por `npx wrangler secret put ACCESS_TEAM_DOMAIN` e `npx wrangler secret put ACCESS_AUD_ADMIN`.
- [ ] **Aplicação do Access para app.raero.com.br**, com política "só o meu e-mail". Depois, o AUD dela em `ACCESS_AUD_APP`. Sem isso, app.raero.com.br responde "acesso restrito" (fica fechado de propósito).
- [ ] **Rota app.raero.com.br:** já está no `wrangler.jsonc`. Se o deploy pelo GitHub falhar por permissão de domínio, dar ao token do GitHub a permissão de "Workers Routes/Custom Domains" (e DNS da zona) ou fazer este deploy uma vez pelo Mac.

## Para a etapa 2
- [ ] Personalizar a tela de login do Access: Zero Trust → Reusable components → Custom pages → Access login page → logo (`https://raero.com.br/brand/raero-logo.svg`), fundo `#F7F8F6`, nome "Raero". Conferir o que o plano grátis permite.

## Para a etapa 3
- [ ] Decidir sobre o Workers Paid (ADR 0008).
- [ ] Brevo: importar os registros de `docs/dns/raero-brevo-registros.txt` (se ainda não fez), conferir a aprovação da conta para envio e cadastrar `npx wrangler secret put BREVO_API_KEY`.
- [ ] Testar a entrega de um e-mail para Gmail e Outlook (o DMARC já está em `p=quarantine`).
- [ ] Rever a política de privacidade (processadores no exterior, canal do titular) e, se quiser, a Resolução CD/ANPD nº 2/2022 com um advogado.

## Rotina
- [ ] Uma vez por mês, até o backup automático existir: `npx wrangler d1 export radar-aereo --remote --output=backup-AAAA-MM.sql` (guardar fora do repositório: o arquivo tem e-mails da lista de espera).
