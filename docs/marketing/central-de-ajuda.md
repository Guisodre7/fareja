# Central de ajuda — rascunho para o Suporte

Rascunho v1, 04/12/2026 · Head de Operações e Conformidade. **Não publicado.** Para virar página pública: revisão do Head de Produto (os fatos do app) e "sim" do CEO (peça pública).

Como usar: o Suporte responde com estes textos (pode encurtar, não pode prometer mais do que está aqui). Pergunta que não está aqui → responder o que se sabe, sem inventar, e mandar ao Head de Operações. Pedido sobre dados pessoais (ver, corrigir, apagar) → seção 6, prazo de 15 dias.

Fonte de cada fato (para o Suporte conferir se o produto mudou): `src/targets.ts` (regra do aviso), `src/trips.ts` (limites), `src/avisoEmail.ts`, `public/privacidade.html`, `public/index.html`. Fato do produto mudou → atualizar aqui no mesmo dia.

Voz (`DESIGN.md`): direto, calmo, "você", número primeiro, sem "ops", sem "corra".

---

## 1. O que é o Raero

**O que o Raero faz?**
Você conta a viagem (de onde, para onde, o mês e quantas pessoas vão). O Raero consulta o preço da passagem várias vezes por dia e avisa no seu celular (ou por e-mail, se você escolher) quando ele cai. A compra é sempre no site da companhia aérea ou da agência.

**O Raero vende passagem?**
Não. O Raero não vende, não reserva assento e não pede o seu cartão. Quem vende é o site onde você compra, com as regras dele.

**Quanto custa?**
Nada. O Raero é gratuito.

**Então como o Raero ganha dinheiro?**
Quando você compra pelo link do Raero, o site de compra pode pagar uma comissão para a gente. O preço para você é o mesmo. É isso que mantém o Raero gratuito.

**Por que usar o Raero em vez de olhar direto no site de passagens?**
Porque o preço muda várias vezes na semana e ninguém tem tempo de olhar todo dia. O Raero olha por você, guarda o histórico da rota e só chama quando o preço cai. A compra continua sendo onde você quiser.

**Posso entrar agora?**
O Raero está em teste com poucas pessoas (fase Alfa), por convite. Entre na lista de espera em raero.com.br: avisamos por e-mail quando abrir a sua vaga.

## 2. Preço e aviso

**Quando o Raero me avisa?**
- Quando o menor preço da sua viagem fica pelo menos 5% abaixo do último preço que avisamos (ou do preço de quando você começou a acompanhar).
- Se você definiu um limite por pessoa, só avisamos com o preço igual ou abaixo dele.
- Para não encher o seu celular, no máximo 1 aviso por viagem a cada 6 horas. Por e-mail, no máximo 1 por viagem a cada 12 horas.

**O preço do aviso é garantido?**
Não. Preço de passagem muda a qualquer momento, e nenhum site consegue segurar um valor. O aviso mostra o preço que a fonte informou naquela hora. Confira sempre no site de compra antes de pagar.

**Abri o link e o preço estava diferente. Por quê?**
O preço pode ter mudado entre a consulta e o seu clique, ou o site de compra pode mostrar taxas, bagagem ou outra opção de voo. O aviso guarda de onde veio o preço, o valor e a hora em que foi visto: você vê isso no próprio aviso, no app. Se a diferença for grande, mande para contato@raero.com.br com a viagem e o horário: a gente confere.
> Suporte: nunca dizer "erro do site da companhia" sem conferir. Encaminhar ao Head de Operações com o número do aviso.

**O valor é por pessoa ou da família?**
O aviso diz os dois: o preço por pessoa e a estimativa para todas as pessoas da viagem. A estimativa é uma conta (preço × pessoas); o total certo, com taxas, só aparece no site de compra.

**O preço inclui bagagem?**
Nem sempre. A tarifa mais barata muitas vezes inclui só a bagagem de mão. Quando a fonte não confirma a bagagem, o Raero não afirma que está incluída. Confira a franquia no site de compra antes de pagar.

**O Raero diz se o preço vai subir ou cair?**
Não. Ninguém sabe isso com certeza, e o Raero não faz previsão. Mostramos o que o preço fez até agora.

**Quais viagens dá para acompanhar?**
Voos dentro do Brasil e alguns destinos fora (sempre com um lado no Brasil, preço em reais). Em rotas menos procuradas, o primeiro preço pode demorar a aparecer.

**Quantas viagens posso acompanhar?**
Até 3 viagens ativas por pessoa durante a fase Alfa.

**Posso acompanhar junto com outra pessoa?**
Sim. Na viagem, use "convidar para acompanhar junto". A pessoa recebe um e-mail com o seu endereço e um link que vale 7 dias. Até 5 convites por viagem.

## 3. Compra

**Onde eu compro?**
No site para onde o botão leva: o da companhia aérea ou o de uma agência. O Raero não participa da compra.

**Comprei e deu problema (cobrança, remarcação, cancelamento, bagagem extraviada). O que faço?**
Quem resolve é quem vendeu a passagem e a companhia aérea que opera o voo. Procure o atendimento do site onde você comprou. As regras de cancelamento, reembolso e bagagem são as da tarifa que você comprou e as da ANAC (anac.gov.br). Se quiser, conte para a gente em contato@raero.com.br: isso nos ajuda a saber quais sites indicar.
> Suporte: ser solidário, nunca prometer reembolso ou intermediação. Reclamação séria (cobrança indevida associada ao link do Raero, suspeita de golpe) → Head de Operações no mesmo dia.

