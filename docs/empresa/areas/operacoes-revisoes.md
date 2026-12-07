# Revisões de conformidade — Head de Operações

Toda peça pública e toda mudança de coleta de dados passa aqui antes do CEO. Resposta: **APROVADO** ou **DEVOLVIDO** + motivo + correção. Aprovação aqui é de conformidade; publicar continua precisando do "sim" do CEO pelo botão da Sala de Gestão.

Para pedir revisão, mande: o texto final, a imagem, onde vai sair (canal), e a fonte de cada número. Guia: `operacoes-checklist-lancamento.md`, seção 2.

| Data | Quem pediu | Peça | Decisão | Motivo e correção |
|---|---|---|---|---|
| 04/12/2026 | Head de Marketing | Plano de lançamento (`marketing-plano-lancamento.md`, seções 1, 2 e 5) + kit da semana 1 (bio, posts 1–3), commit 091a102 | **APROVADO COM AJUSTES** | Ver abaixo (R1) |
| 05/12/2026 | Head de Marketing | Kit da semana 2: posts 4 a 9 (`docs/marketing/pecas/semana-2/`), commit ecc09f8 | **APROVADO COM AJUSTES** | Ver abaixo (R2) |
| 07/12/2026 | Head de Marketing | Proposta de verba do Teste 1 de Meta Ads (plano, seção 0.1), commit a2fc0f4 | **APROVADO COM AJUSTES** | Ver abaixo (R3) |

### R1 — Plano de lançamento + kit da semana 1 (04/12/2026)

**Conferência do dado do post 2** (consulta ao D1 `research_observations`, SAO → MCZ, ida 2026-12-25, 29/11 a 03/12): 12 leituras, **11 mudanças** ✔; 13h10 R$ 1.398, 19h35 R$ 1.726 (maior), 1h35 R$ 1.029 (menor), 20h15 R$ 1.508, horário de Brasília ✔; diferença R$ 697 × 4 = R$ 2.788 ✔. Das 11 mudanças, 3 são grandes (+R$ 291, −R$ 697, +R$ 455) e 6 são de R$ 1 a R$ 16.

**Ajustes obrigatórios (antes de levar ao CEO):**
1. **"Site oficial da companhia" (post 3 na peça e na legenda; post 1 na legenda)** → "no site da companhia aérea ou da agência". Motivo: nem toda compra é no site da companhia (a alternativa é a Aviasales, que é agência/comparador). Dizer só "companhia" é informação inexata na oferta (CDC arts. 31 e 37 §1º; CONAR art. 27). Não precisa nomear companhia (e não deve: regra da casa).
2. **Post 3, passo 3: a regra do aviso precisa estar na legenda.** Trocar "3. Caiu? Chega o aviso..." por "3. Quando o preço cai pelo menos 5% (ou fica abaixo do limite que você escolher), chega o aviso...". Título na peça: "Caiu de verdade? Chega o aviso". **Não** usar "Caiu abaixo do que você quer pagar?": o limite é opcional e a regra principal é a queda de 5% (`src/targets.ts`, `DROP_PCT = 5`), então a frase também seria inexata. Motivo: "Caiu? Chega o aviso" faz o leitor entender que avisamos toda queda (omissão de dado essencial, CDC art. 37 §3º).
3. **Guardar a prova do post 2**: criar `docs/marketing/pecas/semana-1/post-02-fonte.md` com a consulta SQL, a data da consulta e as 12 linhas. Motivo: quem anuncia guarda os dados que sustentam a peça (CDC art. 36, parágrafo único, e art. 38).
4. **Plano, Fase D (abrir o cadastro em 01/03):** pôr como condição os **Termos de Uso publicados** e a política revisada (checklist de lançamento, itens 1.1, 1.2 e 1.5). Sem isso, Operações não aprova a abertura.

