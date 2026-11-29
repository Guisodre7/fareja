import { describe, expect, it } from 'vitest';
import { ConfigError, defaultConfig, paxSignature, payingPax, validateConfig } from '../src/config';
import { activateConfig, createConfig, ensureSeed, getActiveConfig, getConfig, saveConfig } from '../src/db';
import { createTestD1 } from './helpers/d1';
import { NOW } from './helpers/env';

describe('configuração', () => {
  it('parâmetros iniciais correspondem ao pedido (mas ficam no banco, não fixos)', () => {
    const c = defaultConfig();
    expect(c.trip.origin).toBe('SSA');
    expect(c.trip.destinations).toEqual(['GRU', 'CGH', 'VCP']);
    expect(c.trip.dates).toEqual(['2026-11-09', '2026-11-10', '2026-11-11', '2026-11-12']);
    expect(c.trip.adults).toBe(4);
    expect([c.price.idealPerPax, c.price.desiredPerPax, c.price.maxPerPax, c.price.maxTotal]).toEqual([500, 600, 700, 2800]);
    expect(c.monitoring.intervalMinutes).toBe(5);
  });

  it('altera datas sem modificar código e inclui 13/11/2026', () => {
    const c = defaultConfig();
    c.trip.dates = [...c.trip.dates, '2026-11-13', '2026-11-08'];
    const v = validateConfig(c, { now: NOW, rejectPastDates: true });
    expect(v.trip.dates).toEqual(['2026-11-08', '2026-11-09', '2026-11-10', '2026-11-11', '2026-11-12', '2026-11-13']);
  });

  it('remove datas e destinos sem reconfigurar o resto', () => {
    const c = defaultConfig();
    c.trip.dates = c.trip.dates.filter((d) => d !== '2026-11-12');
    c.trip.destinations = ['GRU', 'CGH'];
    const v = validateConfig(c, { now: NOW });
    expect(v.trip.dates).not.toContain('2026-11-12');
    expect(v.trip.destinations).toEqual(['GRU', 'CGH']);
    expect(v.price.maxTotal).toBe(2800);
  });

  it('rejeita datas passadas ao salvar, mas aceita qualquer data futura', () => {
    const c = defaultConfig();
    c.trip.dates = ['2026-10-01', '2027-03-15'];
    expect(() => validateConfig(c, { now: NOW, rejectPastDates: true })).toThrow(ConfigError);
    c.trip.dates = ['2027-03-15'];
    expect(validateConfig(c, { now: NOW, rejectPastDates: true }).trip.dates).toEqual(['2027-03-15']);
  });

  it('rejeita datas inválidas e códigos IATA errados', () => {
    const c: any = defaultConfig();
    c.trip.dates = ['2026-13-40'];
    c.trip.destinations = ['GRUU'];
    try {
      validateConfig(c, { now: NOW });
      throw new Error('deveria falhar');
    } catch (e) {
      expect(e).toBeInstanceOf(ConfigError);
      expect((e as ConfigError).errors.join(' ')).toMatch(/inválida/);
      expect((e as ConfigError).errors.join(' ')).toMatch(/IATA/);
    }
  });

  it('altera quantidade de passageiros e a assinatura do grupo', () => {
    const c = defaultConfig();
    c.trip.adults = 2;
    c.trip.children = 1;
    const v = validateConfig(c, { now: NOW });
    expect(payingPax(v)).toBe(3);
    expect(paxSignature(v)).toBe('2A1C0S0L');
    expect(paxSignature(defaultConfig())).toBe('4A0C0S0L');
  });

  it('altera orçamento e exige ideal ≤ desejado ≤ máximo', () => {
    const c = defaultConfig();
    c.price.maxTotal = 3200;
    c.price.maxPerPax = 800;
    expect(validateConfig(c, { now: NOW }).price.maxTotal).toBe(3200);
    c.price.idealPerPax = 900;
    expect(() => validateConfig(c, { now: NOW })).toThrow(/ideal ≤ desejado ≤ máximo/);
  });

  it('não aceita intervalo menor que 5 minutos', () => {
    const c = defaultConfig();
    c.monitoring.intervalMinutes = 1;
    expect(() => validateConfig(c, { now: NOW })).toThrow(/Intervalo/);
  });

  it('persiste, duplica, ativa e restaura configurações no banco', async () => {
    const db = createTestD1();
    await ensureSeed(db, NOW);
    await ensureSeed(db, NOW); // idempotente
    const active = (await getActiveConfig(db))!;
    expect(active.name).toBe('Salvador → São Paulo — Novembro 2026');

    const cfg = structuredClone(active.cfg);
    cfg.trip.dates.push('2026-11-13');
    cfg.trip.adults = 3;
    await saveConfig(db, active.id, active.name, validateConfig(cfg, { now: NOW }), 'teste', NOW);

    // "reinício": nova leitura do mesmo banco
    const reloaded = (await getConfig(db, active.id))!;
    expect(reloaded.cfg.trip.dates).toContain('2026-11-13');
    expect(reloaded.cfg.trip.adults).toBe(3);
    const targets = db.raw.prepare(`SELECT value FROM config_targets WHERE config_id = ? AND kind = 'date'`).all(active.id) as any[];
    expect(targets.map((t) => t.value)).toContain('2026-11-13');

    const copy = await createConfig(db, 'Cópia', reloaded.cfg, NOW);
    await activateConfig(db, copy);
    expect((await getActiveConfig(db))!.id).toBe(copy);
    const n = db.raw.prepare('SELECT COUNT(*) AS n FROM configs WHERE is_active = 1').get() as any;
    expect(n.n).toBe(1);
  });
});
