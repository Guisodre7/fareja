# Checklist de lançamento — Operações e Conformidade

v1, 04/12/2026 · Head de Operações e Conformidade (operadores: Pesquisador, Jurídico e LGPD, Suporte).
O Head de Operações **não é advogado**: este checklist aponta riscos e o que conferir; a palavra final em cada item marcado **[ADVOGADO]** é de um advogado.

> **Fontes — conferidas em 04/12/2026** pelo Pesquisador, no texto oficial (rede liberada pelo CEO, pedido #6): CDC, Decreto 7.962/2013, Marco Civil, LGPD, Res. CD/ANPD 2/2022 e 19/2024, ANAC Res. 400/2016 (compilada) e 813/2026, Código do CONAR, políticas do Google Ads e consumidor.gov.br. **Ainda NÃO CONFERIDOS** (o site recusa robô ou o domínio continua bloqueado): Padrões de Publicidade da Meta, Guia de Influenciadores do CONAR (versão de 05/2026), texto da Res. CD/ANPD 15/2024 no DOU (o prazo foi conferido por página da ANPD) e a norma que obriga alguns setores a usar o consumidor.gov.br. Cópias dos textos ficaram só no rascunho da sessão; os links abaixo são os oficiais.

"Abrir ao público" = ligar `CADASTRO_ABERTO` e começar a divulgar. Hoje: Alfa por convite, sem usuários, lista de espera aberta.

---

## 1. Documentos para abrir ao público

| # | Item | Situação hoje | O que falta | Bloqueia abrir? |
|---|---|---|---|---|
| 1.1 | **Termos de Uso** | **Não existem.** O aceite da conta grava `termos-alfa-v1` e o servidor fala em "concorda com os termos", mas não há documento publicado | Rascunho pronto em [`termos-de-uso-rascunho.md`](termos-de-uso-rascunho.md) → advogado → "sim" do CEO → publicar em `/termos` e subir a versão do aceite | **Sim** |
| 1.2 | **Política de privacidade** (`public/privacidade.html`, 03/12) | Boa base (bases legais, Cloudflare e Brevo, prazos, direitos, 15 dias) | Lacunas na tabela 1.6 | **Sim** (as lacunas A–D) |
| 1.3 | **Registro de consentimentos** | Existe: `waitlist.consent_version/consent_at` e tabela `consents` (termos, novidades, aviso_email) com versão e data; exportável em "Baixar meus dados" | Prova está ok (LGPD art. 8º §2º). Falta: guardar o **texto** de cada versão num arquivo do repositório (`docs/empresa/areas/textos-de-aceite.md`) para provar o que foi aceito | Não (fazer antes) |
| 1.4 | **Canal do titular** | contato@raero.com.br, encaminhado pelo Email Routing; prazo de 15 dias na política | Procedimento escrito (feito: central de ajuda, seção 6); registro dos pedidos (planilha mínima: data, tipo, prazo, resposta) sem copiar o e-mail para fora | Não |
| 1.5 | **Identificação da empresa** | Rodapé só tem contato@ | Razão social, CNPJ e endereço físico e eletrônico "em local de destaque" no site, no app e na política. O art. 2º vale para sítios "utilizados para oferta **ou** conclusão de contrato de consumo" (conferido: https://www.planalto.gov.br/ccivil_03/_ato2011-2014/2013/decreto/d7962.htm). O inciso IV também pede "discriminação, no preço, de quaisquer despesas adicionais" — reforça dizer que o preço é só ida, sem bagagem e com taxas a confirmar | **Sim** |
| 1.6 | Encarregado (DPO) | Não indicado | Pequeno porte não é obrigado a indicar encarregado, mas deve ter canal com o titular (Res. CD/ANPD 2/2022, art. 11 e §1º — https://www.gov.br/anpd/pt-br/acesso-a-informacao/institucional/atos-normativos/regulamentacoes_anpd/resolucao-cd-anpd-no-2-de-27-de-janeiro-de-2022). Perde o benefício quem faz tratamento de alto risco (art. 4º: um critério geral + um específico, como dados de crianças ou decisão só automatizada). Dizer na política que o canal é contato@ **[ADVOGADO: confirmar enquadramento]** | Não |

### 1.6 Lacunas da política de privacidade (achadas lendo o código em 04/12)

| | Lacuna | Onde está no código | Correção proposta |
|---|---|---|---|
| A | **As viagens não aparecem em "O que coletamos"**: origem, destino, mês/dias, nº de pessoas, limite de preço, avisos enviados, prova do preço | `trips`, `trip_alerts`, `price_proofs` | Incluir item "Viagens que você acompanha" |
| B | **Cliques em ofertas** com SubID ligados ao usuário não aparecem | `offer_clicks` (o export inclui "clicks") | Incluir: "quando você toca para comprar, registramos o clique e um código (SubID) que vai no link para o site de compra pagar a comissão" |
| C | **Serviços de notificação** (Apple, Google, Mozilla) recebem o endereço do aparelho e o texto do aviso (rota, data, preço) | `src/push.ts` | Incluir em "Com quem compartilhamos": "o serviço de notificação do seu aparelho" |
| D | **Marco Civil, art. 15 (conferido)**: "pessoa jurídica… com fins econômicos deverá manter os respectivos registros de acesso a aplicações de internet, sob sigilo… pelo prazo de 6 (seis) meses"; registro = data e hora de uso a partir de um IP (art. 5º, VIII) — https://www.planalto.gov.br/ccivil_03/_ato2011-2014/2014/lei/l12965.htm. Hoje o IP é guardado só como hash por 1 dia e não há registro de acesso por IP. **Risco provável de descumprimento** | `src/auth.ts`, política "registro contra abuso apagado em 1 dia" | **[ADVOGADO]** confirmar; se confirmado, Head de Produto passa a guardar IP + data/hora das entradas por 6 meses, sob sigilo, e a política muda (decisão do CEO) |
| E | Transferência internacional: a política diz "garantias contratuais exigidas pela LGPD". Res. CD/ANPD 19/2024, art. 2º, p.ú.: incorporar as cláusulas-padrão "no prazo de até 12 (doze) meses, contados da data de publicação" (norma de 23/08/2024; **o prazo já venceu**, por volta de ago/2025). LGPD art. 33, II, b | — | Conferir se os contratos da Cloudflare e da Brevo trazem as cláusulas-padrão da ANPD **[ADVOGADO]** |
| F | **Troca de e-mail**: o ADR 0010 diz que existe no app; **não existe** no código | `src/accounts.ts`, `public/app/conta.js` | Pedido ao Head de Produto; até lá, pelo contato@ (já está na central de ajuda) |
| G | Idade mínima: nada pede ou diz | — | Termos dizem 18+ **[ADVOGADO]**; criança é dado de alto risco (tira o pequeno porte) |
| H | Busca de preço no Google Flights (SerpApi) e Travelpayouts recebem só rota e data, não dado pessoal | `src/confirm.ts` | Nada a mudar; registrar aqui que foi conferido |

Também fora da política, no site: a pergunta "Quais viagens o Raero acompanha?" de `raero.com.br` ainda diz "voos dentro do Brasil", mas o app já tem destinos internacionais (ADR 0015). Pedido ao Head de Produto.

### Prazos
- Pedido de titular: **15 dias** (LGPD art. 19, II). Pequeno porte pode ter prazo em dobro (Res. 2/2022, art. 14), mas **mantemos 15**, que é o que a política promete.
- Pedido de titular (prazo de 15 dias, conferido): LGPD art. 19, II, "contado da data do requerimento". O prazo em dobro do pequeno porte (Res. 2/2022, art. 14) tem exceção quando há risco à integridade física ou moral do titular.
- Incidente de segurança que possa causar risco ou dano relevante: comunicar à ANPD e ao titular (LGPD art. 48) em **3 dias úteis**, com complemento em até 20 dias úteis (Res. CD/ANPD 15/2024, arts. 6º e 9º, segundo a página oficial da ANPD: https://www.gov.br/anpd/pt-br/canais_atendimento/agente-de-tratamento/comunicado-de-incidente-de-seguranca-cis). Pequeno porte: prazo em dobro (6 dias úteis), salvo a exceção acima. **Usar 3 dias úteis como meta interna.** Falta um roteiro de incidente: entra no próximo relatório.

---

## 2. Publicidade: o que pode e o que não pode

| Tema | Pode | Não pode | Regra (link) |
|---|---|---|---|
| **"Preço"** | Preço real, com fonte e hora, "por pessoa" ou "para 4", "pode mudar, confira antes de pagar" | Preço sem fonte; preço de exemplo sem "EXEMPLO"; omitir que é só ida, sem bagagem ou sem taxas | CDC arts. 6º III, 31, 37 §1º e §3º — https://www.planalto.gov.br/ccivil_03/leis/l8078compilado.htm · CONAR art. 27 §1º ("comparações que se relacionem com fatos ou dados objetivos devem ser comprobatórias") — http://www.conar.org.br/codigos?section=codigo |
| **Economia** | "Caiu 18% desde que você começou a acompanhar" com dado medido; taxa de resultado da Fase 0 depois do veredito, com período e método | "Economize até X%", "garantimos economia", "o menor preço", média de economia sem base | CDC art. 38 ("O ônus da prova da veracidade… cabe a quem as patrocina") · CONAR art. 27 · Google "Deturpação" (proíbe excluir informação relevante para confundir; exige "divulgar o modelo de pagamento e as despesas totais") — https://support.google.com/adspolicy/answer/6020955 |
| **Comparação com concorrentes** | Comparar **funcionalidade objetiva e comprovável** (ex.: "avisa por pessoa e para a família"), sem nome ou só com nome se cumprir art. 32 | Usar nome, logo ou cor de companhia/concorrente em anúncio (regra da casa, mais rígida que a lei); denegrir; comparar coisas diferentes | CONAR art. 32 (comparativa aceita se o objetivo é esclarecer, com objetividade) — http://www.conar.org.br/codigos?section=codigo · Meta, propriedade intelectual — https://transparency.meta.com/pt-br/policies/ad-standards/ **[não conferido]** · Google, marcas — https://support.google.com/adspolicy/answer/6118 |
| **Palavra-chave** | Termos genéricos ("passagem barata Salvador") | Comprar nome de companhia ou concorrente (**regra da casa**, mais rígida que o Google: o Google diz que "não vai restringir o uso de marcas registradas como palavras-chave" e só age em texto de anúncio depois de denúncia do dono da marca) | Google, marcas — link acima |
| **Depoimentos** | Só de usuário real, com autorização escrita guardada, resultado que aconteceu (com a prova do preço) | Depoimento inventado, ator sem dizer, "resultado típico" sem base | CONAR Anexo Q (testemunhal: pessoa diferente do anunciante que exprime opinião) — http://www.conar.org.br/codigos?section=codigo · CDC art. 37 |
| **Afiliados / comissão** | Dizer sempre: "o Raero ganha comissão; o preço é o mesmo" (já está no site); post de criador sobre o Raero com #publi | Criador indicar o Raero ou link de afiliado sem identificar como publicidade | CDC art. 36 ("fácil e imediatamente, a identifique como tal") · CONAR art. 28 ("O anúncio deve ser claramente distinguido como tal") e art. 30 (conteúdo pago com cara de jornalismo) · Guia de Influenciadores do CONAR v6, 05/2026 (https://conar.wpenginepowered.com/wp-content/uploads/2026/05/260525_GUIA_INFLUENCIADORES_CONAR_v6.pdf) **[não conferido: domínio bloqueado; a afirmação de que trata afiliado como publicidade vem só da imprensa]** · Meta "Parceria paga" **[não conferido]** |
| **Urgência** | Duração medida ("preços assim duraram cerca de 6 horas nesta rota", com dado) | "Corra", "últimos lugares", contagem regressiva, prever alta | CDC art. 37 · CONAR art. 23 ("não abusar da confiança do consumidor") · `DESIGN.md` |
| **Público-alvo** | Falar de família, visita a parentes | Anúncio na Meta que **afirma atributo pessoal** de quem vê ("Você que é mãe solo...") | Meta, atributos pessoais — link acima **[não conferido]** |
| **Página de destino de anúncio** | raero.com.br com conteúdo próprio (como funciona, dúvidas) | Anúncio que leva direto ao link de afiliado ou a página só de redirecionamento | Google, requisitos de destino ("Conteúdo original insuficiente": reprova "destinos que servem exclusivamente para direcionar usuários a outro lugar") — https://support.google.com/adspolicy/answer/6368661 |
| **Pixel / rastreio de anúncio** | Só com consentimento e política atualizada | Instalar pixel da Meta ou tag do Google sem isso | LGPD arts. 7º, 8º — https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709compilado.htm |

Regra de processo: toda peça passa por mim antes do CEO (registro em [`operacoes-revisoes.md`](operacoes-revisoes.md)). Quem pede revisão manda: texto final, imagem, onde vai sair, e a fonte de cada número.

---

## 3. Viagens: o que o Raero pode prometer

| Tema | O que a regra diz (resumo, a conferir) | O que isso implica para o Raero | Regra (link) |
|---|---|---|---|
| **Preço total** | Res. 400, **art. 4º**: a oferta "em quaisquer canais de comercialização… deverá apresentar o valor total da passagem aérea a ser pago pelo consumidor" (transporte + tarifas aeroportuárias + valores governamentais); art. 5º, I: valor total em reais, discriminado, antes da compra. Opcionais só por escolha do passageiro (art. 4º §2º) | O Raero mostra preço **indicativo** e diz "taxas e o total aparecem no site de compra". Nunca chamar a estimativa da família de "total" sem "estimativa" (o aviso já diz "(estimativa)") | ANAC Res. 400/2016 — https://www.anac.gov.br/assuntos/legislacao/legislacao-1/resolucoes/resolucoes-2016/resolucao-no-400-13-12-2016 · CDC art. 31. **[ADVOGADO]** O Raero não vende, mas mostra preço em canal que leva à compra: avaliar se o art. 4º alcança o aviso; até lá, nunca chamar o preço do aviso de "valor total" |
| **Bagagem** | Art. 13: "O transporte de bagagem despachada configurará contrato acessório"; art. 14: "franquia mínima de 10 (dez) quilos de bagagem de mão" (conferido; a Res. 813/2026 não mudou) | Nunca dizer que a mala está incluída sem a fonte confirmar (regra já no site); falar "mala de mão de até 10 kg" só depois de conferida a regra **e** sabendo que vale para a tarifa/companhia | ANAC Res. 400, arts. 13 e 14 — link acima |
| **Desistência em 24 h** | Art. 11: desistir "sem qualquer ônus… até 24 (vinte e quatro) horas, a contar do recebimento do seu comprovante", para compras "com antecedência igual ou superior a 7 (sete) dias" (conferido) | Pode citar como "em geral" e mandar ao vendedor (feito na central de ajuda) | ANAC Res. 400, art. 11 — link acima |
| **Atraso, cancelamento, assistência** | Mudou: **Res. ANAC 813, de 23/09/2026** (DOU 25/09/2026), com prazos ajustados pela Res. 819/2026; **toda em vigor desde 25/11/2026**. Altera arts. 20, 25-A, 25-B, 26, 27, 27-A, 27-B. Não mexe em bagagem, 24 h nem preço total. Novo art. 25-A: o **transportador** informa, antes da contratação e de forma ostensiva, que pode haver atraso | O Raero **não** promete nada sobre atraso, cancelamento ou assistência; não usar AirHelp/Compensair em peça antes de conferir a regra nova e se serve a voo nacional. **[ADVOGADO]** O dever do art. 25-A é do transportador; avaliar se convém o Raero repetir o aviso | https://www.anac.gov.br/assuntos/legislacao/legislacao-1/resolucoes/2026/resolucao-813 |
| **Compra no site de terceiros** | CDC art. 7º, p.ú.: "Tendo mais de um autor a ofensa, todos responderão solidariamente"; art. 51, I: nula a cláusula que exonere ou atenue a responsabilidade do fornecedor (art. 25 trata do dever de indenizar por fato ou vício, arts. 12–24) | Dizer sempre "a compra é no site X, com as regras dele"; o Raero **pode** ser chamado como parte da cadeia (pelo link e pela comissão): por isso a prova do preço por aviso é a nossa defesa. Não prometer "voo daquele preço garantido" | CDC — link acima **[ADVOGADO]** |
| **Vendedor estrangeiro / dólar** | — | Aviso de IOF e câmbio já está no app; manter em toda peça que cite a Aviasales | `src/confirm.ts` |
| **Agência de turismo** | Agência precisa de cadastro (Cadastur) | Confirmar que avisar preço + link não é atividade de agência | Lei 11.771/2008 **[ADVOGADO; não conferido]** |
| **Reclamação pública** | consumidor.gov.br: "a participação de empresas é voluntária" (conferido: https://www.consumidor.gov.br/pages/conteudo/publico/1) | Adesão opcional; recomendo aderir depois de abrir ao público. A norma que obriga alguns setores não foi conferida | — |

---

## 4. Central de ajuda
Rascunho em [`docs/marketing/central-de-ajuda.md`](../../marketing/central-de-ajuda.md): 31 perguntas com respostas tiradas do código (regra do aviso: 5%, 6 h, limite por pessoa; e-mail: 12 h; 3 viagens; 5 convites), procedimento do pedido de titular e "respostas que o Suporte nunca dá". Para virar página pública: revisão dos fatos pelo Head de Produto + "sim" do CEO.

---

## 5. O que precisa do CEO (com data)

| # | Pedido | Por quê | Até |
|---|---|---|---|
| 1 | **Advogado** (consumidor + digital/LGPD) para revisar Termos, política e as perguntas [ADVOGADO] | Termos não existem; riscos de Marco Civil, CDC e cláusulas-padrão | Contratar até **18/12/2026**; revisão antes de abrir ao público. Gasto: valor a orçar (pedido separado com valor quando houver orçamento) |
| 2 | **Razão social, CNPJ e endereço** para o rodapé (site, app, política, termos) | Decreto 7.962/2013, art. 2º; transparência | **09/12/2026** (junto do lembrete já agendado) |
| 3 | **Aceite dos Termos** (botão da Sala) depois do advogado; decidir se quem já tem conta aceita de novo | Sem isso, o aceite fala de termos que não existem | Antes de abrir ao público |
| 4 | **Mudanças na política** (lacunas A, B, C; D e E depois do advogado) | Mudança de política é decisão do CEO | Texto proposto em até **11/12/2026**; "sim" antes de abrir |
| 5 | ~~Liberar sites oficiais na rede~~ **atendido em 04/12/2026** (fontes conferidas). Falta abrir num navegador: Padrões de Publicidade da Meta e o Guia de Influenciadores do CONAR (domínio conar.wpenginepowered.com) | Conferir as últimas fontes | Antes da primeira peça na Meta |
| 6 | Busca da marca no INPI (classes 35, 39, 42) — pendente desde 29/11 | Marca usada em anúncio | Antes da primeira peça paga |

## 6. Pedidos a outros Heads (não precisam do CEO)
- **Head de Produto:** troca de e-mail no app (lacuna F) ou corrigir o ADR 0010; corrigir a pergunta "Quais viagens" no site; quando os Termos forem aprovados, página `/termos` e nova versão do aceite; arquivo com o texto de cada versão de aceite.
- **Head de Marketing:** nenhuma peça sai sem passar por `operacoes-revisoes.md`; quadro da seção 2 vale como guia de redação.

## 7. Próximos passos meus
- Conferir Meta e o Guia do CONAR num navegador (Claude in Chrome ou o CEO).
- Roteiro de incidente de segurança (LGPD art. 48).
- Texto proposto das lacunas A–C da política, para o pedido 4.