**Ajustes recomendados (não bloqueiam):**
5. Post 2: "mudou 11 vezes" é verdade, mas 6 das mudanças são de poucos reais. Mais honesto: "mudou 11 vezes; em 3 delas, entre R$ 291 e R$ 697 por pessoa". Se mantiver como está, ok.
6. Citar a Travelpayouts como fonte está **ok**: é a origem real do dado e a ressalva "é registro, não oferta" está na peça e na legenda. Sugestão de clareza: "dados de buscas recentes de passagens (Travelpayouts)", para deixar claro que o preço mais baixo pode ter sido visto em busca de outra pessoa.
7. E-mail à lista de espera (Fase D): o consentimento da lista é só para "o aviso de quando abrir a minha vaga" (`lista-v1`). O e-mail pode anunciar a abertura; promoção ou conteúdo além disso precisa de outro consentimento.
8. Criativos de Meta Ads (Fase E): o ângulo "família/saudade" não pode afirmar atributo pessoal de quem vê ("você que tem família no Nordeste"), pela política de atributos pessoais da Meta. Os criativos voltam para revisão.
9. LGPD: UTM no servidor e gclid/fbclid já constam na política ("De onde você veio") e não há pixel, então **nada a mudar para publicar os posts**. Antes de atender usuários por direct ou comentários no Instagram, incluir isso na política (a Meta trata essas mensagens).

**Transparência da comissão:** ok nos posts 2 e 3 (peça e legenda). O post 1 não fala de dinheiro além de "grátis"; aceitável. Recomendo pôr a frase da comissão também na legenda do post 1, porque ele diz "grátis".

