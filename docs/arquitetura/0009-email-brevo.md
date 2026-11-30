# 0009 — E-mail transacional pela Brevo

**Situação:** aceita (escolha do dono; DNS já preparado em `docs/dns/raero-brevo-registros.txt`).

**Decisão.** Login, convite e avisos de conta saem pela API da Brevo, atrás de uma interface `EmailSender` (como os adaptadores de preço), para poder trocar depois.
- Plano grátis: 300 e-mails por dia, com API ([Brevo](https://www.brevo.com/products/transactional-email/)). O envio pode depender de aprovação da conta pela Brevo.
- DNS: `brevo-code`, DKIM por CNAME, SPF e DMARC já em `p=quarantine` ([guia](https://help.brevo.com/hc/en-us/articles/12163873383186-Authenticate-your-domain-with-Brevo-Brevo-code-DKIM-DMARC)). Os CNAMEs de DKIM estão em subdomínio; a Cloudflare só "achata" CNAME no domínio principal por padrão, então não atrapalha, a menos que "achatar todos" esteja ligado.
- A chave da API vai como secret (`wrangler secret put BREVO_API_KEY`), nunca no código.
- Testes usam o modo de teste da Brevo ou um envio falso, nunca e-mail real.

**Alternativa.** [Cloudflare Email Service](https://developers.cloudflare.com/email-service/platform/pricing/): beta, só no plano pago, 3.000 e-mails/mês incluídos e depois US$ 0,35 por mil. Fica como plano B.

**Consequência.** Os 300/dia são o limite que acaba primeiro se o alerta de preço também for por e-mail; por isso o aviso de preço é por push (ADR 0012).
