# Checklist de lançamento — Operações e Conformidade

v1, 04/12/2026 · Head de Operações e Conformidade (operadores: Pesquisador, Jurídico e LGPD, Suporte).
O Head de Operações **não é advogado**: este checklist aponta riscos e o que conferir; a palavra final em cada item marcado **[ADVOGADO]** é de um advogado.

> **Aviso sobre as fontes.** A rede deste ambiente não abre planalto.gov.br, gov.br (ANAC, ANPD), conar.org.br, transparency.meta.com nem support.google.com. Os links abaixo são os endereços oficiais, mas **nenhum foi aberto e lido nesta data**: o conteúdo de cada regra veio de busca e do conhecimento prévio. Situação de toda linha: **NÃO CONFERIDO NA FONTE** até alguém abrir o link e marcar `[conferido em dd/mm]`. Para conferir daqui, o ambiente precisa liberar esses domínios (decisão do CEO, item 5).

"Abrir ao público" = ligar `CADASTRO_ABERTO` e começar a divulgar. Hoje: Alfa por convite, sem usuários, lista de espera aberta.

---

## 1. Documentos para abrir ao público

| # | Item | Situação hoje | O que falta | Bloqueia abrir? |
|---|---|---|---|---|
| 1.1 | **Termos de Uso** | **Não existem.** O aceite da conta grava `termos-alfa-v1` e o servidor fala em "concorda com os termos", mas não há documento publicado | Rascunho pronto em [`termos-de-uso-rascunho.md`](termos-de-uso-rascunho.md) → advogado → "sim" do CEO → publicar em `/termos` e subir a versão do aceite | **Sim** |
| 1.2 | **Política de privacidade** (`public/privacidade.html`, 03/12) | Boa base (bases legais, Cloudflare e Brevo, prazos, direitos, 15 dias) | Lacunas na tabela 1.6 | **Sim** (as lacunas A–D) |
| 1.3 | **Registro de consentimentos** | Existe: `waitlist.consent_version/consent_at` e tabela `consents` (termos, novidades, aviso_email) com versão e data; exportável em "Baixar meus dados" | Prova está ok (LGPD art. 8º §2º). Falta: guardar o **texto** de cada versão num arquivo do repositório (`docs/empresa/areas/textos-de-aceite.md`) para provar o que foi aceito | Não (fazer antes) |
| 1.4 | **Canal do titular** | contato@raero.com.br, encaminhado pelo Email Routing; prazo de 15 dias na política | Procedimento escrito (feito: central de ajuda, seção 6); registro dos pedidos (planilha mínima: data, tipo, prazo, resposta) sem copiar o e-mail para fora | Não |
| 1.5 | **Identificação da empresa** | Rodapé só tem contato@ | Razão social, CNPJ e endereço no rodapé do site, do app e da política (Decreto 7.962/2013, art. 2º) | **Sim** |
| 1.6 | Encarregado (DPO) | Não indicado | Pequeno porte pode ser dispensado, **mas** precisa de canal (Res. CD/ANPD 2/2022, art. 11). Dizer na política que o canal é contato@ **[ADVOGADO: confirmar enquadramento]** | Não |

### 1.6 Lacunas da política de privacidade (achadas lendo o código em 04/12)

| | Lacuna | Onde está no código | Correção proposta |
|---|---|---|---|
| A | **As viagens não aparecem em "O que coletamos"**: origem, destino, mês/dias, nº de pessoas, limite de preço, avisos enviados, prova do preço | `trips`, `trip_alerts`, `price_proofs` | Incluir item "Viagens que você acompanha" |
| B | **Cliques em ofertas** com SubID ligados ao usuário não aparecem | `offer_clicks` (o export inclui "clicks") | Incluir: "quando você toca para comprar, registramos o clique e um código (SubID) que vai no link para o site de compra pagar a comissão" |
| C | **Serviços de notificação** (Apple, Google, Mozilla) recebem o endereço do aparelho e o texto do aviso (rota, data, preço) | `src/push.ts` | Incluir em "Com quem compartilhamos": "o serviço de notificação do seu aparelho" |
| D | **Marco Civil, art. 15**: provedor de aplicações PJ guarda registros de acesso (IP, data, hora) por 6 meses. Hoje o IP é guardado só como hash por 1 dia | `src/auth.ts`, política "registro contra abuso apagado em 1 dia" | **[ADVOGADO]** decidir; se for preciso guardar, muda o código e a política (decisão do CEO) |
| E | Transferência internacional: a política diz "garantias contratuais exigidas pela LGPD"; desde 23/08/2025 valem as cláusulas-padrão da Res. CD/ANPD 19/2024 | — | Conferir se os contratos da Cloudflare e da Brevo trazem as cláusulas-padrão da ANPD **[ADVOGADO]** |
| F | **Troca de e-mail**: o ADR 0010 diz que existe no app; **não existe** no código | `src/accounts.ts`, `public/app/conta.js` | Pedido ao Head de Produto; até lá, pelo contato@ (já está na central de ajuda) |
| G | Idade mínima: nada pede ou diz | — | Termos dizem 18+ **[ADVOGADO]**; criança é dado de alto risco (tira o pequeno porte) |
| H | Busca de preço no Google Flights (SerpApi) e Travelpayouts recebem só rota e data, não dado pessoal | `src/confirm.ts` | Nada a mudar; registrar aqui que foi conferido |

