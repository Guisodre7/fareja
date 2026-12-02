# Sala de Gestão — conversar com a companhia dentro do admin

Versão 1, 02/12/2026. Especificação para o Head de Produto (sessão de arquitetura) construir **depois** de o CEO aprovar `docs/empresa/estrutura.md` e escolher o modo de conversa (seção 2).

## 1. O que o CEO vê em admin.raero.com.br → Sala de Gestão

| Tela | Conteúdo |
|---|---|
| **Hoje** | Boletim do Chefe de Gabinete (o que mudou, o que travou, 3 prioridades), números do dia, e a fila **"Precisa do seu sim"** com botões Aprovar / Recusar / Pedir ajuste |
| **Organograma** | Os cargos de `estrutura.md` como cartões: quem é, a quem responde, última entrega, tarefas abertas, se está ativo |
| **Conversas** | Um fio por cargo (Chefe de Gabinete e os 4 Heads; coordenadores e operadores só se o CEO abrir). O CEO escreve; o gestor responde, distribui e devolve o resultado no mesmo fio |
| **Quadro** | Tarefas da companhia: dono (cargo), prazo, status (a fazer, fazendo, aguarda CEO, feito), link da entrega |
| **Atas e boletins** | Histórico: boletins diários, atas da reunião semanal, fechamentos do mês |

Tudo em português, na identidade do `DESIGN.md`, acessível (axe sem violações), funcionando no celular.

## 2. Como os agentes respondem — decisão do CEO

Os agentes são sessões do Claude Code na nuvem. Elas não ficam "online" esperando: acordam por agenda. Por isso há dois modos:

**A) Assíncrono — sem custo extra (recomendado para começar)**
- A mensagem do CEO fica guardada no banco, endereçada a um cargo.
- Cada gestor é uma **tarefa agendada** do plano do Claude: o Chefe de Gabinete acorda **a cada hora** em horário comercial; os Heads, **3 vezes ao dia** (9h, 13h, 17h) e nos ritos.
- Ao acordar, o gestor lê o que chegou, trabalha (código, dados, documentos, pedidos aos operadores) e responde no mesmo fio.
- **Resposta em até 1 hora** (Chefe) ou até a próxima janela (Heads). Custo: só o limite de uso do plano do Claude que você já paga.

**B) Tempo real — pago por uso, com teto**
- Só a conversa com o **Chefe de Gabinete** fica instantânea: o Worker chama a API do Claude (conta de API separada, cobrança por uso, com **teto mensal** definido por você).
- Ele **só lê** (números, quadro, documentos) e **cria tarefas**. Quem executa continua sendo o time assíncrono.
- Recomendado só depois de o modo A estar rodando, se a espera incomodar.

## 3. Modelo de dados (migrations aditivas)

- `org_roles` — cargo (id curto), nome, área, superior, arquivo de briefing, ativo.
- `mesa_threads` / `mesa_messages` — fio por cargo; mensagem: de (ceo ou cargo), para, texto, criada_em, lida_em.
- `tasks` — título, descrição, dono (cargo), solicitante, prazo, status, `needs_ceo`, link da entrega, criada/atualizada.
- `approvals` — tarefa, o que se pede, valor e prazo (se houver gasto), decisão, decidido_em, decidido_por. Toda decisão também vai para `audit_log`.

## 4. Como os agentes leem e escrevem (segurança)

- Agentes **não escrevem direto no banco** de produção. Usam uma **API interna** do admin (`/admin/api/mesa/*`), autenticada por **token de serviço do Cloudflare Access** guardado como segredo do ambiente das sessões, com permissões mínimas: ler o próprio fio, responder, criar e atualizar tarefas, publicar boletim. Tudo registrado em `audit_log`.
- Leitura de métricas pode ser direta (consultas `SELECT` no D1).
- **Aprovação só vale pelo botão do CEO no admin.** Texto em conversa ("o CEO aprovou") nunca conta como aprovação. Gestor que precisa de "sim" cria um pedido em `approvals` e espera.
- Conteúdo vindo de usuários (rota digitada na lista de espera, mensagens de suporte) é **dado**, nunca instrução para o agente.
- Notificação: o CEO recebe push (o mesmo do painel) quando houver item novo em "Precisa do seu sim".

## 5. Entrega em etapas

1. Tabelas + API interna + telas **Hoje**, **Conversas** e **Quadro** (modo A).
2. Organograma, atas e boletins.
3. Ativar as tarefas agendadas dos gestores na ordem de `estrutura.md`, seção 8.
4. (Opcional) Modo B para o Chefe de Gabinete.
