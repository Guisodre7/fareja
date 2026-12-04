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

## 4. Apoio gratuito ou barato

| Opção | O que oferece | Situação |
|---|---|---|
| **Guias da ANPD** (gratuitos), na página oficial de materiais (https://www.gov.br/anpd/pt-br/centrais-de-conteudo/materiais-educativos-e-publicacoes): "Guia orientativo sobre segurança da informação para agentes de tratamento de pequeno porte", "Guia orientativo para definições dos agentes de tratamento e do encarregado", "Guia orientativo de cookies e proteção de dados pessoais", "Guia de legítimo interesse", "Guia da atuação do encarregado" | Checklists oficiais de segurança, papéis, cookies e bases legais | **CONFERIDO** (os guias estão listados na página oficial em 04/12/2026; o conteúdo ainda não foi lido) |
| Sebrae: orientação jurídica, consultoria subsidiada (Sebraetec) e materiais de LGPD para pequenos negócios | Possível orientação gratuita ou barata | **NÃO CONFERIDO:** a rede desta sessão bloqueia sebrae.com.br. O CEO pode olhar em sebrae.com.br ou no Sebrae do estado |
| Núcleos de Prática Jurídica de faculdades de Direito; clínicas universitárias de direito digital | Em geral atendem pessoa física de baixa renda; algumas clínicas atendem projetos de inovação | **NÃO CONFERIDO** (a pesquisa parou por limite de uso; retomo depois das 13h UTC) |
| OAB/ESA, comissões de startups ou proteção de dados; programas como InovAtiva; Instituto Pro Bono | Mentoria ou orientação; pro bono costuma excluir empresa com fins lucrativos | **NÃO CONFERIDO** (idem) |
| Tabela de honorários da OAB (referência de custo) | Valor mínimo de referência para contrato e parecer | **NÃO CONFERIDO:** os sites da OAB estão bloqueados na rede |

Nenhuma dessas opções foi contatada: contato com terceiros é do CEO.

## 5. Pedidos ao CEO (pela Sala)
1. **Sim para as ações 2 e 3** (política: completar com fatos e trocar a frase das garantias). Texto pronto em até 2 dias úteis depois do sim.
2. **Decidir a ação 4** (guardar IP por 6 meses, Marco Civil art. 15).
3. Se quiser, olhar o Sebrae do seu estado: é o único caminho gratuito que precisa de uma pessoa (cadastro com CNPJ).
