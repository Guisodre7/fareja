import type { Env } from './env';
import { handleRequest, withHeaders } from './router';
import { logEvent } from './log';
import { runCycle } from './scheduler';
import { runTargets } from './targets';
import { avisarMudancaPolitica } from './avisoEmail';
import { registrarEvolucao } from './evolucao';
import { expurgar } from './expurgo';

// O arquivo principal do Worker só exporta o handler: o runtime trata cada export nomeado como um entrypoint.
export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    return withHeaders(await handleRequest(req, env, { waitUntil: (p) => ctx.waitUntil(p) }));
  },

  async scheduled(_controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    // primeiro o painel pessoal e a medição (como antes); depois as consultas compartilhadas das viagens do app
    ctx.waitUntil(
      runCycle(env, 'cron')
        // o painel pessoal falhar não impede o aviso das viagens das pessoas
        .catch((e) => logEvent(env, 'ciclo_fatal', { msg: (e as Error).message }))
        .then(() => runTargets(env, new Date(), fetch))
        .catch((e) => logEvent(env, 'targets_fatal', { msg: (e as Error).message }))
        // evolução diária da Fase 0: roda mesmo se as consultas falharem; no máximo um dia passado por rodada
        .finally(() => registrarEvolucao(env.DB, new Date()).catch((e) => logEvent(env, 'evolucao_falhou', { msg: (e as Error).message }))),
    );
    // à parte: expurgos prometidos na política (uma vez por hora)
    ctx.waitUntil(expurgar(env.DB, new Date()).catch((e) => logEvent(env, 'expurgo_falhou', { msg: (e as Error).message })));
    // à parte: aviso da mudança na política (só com AVISO_EMAIL ligado; uma vez por pessoa)
    ctx.waitUntil(avisarMudancaPolitica(env, new Date(), fetch).catch((e) => logEvent(env, 'aviso_politica_fatal', { msg: (e as Error).message })));
  },
} satisfies ExportedHandler<Env>;
