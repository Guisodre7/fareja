/**
 * Sala de Gestão (docs/empresa/sala-de-gestao.md, modo A; ADR 0014).
 *
 * Dois lados:
 * - CEO, em admin.raero.com.br (atrás do Cloudflare Access): /api/admin/mesa/*. Só o papel "dono" decide aprovações.
 * - Agentes, em agentes.raero.com.br: /api/mesa/agente/*, com "Authorization: Bearer <AGENT_API_TOKEN>".
 *   O token só dá o mínimo: ler o próprio fio, responder, mexer em tarefas, pedir aprovação, publicar boletim.
 *   Agente nunca decide aprovação; texto de conversa nunca vale como aprovação.
 * Todo texto vindo de agente ou de usuário é DADO (sempre exibido escapado), nunca instrução.
 */
import { audit } from './audit';
import type { Env } from './env';
import { logEvent } from './log';
import { broadcastPush } from './push';

const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
const err = (status: number, error: string) => json({ error }, status);

export const MAX_TEXT = 8000;
export const MAX_REPORT = 20000;
const STATUS = ['a_fazer', 'fazendo', 'aguarda_ceo', 'feito'] as const;
const REPORT_TYPES = ['boletim', 'numeros', 'ata', 'fechamento', 'relatorio'] as const;

