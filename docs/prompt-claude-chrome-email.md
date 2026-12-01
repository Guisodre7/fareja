# Prompt para o Claude in Chrome — e-mail do Raero

Cole o bloco abaixo no Claude in Chrome. Antes, deixe abertas e logadas as abas da Cloudflare, do Brevo e do Gmail.

```
Você vai configurar o e-mail do meu site raero.com.br. Eu sou o dono das contas e autorizo estas ações, só estas. Trabalhe em abas novas, uma etapa por vez, e me mostre um resumo no fim.

REGRAS
- Não apague nada e não mexa em DNS, em outros segredos, em pagamentos nem em configurações que não estão listadas aqui.
- Se aparecer pedido de pagamento, verificação por telefone ou qualquer coisa fora do roteiro, PARE e me pergunte.
- As chaves só podem ser coladas nos lugares indicados abaixo. Não cole em nenhum outro site nem no chat.
- Meu e-mail pessoal é o Gmail que está logado nesta janela.

ETAPA 1 — Cloudflare: receber e-mails em avisos@raero.com.br
1. Abra dash.cloudflare.com → domínio raero.com.br → Email → Email Routing → Routing rules.
2. Já existe uma regra para contato@raero.com.br. Crie mais uma: "Create address"/"Create routing rule" → Custom address: avisos → Action: Send to an email → Destination: o meu Gmail (o mesmo destino da regra do contato) → Save.
3. Confirme que as duas regras (contato e avisos) aparecem ativas.

ETAPA 2 — Brevo: cadastrar o remetente avisos@raero.com.br
1. Abra app.brevo.com → Configurações → Remetentes, domínio, IPs → aba Remetentes → Adicionar remetente.
2. Nome: Raero. E-mail: avisos@raero.com.br. Salvar.
3. O Brevo manda um e-mail de confirmação para avisos@raero.com.br, que chega no meu Gmail (pela regra da etapa 1). Abra o Gmail, encontre esse e-mail do Brevo e clique no link ou digite o código de confirmação.
4. Volte ao Brevo e confirme que o remetente aparece como verificado. Confira também, na aba Domínios, se raero.com.br aparece como autenticado; se não, clique em "Verificar registros" e me diga o resultado.

ETAPA 3 — Brevo: gerar a chave de API e guardar no Worker da Cloudflare
1. Brevo → Configurações → SMTP & API → aba "Chaves de API" → Gerar nova chave de API → nome: raero-worker → gerar e copiar o valor (começa com xkeysib-).
2. Abra dash.cloudflare.com → Workers & Pages (Compute) → worker "radar-aereo" → Settings → Variables and Secrets → Add.
3. Type: Secret. Variable name: BREVO_API_KEY. Value: a chave copiada. Salvar/Deploy.
4. Confirme que BREVO_API_KEY aparece na lista como Secret (o valor fica escondido). Não altere nenhuma outra variável ou segredo.

ETAPA 4 — Gmail: enviar e-mails como contato@raero.com.br
1. Brevo → Configurações → SMTP & API → aba SMTP: anote o "Servidor SMTP" (smtp-relay.brevo.com), a porta (587) e o "Login" (algo como xxxx@smtp-brevo.com). A chave SMTP eu já gerei; se precisar, gere outra chave SMTP ali mesmo com o nome gmail-contato.
2. Gmail → engrenagem → Ver todas as configurações → Contas e importação → "Enviar e-mail como" → Adicionar outro endereço de e-mail.
3. Nome: Raero. Endereço: contato@raero.com.br. Deixe marcado "Tratar como alias". Próxima etapa.
4. Servidor SMTP: smtp-relay.brevo.com. Porta: 587. Nome de usuário: o Login do Brevo. Senha: a chave SMTP. Conexão segura com TLS. Adicionar conta.
5. O Gmail manda um código para contato@raero.com.br, que chega no próprio Gmail. Abra, copie o código e confirme.

FIM
Me mostre: (a) as regras do Email Routing, (b) o remetente avisos@ verificado e o status do domínio no Brevo, (c) BREVO_API_KEY na lista do Worker, (d) contato@raero.com.br em "Enviar e-mail como". Diga qualquer etapa que não deu certo e por quê.
```
