import type { Env } from './env';

const SECRET_KEYS: (keyof Env)[] = ['ADMIN_PASSWORD', 'SESSION_SECRET', 'TRAVELPAYOUTS_TOKEN', 'SERPAPI_KEY', 'TELEGRAM_BOT_TOKEN', 'VAPID_PRIVATE_JWK', 'BREVO_API_KEY', 'AGENT_API_TOKEN'];

/** Remove credenciais de textos antes de gravar em log/banco ou devolver ao painel. */
export function redact(text: string, env?: Partial<Env>): string {
  let out = text
    .replace(/(api_key|token|key|password|secret)=([^&\s"']+)/gi, '$1=***')
    .replace(/(x-access-token|authorization)["']?\s*[:=]\s*["']?[^\s"',}]+/gi, '$1: ***')
    .replace(/bot\d{5,}:[A-Za-z0-9_-]{20,}/g, 'bot***');
  if (env) {
    for (const k of SECRET_KEYS) {
      const v = env[k];
      if (typeof v === 'string' && v.length >= 4) out = out.split(v).join('***');
    }
  }
  return out.slice(0, 500);
}

export function logEvent(env: Partial<Env>, event: string, data: Record<string, unknown> = {}): void {
  const safe = redact(JSON.stringify({ event, ...data }), env);
  console.log(safe);
}
