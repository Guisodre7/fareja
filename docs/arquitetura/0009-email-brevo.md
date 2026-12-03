# 0009 — E-mail transacional pela Brevo

**Situação:** aceita (escolha do dono; DNS já preparado em `docs/dns/raero-brevo-registros.txt`).

**Decisão.** Login, convite e avisos de conta saem pela API da Brevo, atrás de uma interface `EmailSender` (como os adaptadores de preço), para poder trocar depois.
- Plano grátis: 300 e-mails por dia, com API ([Brevo](https://www.brevo.com/products/transactional-email/)). O envio pode depender de aprovação da conta pela Brevo.
- DNS: `brevo-code`, DKIM por CNAME, SPF e DMARC já em `p=quarantine` ([guia](https://help.brevo.com/hc/en-us/articles/12163873383186-Authenticate-your-domain-with-Brevo-Brevo-code-DKIM-DMARC)). Os CNAMEs de DKIM estão em subdomínio; a Cloudflare só "achata" CNAME no domínio principal por padrão, então não atrapalha, a menos que "achatar todos" esteja ligado.
- A chave da API vai como secret (`wrangler secret put BREVO_API_KEY`), nunca no código.
- Testes usam o modo de teste da Brevo ou um envio falso, nunca e-mail real.

**Alternativa.** [Cloudflare Email Service](https://developers.cloudflare.com/email-service/platform/pricing/): beta, só no plano pago, 3.000 e-mails/mês incluídos e depois US$ 0,35 por mil. Fica como plano B.

**Consequência.** Os 300/dia são o limite que acaba primeiro se o alerta de preço também for por e-mail; por isso o aviso de preço é por push (ADR 0012).

## Atualização (03/12/2026): cair na caixa Principal do Gmail, não em Promoções

O CEO viu os e-mails do Raero caírem em Promoções. O Gmail classifica pelo conteúdo e pelo jeito do e-mail. O que mudou:

- **Nenhuma imagem:** o logo em PNG saiu; o nome "Raero" vai em texto verde. Imagens hospedadas são sinal de e-mail de marketing.
- **Um só link clicável:** o botão. O endereço alternativo ("se o botão não funcionar") e o rodapé (contato, política de privacidade) viraram texto puro.
- **Reply-To `contato@raero.com.br`** e o rodapé "Dúvidas: é só responder este e-mail". Resposta para uma pessoa é sinal de e-mail pessoal.
- Assuntos já eram diretos e sem cara de campanha ("Seu código de entrada no Raero: 123456", "Boas-vindas ao Raero"); nada de emoji nem de maiúsculas. Versão em texto puro com o mesmo conteúdo.
- **List-Unsubscribe:** não vai nos transacionais (código, convite, confirmação, boas-vindas): ninguém "sai" de um código de entrada. Vai no aviso de preço por e-mail (item 13), que é opcional.
- **Rastreamento de abertura e de clique da Brevo:** a API **não permite desligar por mensagem**. Na comunidade oficial, a Brevo diz que desliga sob pedido e para clientes Enterprise ([fórum](https://community.brevo.com/t/no-way-to-disable-by-option-tracking-in-transactional-e-mail/201)). Fica como pendência do CEO: conferir no painel da Brevo se há opção de desligar o rastreamento nos transacionais e, se não houver, pedir ao suporte. O clique reescrito pela Brevo e o pixel de abertura também são sinais promocionais.
- Como conferir: Admin → Convites → "Enviar e-mails de teste para mim", e ver em qual aba do Gmail chegam.