**O site de compra cobra em dólar.**
Alguns vendedores de fora cobram em moeda estrangeira, e o banco pode cobrar IOF e câmbio. Quando o Raero mostra um vendedor assim, avisamos. Confira a moeda antes de pagar.

**Posso desistir da compra?**
Depende das regras de quem vendeu e da ANAC. Pela regra da ANAC, em geral dá para desistir sem custo em até 24 horas depois da compra, se ela foi feita com pelo menos 7 dias antes do voo. Confirme no site de compra.
> Suporte: citar a regra como "em geral" e mandar a pessoa ao vendedor; o Raero não decide isso.

## 4. Notificações e e-mails

**Não recebo as notificações.**
1. Em "Sua conta", veja se os avisos estão ligados neste aparelho e toque em "Enviar um teste".
2. No iPhone: é preciso iOS 16.4 ou mais novo e abrir o Raero pelo ícone na Tela de Início (Safari → Compartilhar → "Adicionar à Tela de Início").
3. No Android e no computador: o navegador precisa ter permissão de notificação para app.raero.com.br.
4. Se ainda assim não chegar, a própria tela mostra o passo seguinte. Persistiu? Escreva para contato@raero.com.br dizendo o aparelho e o navegador.

**Quero receber os avisos por e-mail.**
Em "Sua conta", ligue o aviso por e-mail. No máximo 1 e-mail por viagem a cada 12 horas. Para parar: um clique no próprio e-mail ou em "Sua conta".

**Quero parar de receber e-mails de novidades.**
Em "Sua conta", desmarque as novidades. Dá para mudar quando quiser.

**O e-mail do Raero foi para Promoções ou spam.**
Procure por avisos@raero.com.br e marque como "não é spam" ou mova para Principal.

## 5. Conta

**Como eu entro? Não tem senha?**
Não tem senha. Você pede para entrar e recebe no e-mail um link ou um código, que vale por pouco tempo.

**O link de entrada não funciona.**
Ele vale por tempo curto e só uma vez. Peça um novo na tela de entrar. Confira se abriu no mesmo aparelho.

**Quero trocar o meu e-mail.**
Escreva para contato@raero.com.br do e-mail atual, dizendo o novo. A gente troca e confirma pelos dois endereços.
> Suporte: o app ainda não tem a troca de e-mail (conferido em 04/12/2026; pedido ao Head de Produto no checklist de lançamento). Fazer só com o pedido vindo do e-mail cadastrado.

**Quero apagar a minha conta.**
Em "Sua conta" → "Excluir minha conta". Apaga na hora a conta, as viagens, os avisos, os aparelhos, os consentimentos e a inscrição na lista de espera. Não dá para desfazer. Fica só um registro de que uma conta foi excluída, sem o seu e-mail, por até 1 ano, por segurança.

**Estou na lista de espera e quero sair.**
Escreva para contato@raero.com.br com o e-mail cadastrado.

## 6. Seus dados (LGPD)

**Que dados o Raero guarda?**
O que está na política de privacidade (raero.com.br/privacidade): e-mail, as viagens que você acompanha, os avisos enviados, os aparelhos conectados (só o tipo), os consentimentos com data e versão. Não usamos pixel de anúncio nem ferramenta de análise de terceiros.

**Vocês vendem ou repassam os meus dados?**
Não. Usamos dois fornecedores para funcionar: Cloudflare (hospeda o site, o app e o banco) e Brevo (envia os e-mails).

**Quero ver, corrigir ou apagar os meus dados.**
Quem tem conta faz sozinho em "Sua conta": baixar os meus dados e excluir a conta. Para qualquer outro pedido, escreva para contato@raero.com.br com o e-mail cadastrado. Respondemos em até 15 dias.
> Suporte — procedimento do pedido de titular:
> 1. Registrar no mesmo dia: data de chegada, tipo de pedido (confirmação, acesso, correção, exclusão, portabilidade, revogação, informação sobre compartilhamento), e-mail de origem. Sem copiar o pedido para fora da caixa contato@.
> 2. Confirmar que quem pede é o titular: a resposta vai **só** para o e-mail cadastrado. Pedido vindo de outro endereço → pedir que escreva do e-mail cadastrado.
> 3. Responder em até 15 dias corridos (prazo da LGPD, art. 19, II). Contar o prazo a partir da chegada.
> 4. Exclusão ou dado de terceiro (ex.: e-mail convidado) → Head de Operações aprova antes de executar.
> 5. Ofício de autoridade, ANPD, Procon, advogado ou ameaça de processo → **não responder**: Head de Operações no mesmo dia, que leva ao CEO.

---

## Respostas que o Suporte nunca dá
- "É o menor preço", "garantido", "vai subir, compre logo", "últimos lugares".
- Promessa de reembolso, de intermediar com a companhia ou de cobrir diferença de preço.
- Qualquer número que não esteja no app ou nesta página.
- Dado de outra pessoa (inclusive quem convidou ou foi convidado).
