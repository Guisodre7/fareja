# 0004 — Contas do público: link mágico + código, sessão no D1

**Situação:** aceita (etapa 3).

**Comparação.**

| Opção | Prós | Contras |
|---|---|---|
| **Próprio: link + código de 6 dígitos por e-mail, sessão no D1** (escolhida) | Dados ficam com o Raero; sem fornecedor novo | O código é nosso; seguir as regras abaixo |
| Cloudflare Access para o público | Pronto | Grátis só até 50; depois US$ 7 por usuário/mês ([preços](https://www.cloudflare.com/plans/sase-zero-trust.md)); feito para equipes |
| Serviço de login de terceiros | Pronto, com passkey | Mais um processador no exterior (LGPD art. 33), custo por usuário |
| Só passkey | O mais seguro | Recuperar a conta exige e-mail de qualquer jeito |

**Por que também o código de 6 dígitos.** No iPhone, o app instalado na tela de início guarda cookies separados do Safari: o link do e-mail abre o Safari, não o app. O código pode ser digitado dentro do app.

**Regras** ([OWASP Authentication](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html), [OWASP Session Management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html)):
- token aleatório de 32 bytes; o banco guarda só o hash SHA-256; vale 15 minutos e uma vez;
- código: no máximo 5 tentativas; limite de pedidos por e-mail e por IP ([Rate Limiting binding](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/) + contadores no D1);
- a resposta é sempre "se o e-mail existir, enviamos";
- sessão: cookie `__Host-`, HttpOnly, Secure, SameSite=Lax; o banco guarda o hash; vence 30 dias após o último uso e no máximo em 90; "sair de todos os aparelhos";
- **passkeys: adiadas (30/11/2026).** O login por link e código ainda não foi usado por ninguém (falta a chave da Brevo). Passkey entra quando houver pessoas usando e pedindo; implementar a verificação WebAuthn (CBOR, COSE, contador, origem) é código de segurança que só vale a pena com uso real. Referências para quando entrar: (WebAuthn Nível 3, Recomendação W3C em 2026: [W3C](https://www.w3.org/news/2026/web-authentication-an-api-for-accessing-public-key-credentials-level-3-is-now-a-w3c-recommendation/); [OWASP Passkey](https://cheatsheetseries.owasp.org/cheatsheets/Passkey_Security_Cheat_Sheet.html)).
