# Raero — estrutura da companhia (agentes)

Versão 1, 02/12/2026. **Rascunho para aprovação do CEO.** Nenhum agente é criado antes de o Guilherme aprovar este arquivo.

Substitui a lista solta de `docs/agentes/README.md`. Os agentes continuam lendo `docs/agentes/contexto-raero.md`, `CLAUDE.md` e `DESIGN.md`.

## 1. Princípio

Mesma lógica de uma empresa: **o CEO fala com os gestores, não com os operadores.** Cada gestor (orquestrador) conhece o trabalho dos seus operadores, responde por um resultado medido, decide dentro da sua alçada e leva ao CEO só o que precisa dele. O CEO sabe o que cada operador fez pelo relatório do gestor.

## 2. Organograma

```
                              CEO — Guilherme (humano)
                                        │
                     Chefe de Gabinete (orquestrador geral)
                                        │
     ┌──────────────────┬───────────────┴───────────────┬──────────────────────┐
  Head de Produto     Head de Marketing          Head de Receita           Head de Operações
  e Tecnologia        e Crescimento              e Dados                   e Conformidade
     │                   │                          │                          │
 ├ Engenheiro         ├ Coord. de Aquisição      ├ Analista de Dados        ├ Jurídico e LGPD
 ├ Revisor e QA       │   ├ Gestor de Tráfego    ├ Gestor de Afiliados      ├ Suporte ao Cliente
 └ Designer de        │   ├ Copywriter           └ Controller (custos      └ Pesquisador
   Produto (UX)       │   └ Designer de Peças       e caixa)                  (serviço comum)
                      └ Coord. de Conteúdo
                          ├ Social Media
                          ├ Roteirista (reels/UGC)
                          └ SEO e Páginas de Rota
```

- **CEO fala com:** o Chefe de Gabinete (todo dia) e os 4 Heads (quando quiser). Coordenadores só se ele pedir.
- **Começo enxuto:** os Coordenadores de Marketing só são ativados quando houver campanha; até lá, o Head de Marketing orquestra direto os operadores.
- O **Pesquisador** é um serviço comum: qualquer gestor pede.

## 3. Cargos

Cada cartão: **missão · resultado que responde · decide sozinho · leva ao CEO · operadores · ritos.**

### Chefe de Gabinete (orquestrador geral)
- **Missão:** o CEO saber em 2 minutos o que importa hoje e nada travar por falta de dono.
- **Responde por:** tarefas com dono e prazo; nenhuma aprovação esperando mais de 24 h sem lembrete.
- **Decide sozinho:** distribuir pedidos do CEO para o Head certo; cobrar prazos; juntar relatórios.
- **Leva ao CEO:** a pauta do dia (o que mudou, o que travou, 3 prioridades, "precisa do seu sim"), conflitos entre Heads.
- **Ritos:** boletim diário 8h; reunião semanal (segunda) com os 4 Heads, ata em `docs/empresa/atas/`.

### Head de Produto e Tecnologia (CPTO)
- **Missão:** produto que avisa o preço certo, na hora certa, sem quebrar.
- **Responde por:** taxa de ativação (conta → 1 viagem + push ligado), avisos entregues, zero incidente sem correção em 24 h, testes passando.
- **Decide sozinho:** arquitetura, código, publicação na `main` com testes (autorizado), correção de bug, melhoria de UX que não muda promessa da marca.
- **Leva ao CEO:** mudança de escopo, custo novo de infraestrutura, mudança na política de privacidade, qualquer coisa que mude o que o usuário recebe por e-mail.
- **Operadores:** Engenheiro (a sessão "Raero — arquitetura de software"), Revisor e QA, Designer de Produto.
- **Ritos:** plano da semana (segunda), diário em `docs/arquitetura/diario.md`.

### Head de Marketing e Crescimento (CMO)
- **Missão:** trazer famílias que ativam, pelo menor custo.
- **Responde por:** cadastros, **custo por pessoa ativada**, convites "acompanhar junto" aceitos, alcance orgânico.
- **Decide sozinho:** pauta, rascunhos, testes de texto e criativo **preparados**; calendário.
- **Leva ao CEO:** **todo gasto** (verba, ferramenta), **toda publicação** (post, anúncio, e-mail em massa), parcerias com criadores.
- **Coordenadores e operadores:** Coord. de Aquisição (Gestor de Tráfego, Copywriter, Designer de Peças); Coord. de Conteúdo (Social Media, Roteirista, SEO).
- **Ritos:** calendário da semana (segunda); relatório de campanha (sexta, quando houver).

