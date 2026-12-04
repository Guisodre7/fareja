/**
 * Expurgos prometidos na política e nos e-mails (LGPD), no cron, uma vez por hora. Antes, rodavam só quando
 * alguém novo entrava; sem movimento, o dado ficava além do prazo prometido.
 * - convite de "acompanhar junto" não aceito: o e-mail de quem foi convidado sai em até 30 dias;
 * - gclid/fbclid da lista de espera: saem com 90 dias;
 * - cadastro pendente e pedido de login vencidos: saem 1 dia depois de vencer;
 * - hash do IP das tentativas de login: sai com 1 dia.
 */
import { getState, setState } from './db';
import { TRIP_INVITE_PURGE_DAYS, TRIP_INVITE_TTL_DAYS } from './trips';

const DAY = 86_400_000;
const HORA = 3_600_000;
const CHAVE = 'expurgo_lgpd_em';

export async function expurgar(db: D1Database, now: Date): Promise<number | null> {
  const ultima = await getState(db, CHAVE);
  if (ultima && now.getTime() - Date.parse(ultima) < HORA) return null;
  const iso = (ms: number) => new Date(now.getTime() - ms).toISOString();
  const r = await db.batch([
    db.prepare('DELETE FROM trip_invites WHERE accepted_at IS NULL AND expires_at < ?').bind(iso((TRIP_INVITE_PURGE_DAYS - TRIP_INVITE_TTL_DAYS) * DAY)),
    db.prepare('UPDATE waitlist SET gclid = NULL, fbclid = NULL WHERE (gclid IS NOT NULL OR fbclid IS NOT NULL) AND created_at < ?').bind(iso(90 * DAY)),
    db.prepare('DELETE FROM signups WHERE expires_at < ?').bind(iso(DAY)),
    db.prepare('DELETE FROM login_tokens WHERE expires_at < ?').bind(iso(DAY)),
    db.prepare('DELETE FROM login_attempts WHERE CAST(window_key AS INTEGER) < ?').bind(Math.floor((now.getTime() - DAY) / (15 * 60_000))),
  ]);
  await setState(db, CHAVE, now.toISOString());
  return r.reduce((n, x) => n + (x.meta.changes ?? 0), 0);
}
