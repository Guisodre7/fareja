# Caminho de menor custo sem advogado (pedido #4, decisão do CEO de 04/12/2026)

v1, 04/12/2026 · Head de Operações e Conformidade. Decisão do CEO: **sem verba para advogado antes de abrir o cadastro ao público.** O que segue é o caminho de menor custo e risco. Operações não é advogado; nada aqui substitui um parecer.

## 1. A regra: a Alfa continua só por convite
- `CADASTRO_ABERTO` **continua desligado** até haver revisão jurídica, gratuita ou paga. Operações não aprova a abertura sem ela (checklist, itens 1.1, 1.2 e 1.5).
- Até 50 pessoas convidadas, conhecidas ou da lista de espera, com o aceite atual. É o mesmo regime de hoje, que reduz a exposição: pouca gente, gratuito, sem anúncio pago para cadastro aberto.
- O Marketing já foi avisado: o plano segue com a lista de espera e as ondas de convite. A Fase D (abrir o cadastro) fica condicionada à revisão.

## 2. O que fazer já, sem advogado e sem custo (baixo risco)
| # | Ação | Por que é seguro | Quem | Precisa do CEO? |
|---|---|---|---|---|
| 1 | **Não publicar os Termos de Uso por enquanto.** Trocar a mensagem do servidor "marque que concorda com os termos e a política de privacidade" (`src/accounts.ts`) por "marque que leu e concorda com o aviso acima". | Tira a referência a um documento que não existe. O texto da caixa de aceite (`termos-alfa-v1`) já descreve o serviço com fatos | Head de Produto | Não (texto de erro) |
| 2 | **Completar a política de privacidade com fatos** (lacunas A, B e C do checklist): viagens acompanhadas, cliques com SubID, serviços de notificação do aparelho | Só descreve o que o app já faz. Omitir é pior (LGPD art. 9º, CDC art. 37 §3º) | Operações escreve; Head de Produto publica | **Sim** (mudança na política) |
| 3 | **Trocar "com as garantias contratuais exigidas pela LGPD"** por uma frase factual, até alguém conferir os contratos: "Cloudflare e Brevo podem processar dados em servidores fora do Brasil." Em paralelo, o Pesquisador lê os termos públicos de proteção de dados (DPA) da Cloudflare e da Brevo e procura menção às cláusulas-padrão da ANPD (Res. 19/2024) | Tira uma afirmação que hoje não sabemos se é verdadeira | Operações | **Sim** (mudança na política) |
| 4 | **Marco Civil, art. 15** (texto conferido): guardar IP, data e hora das entradas na conta por 6 meses, sob sigilo, apagando depois | A letra da lei pede isso a "pessoa jurídica… com fins econômicos". Cumprir custa pouco (uma tabela com prazo de 6 meses). Exige mudar a política (coleta nova) | Head de Produto + Operações (texto) | **Sim** (coleta nova + política) |
| 5 | Seguir os **guias gratuitos da ANPD** (seção 4) como checklist de segurança e de papéis | Fonte oficial e gratuita | Operações | Não |

## 3. O que é mais arriscado publicar sem revisão (não publicar)
Do rascunho `termos-de-uso-rascunho.md`:

