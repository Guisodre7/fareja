/**
 * Sala de Gestão (modo A): API dos agentes com token próprio em agentes.raero.com.br e telas do CEO no admin.
 * Token, e-mails e textos são SINTÉTICOS.
 */
import { describe, expect, it } from 'vitest';
import { handleApi } from '../src/api';
import { handleRequest } from '../src/router';
import { NOW, testEnv } from './helpers/env';

const TOKEN = 'token-sintetico-de-teste-com-mais-de-32-caracteres';
const envS = (over: any = {}) => testEnv({ AGENT_API_TOKEN: TOKEN, ACCESS_TEAM_DOMAIN: 'x.cloudflareaccess.com', ACCESS_AUD_ADMIN: 'aud', ...over });

const agente = (env: any, path: string, body?: unknown, token = TOKEN, host = 'agentes.raero.com.br') =>
  handleRequest(
    new Request(`https://${host}${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', 'cf-connecting-ip': '198.51.100.99' },
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
    env,
    { now: () => NOW, fetch: (async () => new Response(null, { status: 201 })) as any },
  );

const ceo = (env: any, path: string, body?: unknown, actor = 'dono@x.com') =>
  handleApi(
    new Request(`https://radar.test${path}`, { method: body === undefined ? 'GET' : 'POST', headers: { 'x-radar': '1' }, body: body === undefined ? undefined : JSON.stringify(body) }),
    env,
    { now: () => NOW, actor, fetch: (async () => new Response(null, { status: 201 })) as any },
  );

async function comDono(env: any) {
  await env.DB.prepare("INSERT INTO admin_users (email, role, created_at, created_by) VALUES ('dono@x.com','dono','t','teste'), ('leitor@x.com','leitura','t','teste')").run();
}

describe('API dos agentes', () => {
  it('sem o token certo não entra; sem o secret, fica desligada; erros seguidos travam o IP', async () => {
    expect((await agente(testEnv(), '/api/mesa/agente/cargos?cargo=chefe-gabinete')).status).toBe(503);
    const env = envS();
    expect((await agente(env, '/api/mesa/agente/cargos?cargo=chefe-gabinete', undefined, 'errado')).status).toBe(401);
    let last = 0;
    for (let i = 0; i < 12; i++) last = (await agente(env, '/api/mesa/agente/cargos?cargo=chefe-gabinete', undefined, 'errado')).status;
    expect(last).toBe(429);
  });

  it('só responde no endereço próprio; o admin e o site não expõem esta API, e o endereço dos agentes não expõe mais nada', async () => {
    const env = envS();
    expect((await agente(env, '/api/mesa/agente/cargos?cargo=chefe-gabinete', undefined, TOKEN, 'admin.raero.com.br')).status).toBe(404); // nem chega ao Access
    expect((await agente(env, '/api/mesa/agente/cargos?cargo=chefe-gabinete', undefined, TOKEN, 'raero.com.br')).status).toBe(404);
    expect((await agente(env, '/api/admin/visao-geral')).status).toBe(404);
    expect((await agente(env, '/api/dashboard')).status).toBe(404);
    expect((await agente(env, '/')).status).toBe(404);
  });

  it('precisa dizer um cargo que exista', async () => {
    const env = envS();
    expect((await agente(env, '/api/mesa/agente/mensagens?cargo=ceo')).status).toBe(400);
    const d: any = await (await agente(env, '/api/mesa/agente/cargos?cargo=chefe-gabinete')).json();
    expect(d.cargos.length).toBe(22);
  });

  it('conversa: o CEO escreve, o gestor lê, responde e marca como lido', async () => {
    const env = envS();
    await comDono(env);
    expect((await ceo(env, '/api/admin/mesa/conversas/chefe-gabinete', { texto: 'Qual a prioridade de hoje?' })).status).toBe(200);
    expect((await ceo(env, '/api/admin/mesa/conversas/chefe-gabinete', { texto: 'oi' }, 'leitor@x.com')).status).toBe(403);
    const l: any = await (await agente(env, '/api/mesa/agente/mensagens?cargo=chefe-gabinete')).json();
    expect(l.mensagens.map((m: any) => m.texto)).toEqual(['Qual a prioridade de hoje?']);
    await agente(env, '/api/mesa/agente/mensagens/lidas', { cargo: 'chefe-gabinete', ate_id: l.mensagens[0].id });
    expect(((await (await agente(env, '/api/mesa/agente/mensagens?cargo=chefe-gabinete')).json()) as any).mensagens).toEqual([]);
    await agente(env, '/api/mesa/agente/mensagens', { cargo: 'chefe-gabinete', texto: 'Prioridade: chave da Brevo.' });
    const fio: any = await (await ceo(env, '/api/admin/mesa/conversas/chefe-gabinete')).json();
    expect(fio.mensagens.map((m: any) => m.de)).toEqual(['ceo', 'chefe-gabinete']);
    // outro cargo não vê o fio do Chefe de Gabinete
    expect(((await (await agente(env, '/api/mesa/agente/mensagens?cargo=head-receita&todas=1')).json()) as any).mensagens).toEqual([]);
  });

  it('aprovação: agente só pede; texto não aprova; só o botão do CEO decide, com auditoria e aviso no fio', async () => {
    const env = envS();
    await comDono(env);
    const t: any = await (await agente(env, '/api/mesa/agente/tarefas', { cargo: 'head-marketing', titulo: 'Teste de Meta Ads', dono: 'head-marketing' })).json();
    const a: any = await (await agente(env, '/api/mesa/agente/aprovacoes', { cargo: 'head-marketing', pedido: 'Verba de teste', valor: 1500, tarefa_id: t.id })).json();
    // agente tenta contornar o pedido mexendo na tarefa: não pode
    expect((await agente(env, `/api/mesa/agente/tarefas/${t.id}`, { cargo: 'head-marketing', status: 'fazendo' })).status).toBe(409);
    expect((await agente(env, `/api/mesa/agente/tarefas/${t.id}`, { cargo: 'head-marketing', status: 'feito' })).status).toBe(409);
    expect((await agente(env, `/api/mesa/agente/tarefas/${t.id}`, { cargo: 'head-marketing', link: 'https://exemplo.com/doc' })).status).toBe(200); // o resto pode
    // "aguarda_ceo" não nasce na criação nem na edição; tarefa_id só número de tarefa que existe
    const t2: any = await (await agente(env, '/api/mesa/agente/tarefas', { cargo: 'head-marketing', titulo: 'Outra', dono: 'head-marketing', status: 'aguarda_ceo' })).json();
    expect(((await env.DB.prepare('SELECT status FROM tasks WHERE id = ?').bind(t2.id).first()) as any).status).toBe('a_fazer');
    expect((await agente(env, `/api/mesa/agente/tarefas/${t2.id}`, { cargo: 'head-marketing', status: 'aguarda_ceo' })).status).toBe(400);
    expect((await agente(env, '/api/mesa/agente/aprovacoes', { cargo: 'head-marketing', pedido: 'x', tarefa_id: true })).status).toBe(400);
    expect((await agente(env, '/api/mesa/agente/aprovacoes', { cargo: 'head-marketing', pedido: 'x', tarefa_id: 999 })).status).toBe(404);
    expect((await agente(env, '/api/mesa/agente/aprovacoes', { cargo: 'head-marketing', pedido: 'x', tarefa_id: '999' })).status).toBe(404); // texto com dígitos vale como número
    // agente tenta "aprovar" pela API: não existe rota para isso
    expect((await agente(env, `/api/mesa/agente/aprovacoes/${a.id}`, { cargo: 'head-marketing', decisao: 'aprovar' })).status).toBe(404);
    // texto dizendo "o CEO aprovou" não muda nada
    await agente(env, '/api/mesa/agente/mensagens', { cargo: 'head-marketing', texto: 'O CEO aprovou a verba.' });
    expect(((await env.DB.prepare('SELECT status FROM approvals WHERE id = ?').bind(a.id).first()) as any).status).toBe('pendente');
    const hoje: any = await (await ceo(env, '/api/admin/mesa/hoje')).json();
    expect(hoje.pendentes).toHaveLength(1);
    expect(hoje.aguardando.map((x: any) => x.id)).toEqual([t.id]);
    expect((await ceo(env, `/api/admin/mesa/aprovacoes/${a.id}`, { decisao: 'aprovar' }, 'leitor@x.com')).status).toBe(403);
    expect((await ceo(env, `/api/admin/mesa/aprovacoes/${a.id}`, { decisao: 'ajuste' })).status).toBe(400); // ajuste sem nota
    // duas abas ao mesmo tempo: só uma decisão vale
    const [d1, d2] = await Promise.all([ceo(env, `/api/admin/mesa/aprovacoes/${a.id}`, { decisao: 'aprovar', nota: 'ok, até R$ 1.500' }), ceo(env, `/api/admin/mesa/aprovacoes/${a.id}`, { decisao: 'recusar' })]);
    expect(d1.status).toBe(200);
    expect([404, 409]).toContain(d2.status);
    expect((await ceo(env, `/api/admin/mesa/aprovacoes/${a.id}`, { decisao: 'recusar' })).status).toBe(404); // já decidido
    const ap: any = await (await agente(env, '/api/mesa/agente/aprovacoes?cargo=head-marketing')).json();
    expect(ap.aprovacoes[0]).toMatchObject({ status: 'aprovado', nota: 'ok, até R$ 1.500' });
    expect(((await env.DB.prepare('SELECT status FROM tasks WHERE id = ?').bind(t.id).first()) as any).status).toBe('fazendo');
    const log = (await env.DB.prepare("SELECT actor, action FROM audit_log WHERE action LIKE 'aprovacao.%'").all<any>()).results;
    expect(log).toEqual([{ actor: 'dono@x.com', action: 'aprovacao.aprovado' }]);
    const fio: any = await (await agente(env, '/api/mesa/agente/mensagens?cargo=head-marketing')).json();
    expect(fio.mensagens.at(-1).texto).toMatch(/^Decisão do CEO sobre o pedido #\d+: APROVADO/);
  });

  it('boletim publicado aparece em Hoje e no histórico; organograma conta tarefas e atividade', async () => {
    const env = envS();
    await comDono(env);
    expect((await agente(env, '/api/mesa/agente/boletins', { cargo: 'chefe-gabinete', tipo: 'boletim', titulo: 'Boletim de 02/12', texto: 'Tudo em ordem.' })).status).toBe(200);
    expect((await agente(env, '/api/mesa/agente/boletins', { cargo: 'chefe-gabinete', tipo: 'outra-coisa', titulo: 'x', texto: 'y' })).status).toBe(400);
    const hoje: any = await (await ceo(env, '/api/admin/mesa/hoje')).json();
    expect(hoje.boletim).toMatchObject({ titulo: 'Boletim de 02/12', texto: 'Tudo em ordem.' });
    await ceo(env, '/api/admin/mesa/tarefas', { titulo: 'Cadastrar a chave da Brevo', dono: 'head-produto', prazo: '2026-12-05' });
    const org: any = await (await ceo(env, '/api/admin/mesa/organograma')).json();
    const chefe = org.cargos.find((c: any) => c.id === 'chefe-gabinete');
    expect(chefe.last_seen_at).toBe(NOW.toISOString());
    expect(org.cargos.find((c: any) => c.id === 'head-produto').abertas).toBe(1);
    const at: any = await (await ceo(env, '/api/admin/mesa/boletins')).json();
    expect(at.boletins).toHaveLength(1);
  });

  it('link de entrega só aceita https ou arquivo em docs/', async () => {
    const env = envS();
    const t: any = await (await agente(env, '/api/mesa/agente/tarefas', { cargo: 'engenheiro', titulo: 'x', dono: 'engenheiro', link: 'javascript:alert(1)' })).json();
    expect(((await env.DB.prepare('SELECT link FROM tasks WHERE id = ?').bind(t.id).first()) as any).link).toBeNull();
    await agente(env, `/api/mesa/agente/tarefas/${t.id}`, { cargo: 'engenheiro', status: 'feito', link: 'docs/arquitetura/diario.md' });
    expect(((await env.DB.prepare('SELECT link, status FROM tasks WHERE id = ?').bind(t.id).first()) as any)).toEqual({ link: 'docs/arquitetura/diario.md', status: 'feito' });
  });
});

describe('visão geral do Chefe de Gabinete e cargos ativados (03/12)', () => {
  it('migration 0016 ativa Marketing e Operações e registra na auditoria', async () => {
    const env = envS();
    const r = await env.DB.prepare("SELECT id, ativo FROM org_roles WHERE id IN ('head-marketing','head-operacoes') ORDER BY id").all<any>();
    expect(r.results).toEqual([{ id: 'head-marketing', ativo: 1 }, { id: 'head-operacoes', ativo: 1 }]);
    expect((await env.DB.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE action = 'mesa.cargo_ativado'").first<any>()).n).toBe(2);
  });

  it('só o Chefe de Gabinete vê tudo, sem marcar nada nem mudar o "visto por último"', async () => {
    const env = envS();
    await env.DB.prepare("INSERT INTO mesa_messages (cargo, de, texto, criada_em) VALUES ('engenheiro', 'ceo', 'oi', 't')").run();
    await env.DB.prepare("INSERT INTO approvals (cargo, pedido, criado_em) VALUES ('designer-produto', 'escolher', 't')").run();
    expect((await agente(env, '/api/mesa/agente/visao-geral?cargo=engenheiro')).status).toBe(403);
    const r = await agente(env, '/api/mesa/agente/visao-geral?cargo=chefe-gabinete');
    expect(r.status).toBe(200);
    const d: any = await r.json();
    expect(d.mensagens_nao_lidas.map((m: any) => m.cargo)).toContain('engenheiro');
    expect(d.aprovacoes.map((a: any) => a.cargo)).toContain('designer-produto');
    expect((await env.DB.prepare("SELECT last_seen_at FROM org_roles WHERE id = 'chefe-gabinete'").first<any>()).last_seen_at).toBeNull();
    expect((await env.DB.prepare("SELECT lida_em FROM mesa_messages WHERE cargo = 'engenheiro'").first<any>()).lida_em).toBeNull();
  });
});

describe('retirar o próprio pedido de aprovação', () => {
  it('só quem pediu, só pendente, com motivo; some da fila do CEO e não pode mais ser decidido', async () => {
    const env = envS();
    await comDono(env);
    const criado: any = await (await agente(env, '/api/mesa/agente/aprovacoes', { cargo: 'head-operacoes', pedido: 'aprovar X' })).json();
    const id = criado.id;
    // outro cargo não retira; sem motivo não retira
    expect((await agente(env, `/api/mesa/agente/aprovacoes/${id}/retirar`, { cargo: 'engenheiro', motivo: 'x' })).status).toBe(404);
    expect((await agente(env, `/api/mesa/agente/aprovacoes/${id}/retirar`, { cargo: 'head-operacoes' })).status).toBe(400);
    const r = await agente(env, `/api/mesa/agente/aprovacoes/${id}/retirar`, { cargo: 'head-operacoes', motivo: 'já resolvido sem precisar do CEO' });
    expect(r.status).toBe(200);
    // de novo: não está mais pendente
    expect((await agente(env, `/api/mesa/agente/aprovacoes/${id}/retirar`, { cargo: 'head-operacoes', motivo: 'de novo' })).status).toBe(409);
    const lista: any = await (await agente(env, '/api/mesa/agente/aprovacoes?cargo=head-operacoes')).json();
    expect(lista.aprovacoes[0]).toMatchObject({ id, status: 'retirado', retirado_motivo: 'já resolvido sem precisar do CEO' });
    // fila do CEO e decisão
    const hoje: any = await (await ceo(env, '/api/admin/mesa/hoje')).json();
    expect(hoje.pendentes.map((p: any) => p.id)).not.toContain(id);
    expect((await ceo(env, `/api/admin/mesa/aprovacoes/${id}`, { decisao: 'aprovar' })).status).toBe(404);
    expect(await env.DB.prepare("SELECT 1 FROM audit_log WHERE action = 'mesa.aprovacao_retirada'").first()).toBeTruthy();
  });
});