Também fora da política, no site: a pergunta "Quais viagens o Raero acompanha?" de `raero.com.br` ainda diz "voos dentro do Brasil", mas o app já tem destinos internacionais (ADR 0015). Pedido ao Head de Produto.

### Prazos
- Pedido de titular: **15 dias** (LGPD art. 19, II). Pequeno porte pode ter prazo em dobro (Res. 2/2022, art. 14), mas **mantemos 15**, que é o que a política promete.
- Incidente de segurança com dado pessoal: comunicar ANPD e titulares (LGPD art. 48; prazo na Res. CD/ANPD 15/2024 **[conferir]**). Falta um roteiro de incidente: entra no próximo relatório.

---

## 2. Publicidade: o que pode e o que não pode

| Tema | Pode | Não pode | Regra (link) |
|---|---|---|---|
| **"Preço"** | Preço real, com fonte e hora, "por pessoa" ou "para 4", "pode mudar, confira antes de pagar" | Preço sem fonte; preço de exemplo sem "EXEMPLO"; omitir que é só ida, sem bagagem ou sem taxas | CDC arts. 6º III, 31, 37 §1º e §3º — https://www.planalto.gov.br/ccivil_03/leis/l8078compilado.htm · CONAR art. 27 — http://www.conar.org.br/codigo/ |
| **Economia** | "Caiu 18% desde que você começou a acompanhar" com dado medido; taxa de resultado da Fase 0 depois do veredito, com período e método | "Economize até X%", "garantimos economia", "o menor preço", média de economia sem base | CDC art. 38 (quem anuncia prova) · CONAR art. 27 · Google "Deturpação" — https://support.google.com/adspolicy/answer/6020955 |
| **Comparação com concorrentes** | Comparar **funcionalidade objetiva e comprovável** (ex.: "avisa por pessoa e para a família"), sem nome ou só com nome se cumprir art. 32 | Usar nome, logo ou cor de companhia/concorrente em anúncio (regra da casa, mais rígida que a lei); denegrir; comparar coisas diferentes | CONAR art. 32 — http://www.conar.org.br/codigo/ · Meta, propriedade intelectual — https://transparency.meta.com/pt-br/policies/ad-standards/ · Google, marcas — https://support.google.com/adspolicy/answer/6118 |
| **Palavra-chave** | Termos genéricos ("passagem barata Salvador") | Comprar nome de companhia ou concorrente (regra da casa) | Google, marcas — link acima |
| **Depoimentos** | Só de usuário real, com autorização escrita guardada, resultado que aconteceu (com a prova do preço) | Depoimento inventado, ator sem dizer, "resultado típico" sem base | CONAR Anexo Q — http://www.conar.org.br/codigo/ · CDC art. 37 |
| **Afiliados / comissão** | Dizer sempre: "o Raero ganha comissão; o preço é o mesmo" (já está no site); post de criador sobre o Raero com #publi | Criador indicar o Raero ou link de afiliado sem identificar como publicidade | CDC art. 36 (publicidade identificável) · CONAR arts. 28–30 · Guia de Influenciadores do CONAR (atualizado em 05/2026, que, segundo a imprensa, trata link de afiliado como publicidade **[conferir texto novo]**) · Meta "Parceria paga" — link acima |
| **Urgência** | Duração medida ("preços assim duraram cerca de 6 horas nesta rota", com dado) | "Corra", "últimos lugares", contagem regressiva, prever alta | CDC art. 37/39 · CONAR art. 23 · `DESIGN.md` |
| **Público-alvo** | Falar de família, visita a parentes | Anúncio na Meta que **afirma atributo pessoal** de quem vê ("Você que é mãe solo...") | Meta, atributos pessoais — link acima |
| **Página de destino de anúncio** | raero.com.br com conteúdo próprio (como funciona, dúvidas) | Anúncio que leva direto ao link de afiliado ou a página só de redirecionamento | Google, requisitos de destino — https://support.google.com/adspolicy/answer/6368661 |
| **Pixel / rastreio de anúncio** | Só com consentimento e política atualizada | Instalar pixel da Meta ou tag do Google sem isso | LGPD arts. 7º, 8º — https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709compilado.htm |

