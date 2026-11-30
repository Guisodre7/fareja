import type { Env } from './env';
import { handleRequest, withHeaders } from './router';
import { runCycle } from './scheduler';

// O arquivo principal do Worker só exporta o handler: o runtime trata cada export nomeado como um entrypoint.
export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    return withHeaders(await handleRequest(req, env));
  },

  async scheduled(_controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(runCycle(env, 'cron'));
  },
} satisfies ExportedHandler<Env>;
