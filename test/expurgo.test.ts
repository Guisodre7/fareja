/** Expurgos da LGPD no cron (revisão ampla de 04/12/2026). Dados SINTÉTICOS. */
import { describe, expect, it } from 'vitest';
import { expurgar } from '../src/expurgo';
import { testEnv } from './helpers/env';

describe('expurgos no cron', () => {
  it('apaga o que passou do prazo, mantém o resto, e roda no máximo uma vez por hora', async () => {
    const env = testEnv();
    const db = env.DB;
    const now = new Date('2026-12-04T12:00:00Z');
    await db.prepare("INSERT INTO users (id, email, created_at) VALUES (1, 'dono@exemplo.com', '2026-10-01T00:00:00Z')").run();
    await db.prepare("INSERT INTO trips (id, user_id, target_key, origin, destination, month, adults, created_at, updated_at) VALUES (1, 1, 'k', 'SSA', 'REC', '2026-12', 1, 't', 't')").run();
    const conv = db.prepare('INSERT INTO trip_invites (trip_id, inviter_user_id, email, token_hash, created_at, expires_at, accepted_at) VALUES (1, 1, ?, ?, ?, ?, ?)');
    await conv.bind('velho@exemplo.com', 'h1', '2026-10-20T00:00:00Z', '2026-10-27T00:00:00Z', null).run(); // venceu há 38 dias: sai
    await conv.bind('recente@exemplo.com', 'h2', '2026-11-20T00:00:00Z', '2026-11-27T00:00:00Z', null).run(); // 7 dias: fica
    await conv.bind('aceito@exemplo.com', 'h3', '2026-10-20T00:00:00Z', '2026-10-27T00:00:00Z', '2026-10-21T00:00:00Z').run(); // aceito: fica
    await db.prepare("INSERT INTO waitlist (email, created_at, gclid) VALUES ('a@exemplo.com', '2026-08-01T00:00:00Z', 'g'), ('b@exemplo.com', '2026-11-01T00:00:00Z', 'g')").run();
    await db.prepare("INSERT INTO signups (token_hash, code_hash, email, created_at, expires_at) VALUES ('s1', 'c', 'x@exemplo.com', '2026-12-01T00:00:00Z', '2026-12-01T00:15:00Z'), ('s2', 'c', 'y@exemplo.com', '2026-12-04T11:50:00Z', '2026-12-04T12:05:00Z')").run();
    expect(await expurgar(db, now)).toBe(3);
    expect((await db.prepare('SELECT email FROM trip_invites ORDER BY id').all<any>()).results.map((r: any) => r.email)).toEqual(['recente@exemplo.com', 'aceito@exemplo.com']);
    expect((await db.prepare('SELECT email, gclid FROM waitlist ORDER BY email').all<any>()).results).toEqual([
      { email: 'a@exemplo.com', gclid: null },
      { email: 'b@exemplo.com', gclid: 'g' },
    ]);
    expect((await db.prepare('SELECT token_hash FROM signups').all<any>()).results).toEqual([{ token_hash: 's2' }]);
    expect(await expurgar(db, new Date('2026-12-04T12:30:00Z'))).toBeNull(); // menos de 1 h
    expect(await expurgar(db, new Date('2026-12-04T13:01:00Z'))).toBe(0);
  });
});
