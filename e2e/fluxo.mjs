// O fluxo de uma família, de ponta a ponta, em tela de celular: lista → convite → conta → viagem → preço →
// link de compra → notificação. Pessoas e preços SINTÉTICOS. Falha com mensagem clara em português.
import { readFileSync } from 'node:fs';
import { chromium, devices } from 'playwright';

const EMAIL = 'familia.e2e@exemplo.com';

function confere(cond, msg) {
  if (!cond) throw new Error(msg);
  console.log(`  ✓ ${msg}`);
}

async function esperar(fn, msg, ms = 30_000) {
  const fim = Date.now() + ms;
  for (;;) {
    const v = await fn().catch(() => null);
    if (v) return v;
    if (Date.now() > fim) throw new Error(`tempo esgotado: ${msg}`);
    await new Promise((r) => setTimeout(r, 500));
  }
}

export async function fluxo({ base, mock }) {
  // channel 'chromium' = modo sem janela novo, o único que mostra notificações
  const browser = await chromium.launch({ channel: 'chromium', ...(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {}) });
  const erros = [];
  const novo = async (host) => {
    const ctx = await browser.newContext({ ...devices['iPhone 13'], extraHTTPHeaders: { 'x-raero-dev-host': host } });
    // nada de terceiros é carregado no teste
    await ctx.route(/^https?:\/\/(?!localhost)/, (r) => r.abort());
    ctx.on('page', (p) => {
      // só as páginas do Raero contam (a aba falsa da Aviasales não)
      const nossa = () => p.url().startsWith(base);
      p.on('console', (m) => m.type() === 'error' && nossa() && erros.push(`${host}${new URL(p.url()).pathname}: ${m.text()}`));
      p.on('pageerror', (e) => nossa() && erros.push(`${host}${new URL(p.url()).pathname}: ${e.message}`));
    });
    return ctx;
  };
  // acessibilidade (axe-core) numa tela, nos dois temas; só com E2E_AXE (caminho do axe.min.js)
  const auditorias = [];
  const axe = async (pg, nome) => {
    if (!process.env.E2E_AXE) return;
    for (const tema of ['claro', 'escuro']) {
      await pg.evaluate((t) => { if (t === 'escuro') document.documentElement.dataset.tema = 'escuro'; else delete document.documentElement.dataset.tema; }, tema);
      if (!(await pg.evaluate(() => !!window.axe))) await pg.evaluate(readFileSync(process.env.E2E_AXE, 'utf8'));
      const r = await pg.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice'] })).violations.map((v) => ({ id: v.id, n: v.nodes.length, alvos: v.nodes.slice(0, 3).map((x) => x.target.join(' ')) })));
      auditorias.push({ nome, tema, r });
      console.log(`  axe ${nome} (${tema}):`, r.length ? r.map((v) => `${v.id}: ${v.n} [${v.alvos.join(' ; ')}]`).join(' | ') : 'sem violações');
    }
    await pg.evaluate(() => { delete document.documentElement.dataset.tema; });
  };
  try {
    // 1. Lista de espera no site
    console.log('1. Lista de espera (raero.com.br)');
    const site = await novo('raero.com.br');
    const ps = await site.newPage();
    await ps.goto(`${base}/`);
    await axe(ps, 'site');
    await ps.fill('#email', EMAIL);
    await ps.fill('#route', 'Salvador → Lisboa');
    await ps.check('#consent');
    await ps.click('#form-lista button[type=submit]');
    await ps.locator('#lista-ok').waitFor({ state: 'visible' });
    confere(true, 'entrou na lista de espera');

    // 2. Convite pelo admin (API, com a senha do ambiente de teste)
    console.log('2. Convite (admin)');
    const adm = { 'x-raero-dev-host': 'admin.raero.com.br', 'x-radar': '1', 'content-type': 'application/json' };
    const login = await fetch(`${base}/api/login`, { method: 'POST', headers: adm, body: JSON.stringify({ password: 'senha-de-teste-e2e' }) });
    confere(login.ok, 'admin entrou com a senha de teste');
    const cookie = login.headers.get('set-cookie').split(';')[0];
    const lista = await (await fetch(`${base}/api/admin/lista`, { headers: { ...adm, cookie } })).json();
    // o admin mostra o e-mail mascarado; a rota identifica a pessoa do teste
    const pessoa = lista.recent?.find((r) => r.route === 'Salvador → Lisboa' && r.status === 'esperando');
    confere(pessoa && !pessoa.email.includes(EMAIL), 'a pessoa aparece na lista do admin, com e-mail mascarado');
    const conv = await (await fetch(`${base}/api/admin/convites`, { method: 'POST', headers: { ...adm, cookie }, body: JSON.stringify({ waitlistId: pessoa.id }) })).json();
    confere(conv.ok && conv.enviado, 'convite criado e e-mail enviado');
    const mail = mock.emails.find((m) => m.to === EMAIL);
    const token = /convite#t=([A-Za-z0-9_-]+)/.exec(mail?.text ?? '')?.[1];
    confere(token, 'o e-mail do convite tem o link');

    // 3. Conta criada pelo convite
    console.log('3. Conta (app.raero.com.br)');
    const app = await novo('app.raero.com.br');
    await app.grantPermissions(['notifications'], { origin: base });
    const pa = await app.newPage();
    await pa.goto(`${base}/convite#t=${token}`);
    await pa.locator('#f-convite').waitFor();
    await axe(pa, 'convite');
    await pa.check('#termos');
    await pa.click('#f-convite button[type=submit]');
    await pa.waitForURL(/\/(conta|nova-viagem)$/);
    confere(true, `conta criada (${new URL(pa.url()).pathname})`);
    const larg = await pa.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
    confere(larg, 'a tela cabe na largura do celular');

    // 4. Viagem internacional
    console.log('4. Nova viagem');
    if (!pa.url().endsWith('/nova-viagem')) await pa.goto(`${base}/nova-viagem`);
    await axe(pa, 'nova viagem');
    await pa.fill('#v-origem-busca', 'Salvador');
    await pa.click('#v-origem-lista [role=option] >> nth=0');
    await pa.fill('#v-destino-busca', 'Lisboa');
    await pa.click('#v-destino-lista [role=option] >> nth=0');
    confere(await pa.isVisible('#aviso-intl'), 'aviso honesto de viagem internacional aparece');
    confere((await pa.textContent('#pv-de')) === 'Salvador' && (await pa.textContent('#pv-para')) === 'Lisboa', 'o bilhete de prévia mostra as cidades');
    const foto = async (n) => process.env.E2E_FOTOS && pa.screenshot({ path: `${process.env.E2E_FOTOS}/nova-etapa-${n}.png`, fullPage: true });
    await foto(1);
    await pa.click('#etapa-avancar');
    confere((await pa.textContent('#etapa-contagem')).startsWith('Etapa 2 de 4'), 'etapa 2: quando');
    await pa.locator('label.mes').nth(1).click();
    await foto(2);
    await pa.click('#etapa-avancar');
    confere((await pa.textContent('#etapa-contagem')).startsWith('Etapa 3 de 4'), 'etapa 3: quem vai');
    await foto(3);
    await pa.click('#etapa-avancar');
    confere(await pa.isVisible('#salvar-viagem'), 'etapa 4: preferências e o botão de começar');
    await foto(4);
    await pa.click('#salvar-viagem');
    await pa.waitForURL(/\/conta$/);
    await pa.getByText('Salvador').first().waitFor();
    confere(true, 'viagem Salvador → Lisboa criada');
    // a frase "ligue os avisos logo abaixo" tem o cartão dos avisos logo abaixo dela
    await pa.locator('#aviso-topo + #bloco-notif').waitFor({ timeout: 10_000 });
    confere(true, 'o cartão dos avisos aparece logo abaixo do "Pronto"');

    // 5. Agendador consulta o preço (Travelpayouts falsa: R$ 1.234 por pessoa)
    console.log('5. Preço');
    mock.setPreco(1234);
    await fetch(`${base}/__scheduled?cron=*/5+*+*+*+*`);
    // SEM recarregar: a tela se atualiza sozinha ao voltar para ela (evento de visibilidade, como trocar de aba)
    const carregamentos = await pa.evaluate(() => performance.getEntriesByType('navigation').length);
    const preco = await esperar(async () => {
      await pa.waitForTimeout(5_500);
      await pa.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
      const t = await pa.locator('.preco strong').first().textContent({ timeout: 2000 });
      return t && /1\.234/.test(t) ? t : null;
    }, 'o preço da fonte não apareceu no cartão sem recarregar a página', 45_000);
    confere(true, `preço mostrado é o da fonte: ${preco.trim()} por pessoa`);
    const proxima = (await pa.locator('[data-proxima]').first().textContent()) ?? '';
    confere(/em (\d+ h( \d+ min)?|\d+ min|menos de 1 min)\.$/.test(proxima) || /Consultando agora/.test(proxima), `próxima consulta fácil de ler ("${proxima.trim()}")`);
    if (process.env.E2E_FOTOS) {
      // capturas para revisão visual (dados sintéticos do teste)
      await pa.screenshot({ path: `${process.env.E2E_FOTOS}/conta-claro.png`, fullPage: true });
      await pa.evaluate(() => { document.documentElement.dataset.tema = 'escuro'; });
      await pa.screenshot({ path: `${process.env.E2E_FOTOS}/conta-escuro.png`, fullPage: true });
      await pa.evaluate(() => { delete document.documentElement.dataset.tema; });
      await axe(pa, 'conta');
    }
    confere(await pa.evaluate((n) => performance.getEntriesByType('navigation').length === n && !!document.querySelector('#atualizado')?.textContent, carregamentos), 'apareceu sozinho, sem F5 ("Atualizado às …")');

    // 6. Link de compra: rota, data, bilhete daquele preço e SubID
    console.log('6. Link de compra');
    // o botão leva ao /api/app/ir do Raero, que responde com o endereço da Aviasales; conferimos esse endereço
    // sem abrir o site de terceiros (ele mesmo pode redirecionar e mudar o endereço, o que não é nosso)
    // o botão principal nunca pode levar a uma página inicial: tem de ser o voo (rota e data)
    const botao = pa.locator('.viagem a.btn.primario').first();
    confere((await botao.getAttribute('href')).startsWith('/api/app/ir/'), 'o botão principal é o voo na Aviasales (busca da companhia ainda não conferida)');
    confere((await botao.getAttribute('target')) === '_blank', 'o botão abre o site de compra em outra aba');
    const href = new URL(await botao.getAttribute('href'), base).href;
    const ida = await app.request.get(href, { maxRedirects: 0 });
    confere(ida.status() === 302 || ida.status() === 303 || ida.status() === 307, `o Raero redireciona para a compra (HTTP ${ida.status()})`);
    const oficial = new URL(ida.headers()['location']);
    confere(oficial.origin === 'https://tp.media' && oficial.pathname === '/r', `passa pelo rastreador oficial da Travelpayouts (${oficial.origin}${oficial.pathname})`);
    confere(/^t\d+$/.test(oficial.searchParams.get('sub_id') ?? '') && oficial.searchParams.get('marker') === '12345' && oficial.searchParams.get('trs') === '608860', `com marker, projeto e sub_id da viagem (${oficial.searchParams.get('sub_id')})`);
    const u = new URL(oficial.searchParams.get('u'));
    confere(u.hostname === 'www.aviasales.com', 'abre a Aviasales');
    confere(u.searchParams.get('currency') === 'brl', 'pede reais');
    confere(/^\/search\/SSA15\d{2}LIS\d{1,3}$/.test(u.pathname), `na rota e na data da viagem (${u.pathname})`);
    confere(u.searchParams.get('t') === 'SINTETICO_E2E', `com o bilhete daquele preço (${u.search})`);
    confere(!u.searchParams.has('marker'), 'o destino vai sem marker (o rastreador acrescenta o marker com o identificador do clique)');

    // 7. Notificação simulada: o service worker recebe um push no formato do aviso de queda
    console.log('7. Notificação');
    const cdp = await app.newCDPSession(pa);
    const regs = [];
    cdp.on('ServiceWorker.workerRegistrationUpdated', (e) => regs.push(...e.registrations));
    await cdp.send('ServiceWorker.enable');
    await pa.evaluate(() => navigator.serviceWorker.register('/sw.js').then(() => navigator.serviceWorker.ready));
    const reg = await esperar(async () => regs.find((r) => r.scopeURL.startsWith(base) && !r.isDeleted), 'service worker não registrou');
    const msg = { title: 'Salvador → Lisboa: caiu 10%', body: 'Agora R$ 1.110 por pessoa (sintético)', url: '/conta#viagem-1', tag: 'viagem-1' };
    await pa.evaluate(() => {
      window.__mensagensSW = [];
      navigator.serviceWorker.addEventListener('message', (e) => window.__mensagensSW.push(e.data));
    });
    await cdp.send('ServiceWorker.deliverPushMessage', { origin: new URL(base).origin, registrationId: reg.registrationId, data: JSON.stringify(msg) });
    const notas = await esperar(
      () => pa.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map((n) => ({ title: n.title, url: n.data?.url }))).then((l) => (l.length ? l : null)),
      'a notificação não apareceu',
    );
    confere(notas[0].title === msg.title && notas[0].url === msg.url, 'notificação mostrada e leva para a viagem');
    const recebeu = await esperar(() => pa.evaluate(() => window.__mensagensSW.some((m) => m && m.tipo === 'aviso')), 'a tela aberta não foi avisada do push');
    confere(recebeu, 'a tela aberta recebe o aviso do push e se atualiza na hora');

    // 8. Console sem erros em todo o fluxo
    confere(erros.length === 0, `console sem erros${erros.length ? `: ${[...new Set(erros)].slice(0, 5).join(' | ')}` : ''}`);
  } finally {
    await browser.close();
  }
}