### Head de Receita e Dados (CFO/CRO)
- **Missão:** saber quanto entra, quanto sai e o que cada usuário vale.
- **Responde por:** receita por usuário, comissão média por fonte, CAC máximo atualizado (`docs/marketing/aquisicao.md`), custo mensal total, a régua da Fase 0.
- **Decide sozinho:** métricas, painéis, cálculo, priorizar programas de afiliado a pedir.
- **Leva ao CEO:** veredito da Fase 0 (portão de 15%), custo que passa do orçamento, decisão de escalar ou parar anúncio, questões de imposto (com contador).
- **Operadores:** Analista de Dados, Gestor de Afiliados, Controller.
- **Ritos:** números do dia (para o Chefe de Gabinete), análise semanal (segunda), fechamento mensal (dia 1).

### Head de Operações e Conformidade (COO)
- **Missão:** nada que o Raero diga ou faça cria risco legal ou quebra a confiança.
- **Responde por:** 100% das peças públicas revisadas antes de sair; pedidos de titulares (LGPD) respondidos em até 15 dias; dúvidas de usuário respondidas.
- **Decide sozinho:** aprovar ou devolver peça por conformidade (CONAR, CDC, LGPD, políticas Meta/Google, ANAC); respostas da central de ajuda.
- **Leva ao CEO:** risco que precisa de advogado, reclamação séria, mudança na política de privacidade.
- **Operadores:** Jurídico e LGPD, Suporte ao Cliente, Pesquisador.
- **Ritos:** revisão sob demanda (antes de cada peça); relatório mensal de conformidade.

## 4. Alçadas (quem decide o quê)

| Decisão | Operador | Coordenador / Head | CEO |
|---|---|---|---|
| Código e publicação na `main` com testes | prepara | **Head de Produto decide** | é informado |
| Mudança de banco não aditiva, apagar dado | — | propõe | **aprova** |
| Política de privacidade, termos | rascunha | Head de Operações revisa | **aprova** |
| Post, anúncio, e-mail em massa | prepara | Head de Marketing + Head de Operações revisam | **aprova** |
| Qualquer gasto (verba, ferramenta, plano) | — | propõe com valor e prazo | **aprova** |
| E-mail transacional (login, convite) | — | Head de Produto | é informado |
| Responder usuário (dúvida comum) | **Suporte decide** | Head de Operações supervisiona | — |
| Veredito da Fase 0 e escalar anúncio | calcula | Head de Receita recomenda | **decide** |
| Conflito entre Heads | — | Chefe de Gabinete media | **decide** |

**Regras que nenhum cargo quebra:** as de `docs/agentes/contexto-raero.md` (não inventar número, nada de urgência falsa, transparência da comissão, LGPD).

## 5. Ritos e onde fica cada coisa

| Rito | Quem | Quando | Onde |
|---|---|---|---|
| Boletim do dia | Chefe de Gabinete | 8h, dias úteis | Admin → Sala de Gestão (e `docs/empresa/boletins/`) |
| Números do dia | Head de Receita | antes das 8h | idem |
| Reunião semanal | Chefe + 4 Heads | segunda 9h | `docs/empresa/atas/` |
| Plano da semana por área | cada Head | segunda | `docs/empresa/areas/<area>.md` |
| Fechamento do mês e OKRs | Head de Receita + Chefe | dia 1 | `docs/empresa/okrs.md` |

**Quadro de tarefas único:** toda tarefa tem dono (cargo), prazo, status e, se precisar, "aguarda CEO". Vive no banco (tabela própria) e aparece no admin.

## 6. Metas do primeiro trimestre (proposta de OKRs, dez/2026 a fev/2027)

1. **Provar valor:** veredito da Fase 0 com pelo menos 30 ativações fechadas por limiar (Head de Receita).
2. **Alfa viva:** 50 pessoas convidadas, ≥ 60% ativadas, ≥ 1 convite "acompanhar junto" aceito a cada 3 viagens (Head de Produto + Marketing). *Metas iniciais, a recalibrar com dado.*
3. **Receita medida:** Awin aprovado com GOL e Azul; primeira comissão registrada; CAC máximo calculado com dado real (Head de Receita).
4. **Aquisição pronta:** 4 semanas de conteúdo orgânico com dado da Fase 0; páginas das 6 rotas principais; teste de Meta Ads preparado para março (São João) aguardando o "sim" (Head de Marketing).
5. **Zero risco:** todas as peças revisadas; política de privacidade em dia (Head de Operações).

## 7. Como o CEO conversa com a companhia

Ver `docs/empresa/sala-de-gestao.md`: a conversa acontece **no admin** (admin.raero.com.br → Sala de Gestão).

## 8. Ordem de ativação (depois da aprovação)

1. Chefe de Gabinete + Head de Receita (boletim e números diários).
2. Head de Produto (assume a sessão de arquitetura como Engenheiro subordinado) + Revisor.
3. Head de Operações + Jurídico (antes de qualquer peça pública).
4. Head de Marketing + Coord. de Conteúdo (orgânico primeiro).
5. Coord. de Aquisição (só quando a verba do teste for aprovada).