Regra de processo: toda peça passa por mim antes do CEO (registro em [`operacoes-revisoes.md`](operacoes-revisoes.md)). Quem pede revisão manda: texto final, imagem, onde vai sair, e a fonte de cada número.

---

## 3. Viagens: o que o Raero pode prometer

| Tema | O que a regra diz (resumo, a conferir) | O que isso implica para o Raero | Regra (link) |
|---|---|---|---|
| **Preço total** | A companhia/agência deve informar o valor total da passagem na oferta | O Raero mostra preço **indicativo** e diz "taxas e o total aparecem no site de compra". Nunca chamar a estimativa da família de "total" sem "estimativa" (o aviso já diz "(estimativa)") | ANAC Res. 400/2016 — https://www.anac.gov.br/assuntos/legislacao/legislacao-1/resolucoes/2016/resolucao-no-400-13-12-2016 · CDC art. 31 |
| **Bagagem** | Despachada é contrato acessório (pode ser cobrada à parte); bagagem de mão de até 10 kg sem custo | Nunca dizer que a mala está incluída sem a fonte confirmar (regra já no site); falar "mala de mão de até 10 kg" só depois de conferida a regra **e** sabendo que vale para a tarifa/companhia | ANAC Res. 400, arts. 13 e 14 — link acima |
| **Desistência em 24 h** | Sem custo em até 24 h, se comprado com 7+ dias de antecedência | Pode citar como "em geral" e mandar ao vendedor (feito na central de ajuda) | ANAC Res. 400, art. 11 — link acima |
| **Atraso, cancelamento, assistência** | Mudou: Res. ANAC 813/2026 (vigente desde 26/10/2026, segundo a busca) | O Raero **não** promete nada sobre isso; não usar AirHelp/Compensair em peça antes de conferir a regra nova e se serve a voo nacional | Notícia ANAC — https://www.gov.br/anac/pt-br/noticias/2026/anac-abrira-consulta-publica-para-atualizar-regras-sobre-direitos-e-deveres-dos-passageiros **[achar o texto da Res. 813]** |
| **Compra no site de terceiros** | Quem vende e quem transporta respondem pela compra e pelo voo; a cadeia de fornecedores responde junto perante o consumidor (CDC arts. 7º, par. único, e 25) | Dizer sempre "a compra é no site X, com as regras dele"; o Raero **pode** ser chamado como parte da cadeia (pelo link e pela comissão): por isso a prova do preço por aviso é a nossa defesa. Não prometer "voo daquele preço garantido" | CDC — link acima **[ADVOGADO]** |
| **Vendedor estrangeiro / dólar** | — | Aviso de IOF e câmbio já está no app; manter em toda peça que cite a Aviasales | `src/confirm.ts` |
| **Agência de turismo** | Agência precisa de cadastro (Cadastur) | Confirmar que avisar preço + link não é atividade de agência | Lei 11.771/2008 **[ADVOGADO]** |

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
| 5 | **Liberar na rede do ambiente** planalto.gov.br, www.gov.br, www.anac.gov.br, www.conar.org.br, transparency.meta.com, support.google.com, www.consumidor.gov.br | Para o Pesquisador abrir e conferir cada fonte deste checklist | Quando puder; até lá, as fontes ficam "não conferidas" |
| 6 | Busca da marca no INPI (classes 35, 39, 42) — pendente desde 29/11 | Marca usada em anúncio | Antes da primeira peça paga |

## 6. Pedidos a outros Heads (não precisam do CEO)
- **Head de Produto:** troca de e-mail no app (lacuna F) ou corrigir o ADR 0010; corrigir a pergunta "Quais viagens" no site; quando os Termos forem aprovados, página `/termos` e nova versão do aceite; arquivo com o texto de cada versão de aceite.
- **Head de Marketing:** nenhuma peça sai sem passar por `operacoes-revisoes.md`; quadro da seção 2 vale como guia de redação.

## 7. Próximos passos meus
- Conferir cada link assim que a rede deixar (marcar `[conferido em]`).
- Roteiro de incidente de segurança (LGPD art. 48).
- Texto proposto das lacunas A–C da política, para o pedido 4.
