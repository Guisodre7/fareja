// Testes de ponta a ponta (`npm run e2e`): sobe o Worker de verdade (wrangler dev, banco local novo e vazio),
// com Brevo e Travelpayouts FALSAS (mock.mjs), e roda o fluxo no Chromium com tela de celular (fluxo.mjs).
// Nada sai para a internet: e-mails e preços são sintéticos.
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startMock } from './mock.mjs';
import { fluxo } from './fluxo.mjs';

const PORTA = 8788;
const PORTA_MOCK = 8899;
const dir = mkdtempSync(join(tmpdir(), 'raero-e2e-'));
const envFile = join(dir, 'e2e.env');
// valores SÓ de teste (não são segredos de verdade)
writeFileSync(
  envFile,
  [
    'ADMIN_PASSWORD=senha-de-teste-e2e',
    'SESSION_SECRET=segredo-de-teste-e2e-0123456789abcdef',
    'BREVO_API_KEY=chave-falsa-e2e',
    'TRAVELPAYOUTS_TOKEN=token-falso-e2e',
    'TRAVELPAYOUTS_MARKER=12345',
    'SERPAPI_KEY=',
    'ACCESS_TEAM_DOMAIN=',
    'ACCESS_AUD_ADMIN=',
    'ACCESS_AUD_APP=',
    'ADMIN_OWNER_EMAIL=',
    `DEV_UPSTREAM_URL=http://127.0.0.1:${PORTA_MOCK}`,
    'DEV_HOST_HEADER=1',
  ].join('\n'),
);

const base = `http://localhost:${PORTA}`;
const sh = (args) => execFileSync('npx', ['wrangler', ...args], { stdio: 'inherit', env: { ...process.env, WRANGLER_SEND_METRICS: 'false' } });

let dev;
let mock;
let codigo = 1;
try {
  sh(['d1', 'migrations', 'apply', 'radar-aereo', '--local', '--persist-to', dir]);
  mock = await startMock(PORTA_MOCK);
  dev = spawn('npx', ['wrangler', 'dev', '--port', String(PORTA), '--ip', '127.0.0.1', '--local-upstream', `localhost:${PORTA}`, '--test-scheduled', '--persist-to', dir, '--env-file', envFile], {
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, WRANGLER_SEND_METRICS: 'false' },
    detached: true,
  });
  let log = '';
  dev.stdout.on('data', (d) => (log += d));
  dev.stderr.on('data', (d) => (log += d));
  const inicio = Date.now();
  for (;;) {
    try {
      if ((await fetch(`${base}/api/health`)).ok) break;
    } catch {}
    if (Date.now() - inicio > 60_000) throw new Error(`o servidor local não subiu:\n${log.slice(-3000)}`);
    await new Promise((r) => setTimeout(r, 500));
  }
  await fluxo({ base, mock });
  console.log('\n✔ Ponta a ponta: tudo certo.');
  codigo = 0;
} catch (e) {
  console.error('\n✘ Ponta a ponta falhou:', e);
} finally {
  if (dev) try { process.kill(-dev.pid, 'SIGTERM'); } catch {}
  await mock?.close();
  rmSync(dir, { recursive: true, force: true });
  process.exit(codigo);
}