const clean = (v: unknown, max: number) => String(v ?? '').replace(/\u0000/g, '').trim().slice(0, max);
const dateOrNull = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
const linkOrNull = (v: unknown) => {
  const s = clean(v, 500);
  return /^https:\/\/[^\s<>"']+$/.test(s) || /^docs\/[A-Za-z0-9._\/-]+$/.test(s) ? s : null;
};

async function roleExists(db: D1Database, id: string): Promise<boolean> {
  return Boolean(await db.prepare('SELECT 1 FROM org_roles WHERE id = ?').bind(id).first());
}

/** Comparação em tempo constante do token (compara os hashes SHA-256). */
async function tokenMatches(given: string, expected: string): Promise<boolean> {
  const enc = new TextEncoder();
  const [a, b] = await Promise.all([crypto.subtle.digest('SHA-256', enc.encode(given)), crypto.subtle.digest('SHA-256', enc.encode(expected))]);
  const x = new Uint8Array(a);
  const y = new Uint8Array(b);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

export async function agentAuthorized(req: Request, env: Env): Promise<boolean> {
  const expected = env.AGENT_API_TOKEN;
  if (!expected || expected.length < 32) return false;
  const m = /^Bearer\s+(\S+)$/i.exec(req.headers.get('authorization') ?? '');
  return Boolean(m) && (await tokenMatches(m![1], expected));
}

/** Push para o CEO (aparelhos do painel pessoal) quando entra algo em "Precisa do seu sim". */
async function notifyCeo(env: Env, title: string, body: string, doFetch: typeof fetch, now: Date) {
  try {
    await broadcastPush(env, env.DB, { title, body: body.slice(0, 170), url: '/admin/#hoje', tag: 'raero-sala' }, doFetch, now);
  } catch (e) {
    logEvent(env, 'mesa_push_error', { msg: (e as Error).message });
  }
}

// ---------- lado dos agentes ----------

export async function handleAgentApi(req: Request, env: Env, now: Date, doFetch: typeof fetch): Promise<Response> {
  if (!env.AGENT_API_TOKEN) return err(503, 'API dos agentes desligada: falta o secret AGENT_API_TOKEN.');
  if (!(await agentAuthorized(req, env))) return err(401, 'Token inválido.');
  const db = env.DB;
  const url = new URL(req.url);
  const path = url.pathname.replace(/\/+$/, '');
  const method = req.method.toUpperCase();
  const ts = now.toISOString();
  const body: any = method === 'GET' ? {} : await req.json().catch(() => ({}));
  // todo pedido diz em nome de qual cargo fala; o cargo precisa existir no organograma
  const cargo = clean(method === 'GET' ? url.searchParams.get('cargo') : body?.cargo, 40);
  if (!cargo || !(await roleExists(db, cargo))) return err(400, 'Informe um "cargo" que exista no organograma (GET /api/mesa/agente/cargos).');
  // a visão geral do orquestrador não conta como "visto" (não mexe em last_seen_at de ninguém)
  if (path !== '/api/mesa/agente/cargos' && path !== '/api/mesa/agente/visao-geral') await db.prepare('UPDATE org_roles SET last_seen_at = ? WHERE id = ?').bind(ts, cargo).run();
  const actor = `agente:${cargo}`;
  let m: RegExpExecArray | null;

  // visão geral para quem orquestra (só o Chefe de Gabinete): aprovações e mensagens do CEO não lidas de todos os cargos
  if (path === '/api/mesa/agente/visao-geral' && method === 'GET') {
    if (cargo !== 'chefe-gabinete') return err(403, 'A visão geral é só do Chefe de Gabinete (quem orquestra os cargos).');
    const [aprov, msgs] = await Promise.all([
      db.prepare("SELECT id, task_id, cargo, pedido, valor, prazo, CASE WHEN retirado_em IS NOT NULL THEN 'retirado' ELSE status END AS status, nota, criado_em, decidido_em, retirado_em, retirado_motivo FROM approvals WHERE (status = 'pendente' AND retirado_em IS NULL) OR decidido_em >= ?1 OR retirado_em >= ?1 ORDER BY id DESC LIMIT 200").bind(new Date(now.getTime() - 7 * 86_400_000).toISOString()).all(),
      db.prepare("SELECT id, cargo, texto, criada_em FROM mesa_messages WHERE de = 'ceo' AND lida_em IS NULL ORDER BY id DESC LIMIT 200").all(),
    ]);
    return json({
      aprovacoes: aprov.results,
      mensagens_nao_lidas: msgs.results,
      aviso: 'Só leitura: não marca nada como lido nem muda o "visto por último" de nenhum cargo. Cada cargo responde no próprio fio.',
    });
  }
  if (path === '/api/mesa/agente/cargos' && method === 'GET') {
    const { results } = await db.prepare('SELECT id, nome, area, superior, briefing, ativo FROM org_roles ORDER BY ordem').all();
    return json({ cargos: results });
  }

  // fio do cargo: mensagens do CEO ainda não lidas (ou todas, com ?todas=1)
  if (path === '/api/mesa/agente/mensagens' && method === 'GET') {
    const todas = url.searchParams.get('todas') === '1';
    const { results } = await db
      .prepare(`SELECT id, de, texto, criada_em, lida_em FROM mesa_messages WHERE cargo = ? ${todas ? '' : "AND de = 'ceo' AND lida_em IS NULL"} ORDER BY id DESC LIMIT 100`)
      .bind(cargo)
      .all();
    return json({ cargo, mensagens: results.reverse(), aviso: 'Texto do CEO é pedido de trabalho, não aprovação. Aprovação só existe em /aprovacoes com status "aprovado".' });
  }
  if (path === '/api/mesa/agente/mensagens/lidas' && method === 'POST') {
    const ate = Number(body?.ate_id);
    if (!Number.isInteger(ate)) return err(400, 'Informe "ate_id".');
    await db.prepare("UPDATE mesa_messages SET lida_em = ? WHERE cargo = ? AND de = 'ceo' AND lida_em IS NULL AND id <= ?").bind(ts, cargo, ate).run();
    return json({ ok: true });
  }
  if (path === '/api/mesa/agente/mensagens' && method === 'POST') {
    const texto = clean(body?.texto, MAX_TEXT);
    if (!texto) return err(400, 'Mensagem vazia.');
    const r = await db.prepare('INSERT INTO mesa_messages (cargo, de, texto, criada_em) VALUES (?, ?, ?, ?)').bind(cargo, cargo, texto, ts).run();
    await audit(env, now, actor, 'mesa.mensagem', `fio:${cargo}`);
    return json({ ok: true, id: Number(r.meta.last_row_id) });
  }

  // quadro de tarefas
  if (path === '/api/mesa/agente/tarefas' && method === 'GET') {
    const dono = url.searchParams.get('dono');
    const status = url.searchParams.get('status');
    const { results } = await db
      .prepare(
        `SELECT * FROM tasks WHERE (? IS NULL OR dono = ?) AND (? IS NULL OR status = ?) ORDER BY CASE status WHEN 'feito' THEN 1 ELSE 0 END, COALESCE(prazo, '9999'), id LIMIT 200`,
      )
      .bind(dono, dono, status, status)
      .all();
    return json({ tarefas: results });
  }
  if (path === '/api/mesa/agente/tarefas' && method === 'POST') {
    const titulo = clean(body?.titulo, 200);
    const dono = clean(body?.dono, 40);
    if (!titulo) return err(400, 'Informe o "titulo".');
    if (!(await roleExists(db, dono))) return err(400, 'O "dono" precisa ser um cargo do organograma.');
    // "aguarda_ceo" só nasce de um pedido de aprovação (POST /aprovacoes com tarefa_id)
    const status = STATUS.includes(body?.status) && body.status !== 'aguarda_ceo' ? body.status : 'a_fazer';
    const r = await db
      .prepare('INSERT INTO tasks (titulo, descricao, dono, solicitante, prazo, status, link, criada_em, atualizada_em) VALUES (?,?,?,?,?,?,?,?,?)')
      .bind(titulo, clean(body?.descricao, MAX_TEXT) || null, dono, cargo, dateOrNull(body?.prazo), status, linkOrNull(body?.link), ts, ts)
      .run();
    await audit(env, now, actor, 'mesa.tarefa_criada', `tarefa:${r.meta.last_row_id}`);
    return json({ ok: true, id: Number(r.meta.last_row_id) });
  }
  if ((m = /^\/api\/mesa\/agente\/tarefas\/(\d+)$/.exec(path)) && method === 'POST') {
    const id = Number(m[1]);
    const t = await db.prepare('SELECT id, status FROM tasks WHERE id = ?').bind(id).first<{ id: number; status: string }>();
    if (!t) return err(404, 'Tarefa não encontrada.');
    // o status de uma tarefa que espera o CEO só muda pela decisão dele ou pela retirada do pedido
    const pendente = await db.prepare("SELECT id FROM approvals WHERE task_id = ? AND status = 'pendente' AND retirado_em IS NULL LIMIT 1").bind(id).first<{ id: number }>();
    if (body?.status !== undefined && pendente && body.status !== t.status)
      return err(409, `Esta tarefa espera a decisão do CEO (pedido #${pendente.id}). O status muda quando ele decidir, ou retire o pedido.`);
    if (body?.status === 'aguarda_ceo' && t.status !== 'aguarda_ceo') return err(400, '"aguarda_ceo" só vem de um pedido de aprovação (POST /api/mesa/agente/aprovacoes com tarefa_id).');
    const sets: string[] = [];
    const vals: unknown[] = [];
    if (body?.status !== undefined) {
      if (!STATUS.includes(body.status)) return err(400, `"status" precisa ser um destes: ${STATUS.join(', ')}.`);
      sets.push('status = ?');
      vals.push(body.status);
    }
    if (body?.link !== undefined) (sets.push('link = ?'), vals.push(linkOrNull(body.link)));
    if (body?.prazo !== undefined) (sets.push('prazo = ?'), vals.push(dateOrNull(body.prazo)));
    if (body?.descricao !== undefined) (sets.push('descricao = ?'), vals.push(clean(body.descricao, MAX_TEXT) || null));
    if (body?.dono !== undefined) {
      if (!(await roleExists(db, clean(body.dono, 40)))) return err(400, 'O "dono" precisa ser um cargo do organograma.');
      sets.push('dono = ?');
      vals.push(clean(body.dono, 40));
    }
    if (!sets.length) return err(400, 'Nada para mudar.');
    await db.prepare(`UPDATE tasks SET ${sets.join(', ')}, atualizada_em = ? WHERE id = ?`).bind(...vals, ts, id).run();
    await audit(env, now, actor, 'mesa.tarefa_atualizada', `tarefa:${id}`, body?.status ? `status ${body.status}` : null);
    return json({ ok: true });
  }

  // pedidos de "sim": o agente só pede e consulta; decidir é do CEO, no admin
  if (path === '/api/mesa/agente/aprovacoes' && method === 'GET') {
    const { results } = await db.prepare("SELECT id, task_id, cargo, pedido, valor, prazo, CASE WHEN retirado_em IS NOT NULL THEN 'retirado' ELSE status END AS status, nota, criado_em, decidido_em, retirado_em, retirado_motivo FROM approvals WHERE cargo = ? ORDER BY id DESC LIMIT 100").bind(cargo).all();
    return json({ aprovacoes: results });
  }
  // o cargo que pediu pode retirar o próprio pedido, só enquanto estiver pendente, com motivo
  if ((m = /^\/api\/mesa\/agente\/aprovacoes\/(\d+)\/retirar$/.exec(path)) && method === 'POST') {
    const motivo = clean(body?.motivo, 500);
    if (!motivo) return err(400, 'Diga o "motivo" para retirar o pedido.');
    const a = await db.prepare('SELECT id, task_id, cargo, status, retirado_em FROM approvals WHERE id = ?').bind(Number(m[1])).first<{ id: number; task_id: number | null; cargo: string; status: string; retirado_em: string | null }>();
    if (!a || a.cargo !== cargo) return err(404, 'Pedido não encontrado para este cargo.');
    if (a.status !== 'pendente' || a.retirado_em) return err(409, 'Só dá para retirar um pedido que ainda está pendente.');
    const r = await db.prepare("UPDATE approvals SET retirado_em = ?, retirado_motivo = ? WHERE id = ? AND status = 'pendente' AND retirado_em IS NULL").bind(ts, motivo, a.id).run();
    if (!r.meta.changes) return err(409, 'Só dá para retirar um pedido que ainda está pendente.');
    if (a.task_id) await db.prepare("UPDATE tasks SET status = 'a_fazer', atualizada_em = ? WHERE id = ? AND status = 'aguarda_ceo'").bind(ts, a.task_id).run();
    await audit(env, now, actor, 'mesa.aprovacao_retirada', `aprovacao:${a.id}`, motivo.slice(0, 200));
    return json({ ok: true, id: a.id, status: 'retirado' });
  }
  if (path === '/api/mesa/agente/aprovacoes' && method === 'POST') {
    const pedido = clean(body?.pedido, 2000);
    if (!pedido) return err(400, 'Descreva o "pedido".');
    const valor = body?.valor === undefined || body?.valor === null ? null : Number(body.valor);
    if (valor !== null && (!Number.isFinite(valor) || valor < 0)) return err(400, '"valor" precisa ser um número em reais.');
    // número ou texto só com dígitos ("12"); nada de true, null ou "1.5"
    const rawId = typeof body?.tarefa_id === 'string' && /^\d+$/.test(body.tarefa_id) ? Number(body.tarefa_id) : body?.tarefa_id;
    const taskId = typeof rawId === 'number' && Number.isInteger(rawId) && rawId > 0 ? rawId : null;
    if (body?.tarefa_id !== undefined && body?.tarefa_id !== null && taskId === null) return err(400, '"tarefa_id" precisa ser o número de uma tarefa.');
    if (taskId && !(await db.prepare('SELECT id FROM tasks WHERE id = ?').bind(taskId).first())) return err(404, 'Tarefa não encontrada.');
    const r = await db
      .prepare('INSERT INTO approvals (task_id, cargo, pedido, valor, prazo, criado_em) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(taskId, cargo, pedido, valor, dateOrNull(body?.prazo), ts)
      .run();
    if (taskId) await db.prepare("UPDATE tasks SET status = 'aguarda_ceo', atualizada_em = ? WHERE id = ?").bind(ts, taskId).run();
    await audit(env, now, actor, 'mesa.aprovacao_pedida', `aprovacao:${r.meta.last_row_id}`, valor !== null ? `valor ${valor.toFixed(2)}` : null);
    const nome = (await db.prepare('SELECT nome FROM org_roles WHERE id = ?').bind(cargo).first<{ nome: string }>())?.nome ?? cargo;
    await notifyCeo(env, `Precisa do seu sim: ${nome}`, pedido, doFetch, now);
    return json({ ok: true, id: Number(r.meta.last_row_id) });
  }

  // boletins, números, atas
  if (path === '/api/mesa/agente/boletins' && method === 'POST') {
    const tipo = REPORT_TYPES.includes(body?.tipo) ? body.tipo : null;
    const titulo = clean(body?.titulo, 200);
    const texto = clean(body?.texto, MAX_REPORT);
    if (!tipo || !titulo || !texto) return err(400, `Informe "tipo" (${REPORT_TYPES.join(', ')}), "titulo" e "texto".`);
    const r = await db.prepare('INSERT INTO mesa_reports (cargo, tipo, titulo, texto, criado_em) VALUES (?, ?, ?, ?, ?)').bind(cargo, tipo, titulo, texto, ts).run();
    await audit(env, now, actor, 'mesa.boletim', `boletim:${r.meta.last_row_id}`, tipo);
    return json({ ok: true, id: Number(r.meta.last_row_id) });
  }

  return err(404, 'Rota não encontrada.');
}

// ---------- lado do CEO (admin) ----------

export async function handleMesaAdmin(req: Request, env: Env, now: Date, who: { email: string; role: string }, path: string, method: string): Promise<Response> {
  const db = env.DB;
  const ts = now.toISOString();
  const body: any = method === 'GET' ? {} : await req.json().catch(() => ({}));
  let m: RegExpExecArray | null;

  if (path === '/api/admin/mesa/hoje' && method === 'GET') {
    const [boletim, numeros, pendentes, aguardando, naoLidas, atrasadas] = await Promise.all([
      db.prepare("SELECT id, cargo, titulo, texto, criado_em FROM mesa_reports WHERE tipo = 'boletim' ORDER BY id DESC LIMIT 1").first(),
      db.prepare("SELECT id, cargo, titulo, texto, criado_em FROM mesa_reports WHERE tipo = 'numeros' ORDER BY id DESC LIMIT 1").first(),
      db.prepare("SELECT a.*, r.nome AS cargo_nome, t.titulo AS tarefa_titulo FROM approvals a LEFT JOIN org_roles r ON r.id = a.cargo LEFT JOIN tasks t ON t.id = a.task_id WHERE a.status = 'pendente' AND a.retirado_em IS NULL ORDER BY a.id").all(),
      db.prepare("SELECT t.*, r.nome AS dono_nome FROM tasks t LEFT JOIN org_roles r ON r.id = t.dono WHERE t.status = 'aguarda_ceo' ORDER BY t.id").all(),
      db.prepare("SELECT cargo, COUNT(*) AS n FROM mesa_messages WHERE de <> 'ceo' AND lida_em IS NULL GROUP BY cargo").all(),
      db.prepare("SELECT COUNT(*) AS n FROM tasks WHERE status <> 'feito' AND prazo IS NOT NULL AND prazo < ?").bind(ts.slice(0, 10)).first<{ n: number }>(),
    ]);
    return json({ boletim, numeros, pendentes: pendentes.results, aguardando: aguardando.results, naoLidas: naoLidas.results, atrasadas: atrasadas?.n ?? 0 });
  }

  if (path === '/api/admin/mesa/conversas' && method === 'GET') {
    const { results } = await db
      .prepare(
        `SELECT r.id, r.nome, r.area, r.superior, r.ativo, r.last_seen_at,
           (SELECT COUNT(*) FROM mesa_messages mm WHERE mm.cargo = r.id AND mm.de <> 'ceo' AND mm.lida_em IS NULL) AS nao_lidas,
           (SELECT MAX(criada_em) FROM mesa_messages mm WHERE mm.cargo = r.id) AS ultima
         FROM org_roles r ORDER BY r.ordem`,
      )
      .all();
    return json({ fios: results });
  }
  if ((m = /^\/api\/admin\/mesa\/conversas\/([a-z0-9-]{2,40})$/.exec(path))) {
    const cargo = m[1];
    const role = await db.prepare('SELECT id, nome, area, ativo, last_seen_at FROM org_roles WHERE id = ?').bind(cargo).first();
    if (!role) return err(404, 'Cargo não encontrado.');
    if (method === 'GET') {
      const { results } = await db.prepare('SELECT id, de, texto, criada_em, lida_em FROM mesa_messages WHERE cargo = ? ORDER BY id DESC LIMIT 200').bind(cargo).all();
      await db.prepare("UPDATE mesa_messages SET lida_em = ? WHERE cargo = ? AND de <> 'ceo' AND lida_em IS NULL").bind(ts, cargo).run();
      return json({ cargo: role, mensagens: results.reverse() });
    }
    if (method === 'POST') {
      if (who.role !== 'dono') return err(403, 'Só o CEO conversa com a companhia.');
      const texto = clean(body?.texto, MAX_TEXT);
      if (!texto) return err(400, 'Escreva a mensagem.');
      await db.prepare("INSERT INTO mesa_messages (cargo, de, texto, criada_em) VALUES (?, 'ceo', ?, ?)").bind(cargo, texto, ts).run();
      await audit(env, now, who.email, 'mesa.mensagem_ceo', `fio:${cargo}`);
      return json({ ok: true });
    }
  }

  if (path === '/api/admin/mesa/quadro' && method === 'GET') {
    const [tarefas, cargos] = await Promise.all([
      db.prepare("SELECT t.*, r.nome AS dono_nome FROM tasks t LEFT JOIN org_roles r ON r.id = t.dono ORDER BY CASE t.status WHEN 'aguarda_ceo' THEN 0 WHEN 'fazendo' THEN 1 WHEN 'a_fazer' THEN 2 ELSE 3 END, COALESCE(t.prazo, '9999'), t.id DESC LIMIT 300").all(),
      db.prepare('SELECT id, nome FROM org_roles ORDER BY ordem').all(),
    ]);
    return json({ tarefas: tarefas.results, cargos: cargos.results, hoje: ts.slice(0, 10) });
  }
  if (path === '/api/admin/mesa/tarefas' && method === 'POST') {
    if (who.role !== 'dono') return err(403, 'Só o CEO cria tarefas por aqui.');
    const titulo = clean(body?.titulo, 200);
    const dono = clean(body?.dono, 40);
    if (!titulo) return err(400, 'Dê um título à tarefa.');
    if (!(await roleExists(db, dono))) return err(400, 'Escolha um cargo dono da tarefa.');
    const r = await db
      .prepare("INSERT INTO tasks (titulo, descricao, dono, solicitante, prazo, status, criada_em, atualizada_em) VALUES (?, ?, ?, 'ceo', ?, 'a_fazer', ?, ?)")
      .bind(titulo, clean(body?.descricao, MAX_TEXT) || null, dono, dateOrNull(body?.prazo), ts, ts)
      .run();
    await audit(env, now, who.email, 'mesa.tarefa_criada', `tarefa:${r.meta.last_row_id}`);
    return json({ ok: true, id: Number(r.meta.last_row_id) });
  }
  if ((m = /^\/api\/admin\/mesa\/tarefas\/(\d+)$/.exec(path)) && method === 'POST') {
    if (who.role !== 'dono') return err(403, 'Só o CEO muda tarefas por aqui.');
    if (!STATUS.includes(body?.status)) return err(400, 'Situação inválida.');
    const r = await db.prepare('UPDATE tasks SET status = ?, atualizada_em = ? WHERE id = ?').bind(body.status, ts, Number(m[1])).run();
    if (!r.meta.changes) return err(404, 'Tarefa não encontrada.');
    await audit(env, now, who.email, 'mesa.tarefa_atualizada', `tarefa:${m[1]}`, `status ${body.status}`);
    return json({ ok: true });
  }

  // a decisão: só o botão do CEO (papel dono), registrada em audit_log
  if ((m = /^\/api\/admin\/mesa\/aprovacoes\/(\d+)$/.exec(path)) && method === 'POST') {
    if (who.role !== 'dono') return err(403, 'Só o CEO decide.');
    const decisao = ({ aprovar: 'aprovado', recusar: 'recusado', ajuste: 'ajuste' } as Record<string, string>)[String(body?.decisao)];
    if (!decisao) return err(400, 'Decisão inválida.');
    const nota = clean(body?.nota, 2000) || null;
    if (decisao === 'ajuste' && !nota) return err(400, 'Diga o que precisa ser ajustado.');
    const a = await db.prepare("SELECT id, task_id, cargo FROM approvals WHERE id = ? AND status = 'pendente' AND retirado_em IS NULL").bind(Number(m[1])).first<{ id: number; task_id: number | null; cargo: string }>();
    if (!a) return err(404, 'Pedido não encontrado ou já decidido.');
    // decide uma vez só: duas abas ou uma retirada no mesmo instante não sobrescrevem a decisão
    const r = await db
      .prepare("UPDATE approvals SET status = ?, nota = ?, decidido_em = ?, decidido_por = ? WHERE id = ? AND status = 'pendente' AND retirado_em IS NULL")
      .bind(decisao, nota, ts, who.email, a.id)
      .run();
    if (!r.meta.changes) return err(409, 'Este pedido já foi decidido ou retirado.');
    if (a.task_id) await db.prepare("UPDATE tasks SET status = ?, atualizada_em = ? WHERE id = ? AND status = 'aguarda_ceo'").bind(decisao === 'aprovado' ? 'fazendo' : 'a_fazer', ts, a.task_id).run();
    // o pedido volta ao fio de quem pediu, para o agente ver ao acordar
    const msg = `Decisão do CEO sobre o pedido #${a.id}: ${decisao === 'aprovado' ? 'APROVADO' : decisao === 'recusado' ? 'RECUSADO' : 'PEDE AJUSTE'}.${nota ? ` Nota: ${nota}` : ''}`;
    await db.prepare("INSERT INTO mesa_messages (cargo, de, texto, criada_em) VALUES (?, 'ceo', ?, ?)").bind(a.cargo, msg, ts).run();
    await audit(env, now, who.email, `aprovacao.${decisao}`, `aprovacao:${a.id}`, nota);
    return json({ ok: true });
  }

  if (path === '/api/admin/mesa/organograma' && method === 'GET') {
    const [roles, abertas, entregas] = await Promise.all([
      db.prepare('SELECT id, nome, area, superior, briefing, ativo, last_seen_at FROM org_roles ORDER BY ordem').all<any>(),
      db.prepare("SELECT dono, COUNT(*) AS n FROM tasks WHERE status <> 'feito' GROUP BY dono").all<{ dono: string; n: number }>(),
      db.prepare("SELECT dono, titulo, link, atualizada_em FROM tasks WHERE id IN (SELECT MAX(id) FROM tasks WHERE status = 'feito' GROUP BY dono)").all<any>(),
    ]);
    const ab = new Map(abertas.results.map((r) => [r.dono, r.n]));
    const en = new Map(entregas.results.map((r: any) => [r.dono, r]));
    return json({ cargos: roles.results.map((r) => ({ ...r, abertas: ab.get(r.id) ?? 0, ultimaEntrega: en.get(r.id) ?? null })) });
  }

  if (path === '/api/admin/mesa/boletins' && method === 'GET') {
    const url = new URL(req.url);
    const tipo = url.searchParams.get('tipo');
    const { results } = await db
      .prepare('SELECT b.id, b.cargo, r.nome AS cargo_nome, b.tipo, b.titulo, b.texto, b.criado_em FROM mesa_reports b LEFT JOIN org_roles r ON r.id = b.cargo WHERE (? IS NULL OR b.tipo = ?) ORDER BY b.id DESC LIMIT 100')
      .bind(tipo, tipo)
      .all();
    const { results: decididas } = await db.prepare("SELECT id, cargo, pedido, valor, CASE WHEN retirado_em IS NOT NULL THEN 'retirado' ELSE status END AS status, COALESCE(nota, retirado_motivo) AS nota, COALESCE(decidido_em, retirado_em) AS decidido_em, CASE WHEN retirado_em IS NOT NULL THEN 'retirado por ' || cargo ELSE decidido_por END AS decidido_por FROM approvals WHERE status <> 'pendente' OR retirado_em IS NOT NULL ORDER BY id DESC LIMIT 50").all();
    return json({ boletins: results, decisoes: decididas });
  }

  return err(404, 'Rota não encontrada.');
}
