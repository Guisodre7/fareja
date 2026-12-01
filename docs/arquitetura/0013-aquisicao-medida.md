# 0013 — Aquisição medida sem rastreio de terceiros

**Situação:** aceita (pedido da estratégia em `docs/marketing/aquisicao.md`, 01/12/2026).

**Decisão.**
- **Campanha do cadastro:** o site lê `utm_source`, `utm_medium`, `utm_campaign`, `utm_content`, `gclid` e `fbclid` do próprio link de chegada, guarda só na aba (`sessionStorage`, sem cookie) e manda junto com o cadastro da lista de espera. O servidor limpa (texto curto, caracteres de URL) e grava em `waitlist`. Os códigos de clique (`gclid`/`fbclid`) são apagados depois de 90 dias e não são enviados a ninguém.
- **Ativação:** pessoa com pelo menos 1 viagem e aviso no celular ligado. Admin → Campanhas mostra cadastros, convidados, contas, ativados e cliques por campanha, e cadastros por criativo.
- **Indicação "acompanhar junto":** na viagem, quem tem conta convida um e-mail (até 5 por viagem, 10 por dia). O e-mail mostra quem convidou; o link vale 7 dias; aceitar cria a conta (se preciso), copia a viagem (mesma consulta compartilhada) e já entra. Convite não aceito some em 30 dias. Admin mostra enviados, aceitos e ativados.
- **Fora, por ora:** pixel no navegador e Conversions API. Dependem de consentimento de marketing e de nova revisão da política (aquisicao.md, seção 3).

**LGPD.** Origem do cadastro e envio do convite pedido por quem tem conta: legítimo interesse (art. 7º, IX), com o mínimo de dados e prazos curtos. A política de privacidade foi atualizada em 01/12/2026.
