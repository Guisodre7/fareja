import type { Env } from './env';
import { logEvent, redact } from './log';

/** Quanto tempo o log de auditoria fica guardado (LGPD: só o necessário). */
export const AUDIT_RETENTION_DAYS = 365;

/**
 * Registra uma ação no log de auditoria. Nunca derruba a operação principal:
 * se a gravação falhar (ex.: migration ainda não aplicada), só vai para o log do Worker.
 */
export async function audit(env: Env, now: Date, actor: string, action: string, target: string | null = null, detail: string | null = null): Promise<void> {
  try {
    const cutoff = new Date(now.getTime() - AUDIT_RETENTION_DAYS * 86_400_000).toISOString();
    await env.DB.batch([
      env.DB.prepare('INSERT INTO audit_log (at, actor, action, target, detail) VALUES (?, ?, ?, ?, ?)').bind(
        now.toISOString(),
        actor.slice(0, 120),
        action.slice(0, 60),
        target ? target.slice(0, 120) : null,
        detail ? redact(detail, env).slice(0, 300) : null,
      ),
      env.DB.prepare('DELETE FROM audit_log WHERE at < ?').bind(cutoff),
    ]);
  } catch (e) {
    logEvent(env, 'audit_error', { action, msg: (e as Error).message });
  }
}