| Cláusula | Risco | Enquanto não houver revisão |
|---|---|---|
| **10. Responsabilidade** ("não responde por diferença entre o preço indicado e o cobrado…") | **Alto.** O CDC, art. 51, I (conferido), torna nula cláusula que "impossibilitem, exonerem ou atenuem a responsabilidade do fornecedor", e o art. 7º, p.ú., faz a cadeia responder junto. Cláusula nula ainda passa a imagem de má-fé | Não publicar. Manter só o fato: "o preço vem de terceiros e pode mudar; confira no site de compra" (já está no site e no aviso) |
| **4. "não responde pela execução da compra"** | **Alto**, pelo mesmo motivo | Publicar só a parte factual: "a compra é feita no site X, com as regras dele" |
| **9. Suspensão ou encerramento de conta** | Médio: pode virar prática abusiva se for vago | Não publicar; na Alfa por convite, resolver caso a caso |
| **14. Foro** | Médio: o art. 101, I, do CDC já garante o domicílio do consumidor nas ações de responsabilidade | Não publicar (a lei já vale sem a cláusula) |
| **7. Idade mínima de 18 anos** | Médio: promete uma regra que o app não confere; dado de menor é de alto risco (Res. 2/2022, art. 4º) e tira o benefício de pequeno porte | Não publicar até o Produto decidir como conferir |
| **6. Encerramento do serviço com aviso prévio** | Baixo/médio: prazo sem definição | Não publicar |
| 1, 2, 3, 5, 8, 11, 12, 15 (quem somos, o que faz e não faz, comissão, convite, marca, comunicações, contato) | **Baixo:** repetem fatos que já estão no site e na política | Podem virar um "Como funciona o Raero" factual, se o CEO quiser, depois do CNPJ no rodapé (#5) |

Da política de privacidade: o risco está em **afirmar o que não se sabe** (garantias contratuais, item 3) e em **omitir o que se coleta** (item 2). Descrever fatos é seguro.

## 4. Apoio gratuito ou barato (pesquisa de 04/12/2026)

A rede desta sessão bloqueia sebrae.com.br, os sites da OAB, probono.org.br, inovativa.online, a FGV, cloudflare.com e brevo.com. O que está marcado **NÃO CONFERIDO** vem só de resultado de busca. Ninguém foi contatado.

| Opção | O que oferece | Atende empresa? | Custo | Situação |
|---|---|---|---|---|
| **ANPD: Guia de segurança da informação para agentes de pequeno porte** — https://www.gov.br/anpd/pt-br/centrais-de-conteudo/materiais-educativos-e-publicacoes/guia-orientativo-sobre-seguranca-da-informacao-para-agentes-de-tratamento-de-pequeno-porte | Medidas de segurança proporcionais | Sim | Grátis | **CONFERIDO** |
| **ANPD: Checklist de segurança para pequeno porte** (6 páginas) — https://www.gov.br/anpd/pt-br/centrais-de-conteudo/checklist-vf.pdf | Lista para marcar | Sim | Grátis | **CONFERIDO** (lido) |
| **ANPD: Modelo de registro das operações de tratamento (ROPA) para pequeno porte** — https://www.gov.br/anpd/pt-br/centrais-de-conteudo/modelo_de_ropa_para_atpp.pdf e planilha https://www.gov.br/anpd/pt-br/centrais-de-conteudo/modelo_de_ropa_para_atpp-3.xlsx | Registro de quais dados, para quê, por quanto tempo | Sim | Grátis | **CONFERIDO** |
| **ANPD: outros guias** (cookies, legítimo interesse, agentes e encarregado, transparência) — https://www.gov.br/anpd/pt-br/centrais-de-conteudo/materiais-educativos-e-publicacoes | Orientação oficial | Sim | Grátis | **CONFERIDO** |
| **Governo Digital: Guia e Modelo de Aviso de Privacidade v1.0 (17/06/2026)** — https://www.gov.br/governodigital/pt-br/privacidade-e-seguranca/ppsi-2.0/arquivos/guia-para-elaboracao-de-avisos-de-privacidade-v1-0-17062026.pdf e https://www.gov.br/governodigital/pt-br/privacidade-e-seguranca/ppsi-2.0/arquivos/modelo-de-aviso-de-privacidade-v1-0-17062026.pdf | Estrutura oficial de política de privacidade (feita para órgãos públicos; serve de roteiro, não de texto) | — | Grátis | **CONFERIDO** |
| Acordo de Cooperação nº 1/2026 ANPD–Sebrae — https://www.gov.br/anpd/pt-br/acesso-a-informacao/convenios-e-transferencias/repasses-e-transferencias-de-recursos-financeiros/acordo-de-cooperacao-no-01_2026_anpd-e-sebrae.pdf | Materiais e ações educativas de LGPD para pequenos negócios (sinal de material a caminho, não atendimento) | — | — | **CONFERIDO** |
| Sebrae: consultoria do Guia do MEI / Sebraetec; cartilha "LGPD para Agentes de Pequeno Porte" (OAB-PE, no site do Sebrae-PE) | Único caminho de **atendimento humano** barato encontrado | Sim | Grátis ou subsidiado | NÃO CONFERIDO (bloqueado) |
| Núcleos de Prática Jurídica (ex.: UFJF, UFU) | Atendem pessoa física de baixa renda e entidades sem fins lucrativos | Na prática, **não** atendem empresa com fins lucrativos | Grátis | NÃO CONFERIDO |
| Clínicas universitárias para startups; OAB/ESA; Instituto Pro Bono | Nenhum programa encontrado para empresa com fins lucrativos | Não (pro bono é para quem não tem recursos e para entidades sem fins lucrativos) | — | NÃO CONFERIDO |
| InovAtiva Brasil (MDIC, com Sebrae) | Mentorias para startups selecionadas; não achei mentoria jurídica citada | Sim, com seleção | Grátis | NÃO CONFERIDO (bloqueado) |
| Tabelas de honorários da OAB (referência de custo) | Valor mínimo de contrato e parecer | — | — | NÃO CONFERIDO (sites bloqueados; nenhum valor entra aqui sem conferir) |
| DPA da Cloudflare e da Brevo (cláusulas-padrão da Res. 19/2024) | Saber se a política pode dizer "com as garantias exigidas" | — | — | NÃO CONFERIDO (sites bloqueados). Pela página da ANPD (conferida: https://www.gov.br/anpd/pt-br/assuntos/assuntos-internacionais/transferencia-internacional-de-dados), cláusulas estrangeiras só valem se a ANPD as reconhecer como equivalentes. **Reforça a ação 3:** tirar a frase até conferir |

**Recomendação:** (1) Operações faz o registro das operações de tratamento com o modelo da ANPD e passa o checklist de segurança com o Head de Produto. É grátis e serve de base para qualquer revisão futura. (2) Reescrever a política seguindo a estrutura do Governo Digital, só com fatos (pedido #10). (3) CEO: no Sebrae do estado, perguntar por orientação jurídica ou Sebraetec para LGPD e Termos de Uso. É o único caminho humano barato. (4) Se o CEO quiser conferir os DPAs, liberar www.cloudflare.com e www.brevo.com na rede.

## 5. Pedidos ao CEO (pela Sala)
1. **Sim para as ações 2 e 3** (política: completar com fatos e trocar a frase das garantias). Texto pronto em até 2 dias úteis depois do sim.
2. **Decidir a ação 4** (guardar IP por 6 meses, Marco Civil art. 15).
3. Se quiser, olhar o Sebrae do seu estado: é o único caminho gratuito que precisa de uma pessoa (cadastro com CNPJ).
