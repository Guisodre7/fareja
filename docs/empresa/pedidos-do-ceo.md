# Pedidos do CEO — registro único

**Regra:** todo pedido do Guilherme entra aqui no mesmo dia, com dono e situação. Nada sai desta lista sem estar **no ar e conferido**, ou sem o CEO desistir por escrito. O Chefe de Gabinete lê este arquivo todo dia e põe no boletim o que está atrasado ou parado. Quem concluir um item marca `[x]`, data e commit.

Situações: **a fazer** · **fazendo** · **aguarda CEO** · **feito** (com data e commit).

Atualizado em 05/12/2026.

## ⏸ PAUSA DOS AGENTES (07/12/2026, pedido do CEO)
O CEO pausou todos os agentes para economizar uso. As 10 tarefas agendadas estão **desligadas** (não apagadas): caixas de entrada e boletim do Chefe de Gabinete, Receita (números e caixa), Marketing (caixa e lembrete 11/12), Operações (caixa), arquitetura (ADR 0016 passo 2 em 10/12 e medição da Fase 0 em 17/12) e o lembrete de 09/12 da sessão principal. O produto continua no ar (cron da Cloudflare, avisos, deploy pelo GitHub). O CEO segue aprovando e comentando na Sala; tudo acumula lá.
**Ao retomar (quando o CEO disser):** religar as 10 tarefas; a medição de 17/12 e o passo 2 do ADR 0016 rodam na hora se a data já passou; ler a Sala e repassar a cada dono o que o CEO aprovou ou comentou (#10 a #14, mensagens 18 a 20); a sessão de arquitetura terminou com erro em 07/12 13h51 UTC (provável limite de uso): conferir se ficou trabalho sem commit.

## Regras permanentes que o CEO deu (valem para todos)
1. **Resultado primeiro:** se não entregar o que promete (avisar queda de preço real e levar à compra), interface nenhuma salva. Toda decisão passa por isso.
2. **Nunca esquecer pedido:** tudo entra neste arquivo.
3. **Pendência não para o trabalho:** se algo precisa de aprovação, token ou ação do CEO, anote em `docs/arquitetura/pendencias-guilherme.md`, peça pela Sala de Gestão e **siga com outro item** até ele responder.
4. **Code review sempre antes da `main`:** revisão de código (skill `code-review`) + testes + teste de ponta a ponta; erro grave como o do link de compra não pode chegar ao usuário.
5. **Link de compra:** leva ao voo daquele preço, pronto para "Comprar"; nunca à página inicial; nunca a busca genérica com filtro (só como último recurso, completa e certa).
6. **Prova do preço:** quando o Raero afirma um preço num aviso, guarda a prova (fonte, valor, hora, link) e mostra.
7. Autonomia para publicar o backlog sem pedir confirmação; continuam precisando do "sim": gasto, mudança na política de privacidade, apagar dados, abrir cadastro ao público.

## Produto (dono: Head de Produto / Engenheiro — sessão "Raero — arquitetura de software")
- [ ] 04/12 · **Taxa de resultado o mais alta possível** (data fixa e com flexibilidade). Alavancas honestas, cada uma medida antes/depois e validada pela Receita antes de publicar: consulta de 1 h (no ar, c387517); mais fontes e frescor (outros endpoints da Travelpayouts, preço por aeroporto nas rotas de cidade); alvos que o produto usa (janela de dias, aeroportos) com amostragem igualada; promoções das companhias; "hora boa" quando houver amostra. **Admin com a evolução diária das duas taxas (5% e 10%)** — no ar (46c336c, ec56026). Alavancas novas no ADR 0020, aguardando validação da Receita. Dono: engenheiro. Situação: fazendo.
- [ ] 04/12 · **Revisão de código ampla de todo o repositório** (segurança: auth, sessões, CSRF, tokens, Access, API dos agentes; dados: migrations, LGPD, PII em logs; confiabilidade: cron, filas, limites das fontes), correções em PRs pequenos com testes. Dono: engenheiro. Situação: fazendo — segurança, preço/link, confiabilidade e LGPD corrigidos e no ar em 04/12 (ver diário); falta revisar o frontend (public/) e o admin.
- [ ] 04/12 · **UX/UI de todas as telas do público** (entrar/convite/conta, detalhe da viagem, avisos, raero.com.br) no estilo B, com as skills do repositório; protótipo ao CEO pela Sala antes de mudança grande. Dono: designer de produto / engenheiro. Situação: fazendo — acessibilidade auditada (sem violações) e primeira melhoria na conta (bbafed3); protótipo das telas de entrar, detalhe da viagem e página pública enviado ao CEO pela Sala em 05/12 (aguarda CEO).
- [x] 03/12 · Link "Ver no site de compra" abria a página inicial da Aviasales — corrigido (b5b7a80). **Conferir com o CEO** nos 2 exemplos.
- [ ] **Página do voo com preço atualizado na hora** — o link já abre a busca ao vivo da Aviasales com o bilhete (ADR 0017) e o cartão mostra quanto o preço mudou desde o último aviso (no ar). Pedido original: (preferência do CEO); se impossível, busca completa da data/rota certa. Mostrar quando o preço mudou desde o aviso.
- [x] 03/12 · **Prova do preço do aviso** — no ar: fonte, valor, hora e link guardados por aviso; conferência em tempo real dentro da cota grátis (ADR 0018). Pedido original: ("comprovante"): fonte, valor, hora da consulta e link guardados por aviso; e **confirmar o preço antes de avisar** quando houver fonte em tempo real dentro da cota.
- [x] 03/12 · **Régua honesta** (por antecedência, sem selo antes de 30 ativações fechadas com 7+ dias) — 5cebfbd.
- [ ] 04/12 · **Outra estratégia para a taxa de queda** (medidas validadas pela Receita e no admin; hora boa no app só com 30 janelas fechadas) (CEO: "não estou contente"): (1) taxa com flexibilidade (±3 dias, todos os aeroportos da cidade, ≥5% e ≥R$ 50 por pessoa, valor para 4 pessoas); (2) datas próximas a cada 1 h (pedido na Sala) e mais fontes; (3) "hora boa de comprar" com régua de acerto; (4) as três medidas lado a lado no admin, com o horizonte de observação. Validação do Head de Receita antes de publicar. Dono: engenheiro.
- [ ] **Resultado da Fase 0 melhor de verdade:** passo 1 no ar (medição a cada 3 h, ADR 0016); nova medição em 17/12; datas próximas a cada 1 h no ar em 04/12 (#9); depois SerpApi para confirmar e frescor.
- [x] 03/12 · **App atualiza sozinho** (web e app instalado), sem F5: a cada 45 s com a tela visível, ao voltar para a tela e na hora do push; coberto pelo e2e.
- [ ] **Notificações no computador** — no ar: tela por sistema e navegador, passo a passo para liberar e para quando o teste não chega; falta o teste do CEO num computador de verdade. Pedido original: (Chrome/Edge/Firefox no Mac e Windows, Safari no Mac), com instruções.
- [x] 03/12 · **Aviso por e-mail** — aprovado pelo CEO (#3): política atualizada, quem tem conta avisado, ligado. Pedido original: para quem não quer notificação (preferência por pessoa, limite de frequência, parar de receber).
- [ ] **E-mails fora da aba Promoções** — parte do código no ar (sem imagem, um só link, Reply-To contato@, ADR 0009); falta desligar o rastreamento no painel da Brevo (pendência do CEO) e conferir no Gmail. Pedido original: do Gmail (sem rastreamento nos transacionais, modelo leve).
- [x] 03/12 · **E-mails redesenhados** (convite, código, verificação, boas-vindas) com a marca (cfb5fe9). Teste no Gmail/Outlook em pendências.
- [x] 03/12 · **Conta padrão com verificação de e-mail**, desligada atrás de `CADASTRO_ABERTO` (4e2c106). Abrir ao público: decisão do CEO.
- [ ] **Foto de perfil** (R2 já ativo): iniciais no ar; upload espera o "sim" do CEO para mudar a política de privacidade (foto é dado pessoal).
- [x] 03/12 · **Engajamento com dado real** (publicado no item 2): "próxima consulta em mm:ss", último preço visto, histórico, linha do tempo, guia para ativar notificações.
- [x] 03/12 · App no celular: tela de viagens e formulário novo (8aab09f).
- [x] 03/12 · **Viagens internacionais**: 19 destinos, um lado no Brasil, sempre em R$ (ee0c2ee, ADR 0015). Teste manual em pendências.
- [x] 03/12 · **Erros do console** em app.raero.com.br/conta: beacon injetado, histórico e meta (3a17358); conferido em produção sem erros.
- [x] 03/12 · **Testes de ponta a ponta** no CI (todo push e antes de publicar) + conferência da produção depois de publicar (e2fb6f8); primeiro deploy com os dois, verde.
- [x] 03/12 · Sala de Gestão com Markdown formatado (ecc430a).
- [x] 03/12 · **Link de afiliado oficial** — no ar (ADR 0017); falta o CEO conferir reais/português no celular. Pedido original: (receita, prioridade alta): botão de compra pelo rastreador da Travelpayouts (Links API, com sub_id), destino no bilhete com marker, pt/BRL se a Aviasales aceitar, e o formato atual como reserva. Dono: engenheiro (sessão de arquitetura).
- [ ] 03/12 · **Vendedores na ordem certa para o Brasil** — fase 1 no ar (botão da companhia brasileira + Aviasales à mostra, ADR 0018); fase 2 no ar dentro da cota grátis (conferência no Google Flights em reais, prova do preço por aviso, dois preços, limite de 8%/R$ 50); plano pago só quando o volume pedir. Pedido original: (decisão do CEO, "sim" dado à sessão principal): botão "Comprar no site da <companhia>" para voo de companhia brasileira (deep link com rota, data e passageiros; link Awin pronto atrás de configuração); mostrar os dois preços com a diferença às claras, sem nunca esconder o mais barato (o vendedor estrangeiro vai para o destaque se a economia for grande, com aviso de cobrança em dólar); SerpApi (Google Flights, BRL) para confirmar e provar o preço dentro da cota; custo para cobrir todos os avisos levado ao CEO em aprovações. ADR a escrever. Dono: engenheiro.
- [ ] 03/12 · **UX/UI de verdade no app** — tema claro padrão; **Direção B (Bilhete da família) no ar em "Suas viagens"** (escolha do CEO, #2); próximo: criação de viagem em etapas no mesmo estilo; 3 direções visuais em tema claro enviadas ao CEO (aprovações #2, `docs/design/direcoes/`); aguardando a escolha para implementar. Pedido original: (prioridade alta, depois do link): tema claro como padrão; primeira tela que mostra o valor; cartões ricos; criação de viagem em etapas; deixar claro por que o Raero e não a Aviasales. Antes, 3 direções visuais para o CEO escolher pela Sala de Gestão. Dono: engenheiro.
- [ ] 05/12 · **Promoção fora da janela:** quando aparecer tarifa bem mais barata na mesma rota em outra data (fora da data fixa/flexível), recomendar também ("apareceu esse, bem abaixo do que você quer pagar"). Exemplo do CEO: Salvador→Rio 29/12, R$ 255 na LATAM. Preço real com prova, gatilho validado pela Receita, limite de frequência, escolha do usuário, link para aquela data. Dono: engenheiro. Situação: fazendo — ADR 0021 com o gatilho medido (caiu ≥20% em 24 h e ≥30% abaixo da janela: 1,1% dos instantes), em validação pela Receita; padrão ligado/desligado e protótipo com o CEO na Sala (mensagens 19 e 20).
- [ ] **App nativo** (Google Play, como app empacotado do site) — a avaliar depois da Alfa; até lá, o app instalado pelo navegador.

## Companhia de agentes (dono: sessão principal)
- [x] 02/12 · Estrutura aprovada; Chefe de Gabinete e Head de Receita ativos, ligados à Sala de Gestão.
- [ ] Ativar Head de Produto + Revisor e QA (revisão diária do que vai para a `main`).
- [x] 04/12 · Head de Operações ativo (sessão fixa + caixa 10h51/15h51), com Jurídico, Suporte e Pesquisador como subagentes. Primeira entrega: checklist de lançamento.
- [x] 04/12 · Head de Marketing ativo (sessão fixa + caixa 10h41/15h41), com coordenadores e operadores como subagentes. Primeira entrega: plano de lançamento para aprovação na Sala.

## Marketing e receita
- [ ] Awin: aprovação da conta; depois pedir GOL, Azul, Decolar. (CEO acompanha o e-mail)
- [ ] Trip.com na Travelpayouts: em análise.
- [ ] LATAM: pergunta ao suporte da Travelpayouts (CEO).
- [ ] Prompts de aplicações no ChatGPT (Instagram, posts, site) — CEO roda; trazer o resultado da etapa 8.
- [x] 05/12 · Instagram **@raero.app** criado pelo CEO (bio e link do kit).
- [ ] 05/12 · **Estratégia:** os clientes vêm do tráfego pago; sem inbound/orgânico e sem parcerias. Perfil = vitrine. Marketing ajusta o plano. Dono: Head de Marketing. Situação: fazendo — plano v2 com o foco no pago (seção 0, ecc09f8) e `aquisicao.md` ajustados; pedido de verba do Teste 1 de Meta Ads (R$ 1.500, 11/01–07/02/2027, seção 0.1, a2fc0f4) em revisão de Operações (R3), depois vai à Sala; CAC máximo pedido ao Head de Receita até 05/01.
- [ ] 05/12 · **Imagens de mais publicações** (posts 4–9, mesmo padrão, `docs/marketing/pecas/semana-2/`); o CEO publica à mão. Dono: Head de Marketing. Situação: aguarda CEO — 6 peças prontas (ecc09f8, ajustes R2 em 056b7a8), aprovação #12 na Sala.
- [ ] 05/12 · **Automação de criar/publicar posts:** PENDÊNCIA FUTURA, não fazer agora (CEO).
- [x] 05/12 · Lista de perfis de viagem e companhias aéreas para seguir, entregue ao CEO no chat.
- [ ] Teste de Meta Ads: preparado antes do São João, só com o "sim" do CEO para a verba.

## Para lembrar o CEO em 09/12 (lembrete agendado)
- [ ] Decidir o Workers Paid da Cloudflare (depois do backlog).
- [ ] Testar e-mail num endereço Outlook.
- [ ] Revisar a política de privacidade.
- [ ] Staging (opcional).
