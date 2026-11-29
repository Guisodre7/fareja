import { describe, expect, it } from 'vitest';
import { recordAlerts, deliverTelegram, type AlertCandidate } from '../src/alerts';
import { defaultConfig } from '../src/config';
import { createTestD1 } from './helpers/d1';
import { NOW, minutesLater, testEnv } from './helpers/env';
import { fakeFetch, jsonRes } from './fixtures/synthetic';

const cand = (price: number): AlertCandidate => ({
  type: 'price_priority', severity: 'alta', dedupKey: 'price_priority:offer-1', offerKey: 'offer-1', title: 't', message: 'm', pricePerPax: price,
});

describe('alertas', () => {
  it('não repete o mesmo alerta para a mesma oferta (deduplicação + silêncio)', async () => {
    const db = createTestD1();
    expect(await recordAlerts(db, 1, [cand(480)], 360, NOW)).toHaveLength(1);
    expect(await recordAlerts(db, 1, [cand(480)], 360, minutesLater(NOW, 10))).toHaveLength(0);
    expect(await recordAlerts(db, 1, [cand(470)], 360, minutesLater(NOW, 10))).toHaveLength(0); // dentro do silêncio
    expect(await recordAlerts(db, 1, [cand(480)], 360, minutesLater(NOW, 400))).toHaveLength(0); // mesmo preço depois do silêncio
    expect(await recordAlerts(db, 1, [cand(450)], 360, minutesLater(NOW, 400))).toHaveLength(1); // preço menor depois do silêncio
  });

  it('Telegram desligado por padrão: nenhuma mensagem externa é enviada', async () => {
    const env = testEnv({ TELEGRAM_BOT_TOKEN: '123456:ABCdefGhIJKlmnOPQrsTUVwxyz0123456789', TELEGRAM_CHAT_ID: '42' });
    const f = fakeFetch(() => jsonRes({ ok: true }));
    const r = await deliverTelegram(env, defaultConfig(), [{ id: 1, title: 't', message: 'm' }], f.fn, env.DB);
    expect(r.sent).toBe(0);
    expect(f.calls).toHaveLength(0);
  });

  it('Telegram ativado e configurado: envia (fetch simulado) e erros não vazam o token', async () => {
    const env = testEnv({ TELEGRAM_BOT_TOKEN: '123456:ABCdefGhIJKlmnOPQrsTUVwxyz0123456789', TELEGRAM_CHAT_ID: '42' });
    const cfg = defaultConfig();
    cfg.alerts.telegram = true;
    const ok = fakeFetch(() => jsonRes({ ok: true }));
    const many = Array.from({ length: 8 }, (_, i) => ({ id: i + 1, title: `alerta ${i}`, message: 'm', severity: i === 7 ? 'alta' : 'baixa', pricePerPax: 900 - i }));
    expect((await deliverTelegram(env, cfg, many, ok.fn, env.DB)).sent).toBe(1);
    expect(ok.calls).toHaveLength(1); // uma única mensagem agrupada

    const bad = fakeFetch(() => { throw new Error('falha em https://api.telegram.org/bot123456:ABCdefGhIJKlmnOPQrsTUVwxyz0123456789/sendMessage'); });
    const r = await deliverTelegram(env, cfg, [{ id: 1, title: 't', message: 'm' }], bad.fn, env.DB);
    expect(r.error).not.toContain('ABCdefGhIJKlmnOPQrsTUVwxyz');
  });
});
