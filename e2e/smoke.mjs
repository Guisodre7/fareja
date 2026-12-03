// Conferência rápida da produção logo depois de publicar (só leituras públicas; não cria nada).
const checks = [
  ['site responde com a marca', async () => {
    const r = await fetch('https://raero.com.br/');
    return r.status === 200 && (await r.text()).includes('Raero');
  }],
  ['saúde da API', async () => (await (await fetch('https://raero.com.br/api/health')).json()).ok === true],
  ['app: tela de entrar', async () => (await fetch('https://app.raero.com.br/entrar')).status === 200],
  ['páginas pedem no-transform (sem script injetado)', async () => /no-transform/.test((await fetch('https://app.raero.com.br/entrar')).headers.get('cache-control') ?? '')],
  ['admin exige o login do Cloudflare Access', async () => {
    const r = await fetch('https://admin.raero.com.br/', { redirect: 'manual' });
    return r.status >= 300 && r.status < 400 && /cloudflareaccess\.com/.test(r.headers.get('location') ?? '');
  }],
];

let falhou = false;
for (let tentativa = 1; tentativa <= 3; tentativa++) {
  falhou = false;
  for (const [nome, fn] of checks) {
    const ok = await fn().catch(() => false);
    if (!ok) falhou = true;
    console.log(`${ok ? '✓' : '✘'} ${nome}`);
  }
  if (!falhou) break;
  if (tentativa < 3) {
    console.log('… tentando de novo em 15 s (a publicação pode levar alguns segundos para chegar a todos os servidores)');
    await new Promise((r) => setTimeout(r, 15_000));
  }
}
process.exit(falhou ? 1 : 0);
