import type { Env } from '../../src/env';
import { createTestD1 } from './d1';

export const NOW = new Date('2026-10-30T12:00:00Z');
export const PASSWORD = 'senha-de-teste-123';

export function testEnv(over: Partial<Env> = {}): Env {
  return { DB: createTestD1(), ADMIN_PASSWORD: PASSWORD, SESSION_SECRET: 'segredo-de-sessao-teste', ...over };
}

export const minutesLater = (d: Date, m: number) => new Date(d.getTime() + m * 60_000);