**Conferência dos ajustes (04/12/2026, commit 1059960):** 1 a 4 feitos e conferidos (peças, legendas, plano e `post-02-fonte.md`); recomendados 5 a 8 e 10 também aplicados. **R1 encerrada: liberada para o CEO** (boletim #5, aprovação #7). Ajustes 1 a 4 conferidos; com eles, segue para o CEO. Não preciso rever de novo, desde que nada mais mude. Fontes legais conferidas no texto oficial em 04/12/2026 (CDC arts. 31, 36, 37, 38; CONAR art. 27); a política de atributos pessoais da Meta (ajuste 8) ainda não foi conferida.


### R2 — Kit da semana 2, posts 4 a 9 (05/12/2026)

**Conferência do dado do post 7** (D1 `research_observations`, SAO-JPA, ida 2027-01-11): as 6 leituras batem com `post-07-fonte.md`. 29/11 20h25 R$ 745; 02/12 3h25 R$ 509; 04/12 21h20 R$ 1.035 (horário de Brasília) ✔. O título "o Raero viu cair às 3h25" é exato: não afirma a hora da queda na fonte.

**Ajuste obrigatório:**
1. **Legenda do post 5:** "O aviso vem quando o preço cai pelo menos 5% desde que você começou a acompanhar" está inexato. Pela regra real (`src/targets.ts`, `decideAlert`), a referência é o **último preço avisado**; só antes do primeiro aviso ela é o preço de quando a pessoa começou. Trocar por: "O aviso vem quando o preço fica pelo menos 5% abaixo do último preço avisado (ou do preço de quando você começou a acompanhar), ou abaixo do limite que você escolher." (CDC art. 37 §1º). A frase da peça ("cai pelo menos 5% ou fica abaixo do limite") pode ficar.

**Recomendados (não bloqueiam):**
2. **Post 7, legenda:** "O Raero olha, e avisa quem está acompanhando" → "O Raero olha, e avisaria quem estivesse acompanhando essa viagem". A medição é da Fase 0, não um aviso que alguém recebeu. Hoje ninguém acompanha essa rota, e o presente sugere que o aviso foi enviado.
3. **Post 7, urgência:** do jeito que está, é **ok**. Mostrar que o preço subiu depois é fato medido, sem "corra" e sem previsão (CONAR art. 23; `DESIGN.md`). Mas **não vale como anúncio pago** sem nova revisão: com verba e um botão de ação, "▲ subiu R$ 1.035" vira pressão. Se for para a Meta, volta para mim.
4. **Post 9, título** "Comece de graça." com o cadastro fechado: o texto logo abaixo explica ("por convite… entre na lista"), então o risco é baixo. Mais exato: "Entre na lista. É de graça."
5. **Posts 5 e 8 (exemplos):** **ok**. O selo "Exemplo ilustrativo · valores fictícios" está na peça e na legenda, e o formato é o do aviso real. Fonte genérica no post 8 também ok (regra da casa: não nomear concorrente).
6. **Posts 4, 6 e 9:** ok. Comissão explicada, "site da companhia aérea ou da agência", conta de exemplo com rótulo, cadastro fechado respeitado.

**Conferência dos ajustes (05/12/2026, commit 056b7a8):** ajuste 1 e recomendados 2, 3 e 4 feitos e conferidos (legendas, .md e o PNG do post 9). **R2 encerrada: liberada para o CEO** (aprovação #12).

Com o ajuste 1 feito, segue para o CEO sem nova revisão, desde que nada mais mude. **Mudança de estratégia (canal pago):** todo criativo de anúncio vem para Operações antes de rodar (Meta: não afirmar atributo pessoal; destino com conteúdo próprio; sem urgência).


### R3 — Proposta de verba do Teste 1 de Meta Ads (07/12/2026)

Esta revisão cobre a proposta e as regras do teste. Os criativos terão revisão própria até 06/01/2027. Valor e prazo são decisão do CEO; não entram na conformidade.

**(a) LGPD: ok.** A política (`public/privacidade.html`, "De onde você veio") já cobre a campanha do link e o gclid/fbclid por até 90 dias, sem envio a terceiros, e diz que o site não usa pixel. Sem pixel e sem CAPI, nada a mudar na política.

**Ajustes obrigatórios:**
1. **Destino só no site (raero.com.br); nunca formulário instantâneo da Meta nem Messenger/WhatsApp.** O objetivo "Cadastros" oferece formulário dentro do Facebook/Instagram como local de conversão. Com ele, o e-mail seria coletado e guardado pela Meta, fora do nosso aceite versionado (LGPD art. 8º §2º): seria uma coleta nova, com fornecedor novo, que exige mudar a política e o "sim" do CEO. Sem pixel, a Meta também não otimiza "Cadastros" no site. Quem escolhe o objetivo é o Marketing (por exemplo, "Tráfego"), mas a regra de conformidade é: **destino = site, sem pixel, sem formulário instantâneo.**
2. **(b) O anúncio diz que é lista.** Texto principal ou título com "abrindo aos poucos" ou "entre na lista", e botão "Inscrever-se" ou "Saiba mais". Nunca "Usar agora", "Baixar" ou "Comece já". Sem isso, quem clica espera acesso imediato e não recebe (CDC art. 37 §1º; Google/Meta proíbem destino que não entrega o que o anúncio promete). O site sozinho não basta, porque o anúncio é a oferta.

**Recomendados:**
3. **(c) Políticas da Meta:** não conferi o texto (transparency.meta.com recusa acesso automático). Não conheço regra que impeça anúncio para lista de espera de serviço gratuito. Pontos de atenção: atributos pessoais, afirmações enganosas, página de destino funcional e com conteúdo próprio (o site tem). O CEO confere no próprio Gerenciador de Anúncios ao criar a conta, e qualquer reprovação volta para mim.
4. **Prazo de guarda da lista de espera:** hoje a política diz "até você receber o convite ou pedir para sair". Com tráfego pago, a lista pode crescer muito além das 50 vagas da Alfa. Proponho definir um prazo, por exemplo 12 meses sem convite, com aviso por e-mail antes de apagar. Entra no próximo pedido de mudança da política (#10 ou seguinte).
5. Público de 25 a 55 anos: ok (sem menores).

Com os ajustes 1 e 2 escritos na seção 0.1, segue para o CEO sem nova revisão.

**Aditivo (07/12/2026, commit 325e45e — opções A: R$ 1.500 em 4 semanas; B: R$ 600 em 2 semanas; C: sem verba):** a R3 vale igual para A e B. Os ajustes 1 e 2 ainda **não** estão escritos na seção 0.1 e continuam obrigatórios. A opção C não tem anúncio, então não há nada a revisar. Escolher entre A, B e C é decisão de dinheiro do CEO, não de conformidade. Tirar a regra automática 1×/3× está ok: sem CAC máximo medido, seria um número sem fonte.

**Conferência (07/12/2026, commit 1c9dfc5):** os ajustes 1 e 2 estão escritos na seção 0.1: objetivo "Tráfego", só o site, sem formulário, Messenger, WhatsApp ou pixel; anúncio diz que é lista; botão "Inscrever-se" ou "Saiba mais". **R3 encerrada: liberada para o CEO** (aprovação #14). Pendência minha: o prazo de guarda da lista entra na próxima mudança da política. Próxima revisão: criativos, até 06/01/2027.
