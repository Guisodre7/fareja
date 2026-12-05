/* Raero — admin (JS puro, sem build). Só lê métricas e opera fontes; nenhum segredo aqui. */
'use strict';

const $ = (s, el = document) => el.querySelector(s);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const TZ = 'America/Sao_Paulo';
const fmtInt = (n) => new Intl.NumberFormat('pt-BR').format(n ?? 0);
const fmtPct = (r) => (r === null || r === undefined ? '—' : `${new Intl.NumberFormat('pt-BR', { maximumFractionDigits: r < 0.1 ? 1 : 0 }).format(r * 100)}%`);
const fmtBrl = (v) => (v === null || v === undefined ? '—' : new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }).format(v));
const fmtDataHora = (iso) => (iso ? new Intl.DateTimeFormat('pt-BR', { timeZone: TZ, day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(iso)) : '—');
const fmtData = (d) => (d ? new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', day: '2-digit', month: 'short' }).format(new Date(`${d.slice(0, 10)}T12:00:00Z`)).replace('.', '') : '—');
const fmtHoras = (h) => (h === null || h === undefined ? '—' : h < 48 ? `${Math.round(h)} h` : `${new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 }).format(h / 24)} dias`);
const rota = (k) => esc(String(k ?? '').replace('-', ' → '));

const state = { me: null, section: 'visao-geral' };

async function api(path, opts = {}) {
  const res = await fetch(path, {
    method: opts.method ?? 'GET',
    headers: { 'content-type': 'application/json', 'x-radar': '1' },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
    credentials: 'same-origin',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const e = new Error(data.error || `Erro ${res.status}`);
    e.status = res.status;
    throw e;
  }
  return data;
}

// ---------- entrada ----------

function show(id) {
  for (const x of ['entrada', 'sem-permissao', 'app']) $(`#${x}`).hidden = x !== id;
}

async function start() {
  try {
    state.me = await api('/api/admin/me');
  } catch (e) {
    if (e.status === 403) {
      show('sem-permissao');
      return;
    }
    show('entrada');
    if (matchMedia('(pointer: fine)').matches) $('#entrada-senha').focus();
    return;
  }
  $('#quem-email').textContent = state.me.via === 'access' ? state.me.email : 'Entrou com a senha';
  if (state.me.via === 'senha') {
    // sem o Access, "Sair" encerra a sessão da senha: é uma ação, então vira botão
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'link small';
    btn.id = 'sair';
    btn.textContent = 'Sair';
    btn.addEventListener('click', async () => {
      await api('/api/logout', { method: 'POST' }).catch(() => {});
      location.reload();
    });
    $('#sair').replaceWith(btn);
  }
  $('#link-viagens').href = state.me.appReady ? 'https://app.raero.com.br/viagens/' : '/painel/';
  show('app');
  route();
  atualizarContadores();
}

$('#entrada-form').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const btn = ev.submitter;
  btn.disabled = true;
  $('#entrada-erro').textContent = '';
  try {
    await api('/api/login', { method: 'POST', body: { password: $('#entrada-senha').value } });
    await start();
  } catch (e) {
    $('#entrada-erro').textContent = e.message;
  } finally {
    btn.disabled = false;
  }
});

// ---------- navegação ----------

const SECTIONS = {
  hoje: renderHoje,
  conversas: renderConversas,
  quadro: renderQuadro,
  organograma: renderOrganograma,
  atas: renderAtas,
  'visao-geral': renderVisaoGeral,
  fase0: renderFase0,
  lista: renderLista,
  convites: renderConvites,
  campanhas: renderCampanhas,
  usuarios: renderUsuarios,
  cliques: renderCliques,
  fontes: renderFontes,
  agendador: renderAgendador,
  auditoria: renderAuditoria,
};

function route() {
  const [id, param] = location.hash.slice(1).split('/');
  state.section = SECTIONS[id] ? id : 'hoje';
  state.param = param ? decodeURIComponent(param) : null;
  for (const a of document.querySelectorAll('#nav a')) {
    if (a.getAttribute('href') === `#${state.section}`) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
  const main = $('#conteudo');
  main.innerHTML = '<p class="carregando">Carregando…</p>';
  SECTIONS[state.section](main).then(() => posicionarMarcadores(main)).catch((e) => {
    main.innerHTML = `<div class="aviso" role="alert">Não foi possível carregar esta seção agora (${esc(e.message)}). Recarregue a página para tentar de novo.</div>`;
  });
}
window.addEventListener('hashchange', () => {
  route();
  $('#conteudo').focus({ preventScroll: true });
});

const cabeca = (titulo, frase) => `<header class="cabeca"><h1>${esc(titulo)}</h1>${frase ? `<p class="muted">${frase}</p>` : ''}</header>`;

function estadoAgendador(s) {
  if (s.minutesAgo === null) return '<span class="estado neutro">Ainda não rodou</span>';
  if (s.healthy) return `<span class="estado ok">Funcionando</span> <span class="small muted">última batida há ${fmtInt(s.minutesAgo)} min</span>`;
  return `<span class="estado ruim">Parado</span> <span class="small muted">sem rodar há ${fmtInt(s.minutesAgo)} min</span>`;
}

const ESTADO_FONTE = {
  ok: ['ok', 'Funcionando'],
  erro: ['atencao', 'Com erro'],
  pausada: ['ruim', 'Pausada'],
  sem_credencial: ['neutro', 'Sem credencial'],
  desativada: ['neutro', 'Desligada'],
  incompativel: ['neutro', 'Não se aplica'],
  nunca_consultada: ['neutro', 'Ainda não consultada'],
};
const estadoFonte = (s) => {
  const [cls, txt] = ESTADO_FONTE[s] ?? ['neutro', s];
  return `<span class="estado ${cls}">${esc(txt)}</span>`;
};

// ---------- régua da Fase 0 ----------

/** Posiciona os marcadores da régua (CSSOM: permitido pela CSP, diferente de style="" no HTML). */
function posicionarMarcadores(root) {
  root.querySelectorAll('.marcador[data-pos]').forEach((m) => {
    m.style.left = `${m.dataset.pos}%`;
  });
  // tabelas largas rolam de lado no celular: a área precisa receber foco pelo teclado
  root.querySelectorAll('.rolagem').forEach((el) => {
    el.tabIndex = 0;
    el.setAttribute('role', 'region');
    const cab = el.classList.contains('md-tabela') ? `Tabela: ${[...el.querySelectorAll('th')].map((t) => t.textContent).join(', ')}` : null;
    el.setAttribute('aria-label', cab || el.querySelector('caption')?.textContent || el.closest('section')?.querySelector('h2')?.textContent || 'Tabela');
  });
}

/** A régua mede só o que o produto atende: quem começa a acompanhar com 7 dias ou mais até a partida. */
function regua(thresholds, goal) {
  const max = Math.max(0.4, ...thresholds.flatMap((t) => [t.atende.closed.rate ?? 0, t.atende.open.rate ?? 0]).map((r) => Math.ceil((r * 1.15) / 0.1) * 0.1));
  const W = 1000;
  const x = (r) => (Math.min(r, max) / max) * W;
  const linhas = thresholds.map((t) => {
    const fechado = t.atende.closed.rate;
    const aberto = t.atende.open.rate;
    const principal = fechado ?? aberto;
    const desc = `Queda de ${t.pct}% ou mais, com 7 dias ou mais de antecedência: ${fechado !== null ? `${fmtPct(fechado)} com janelas fechadas` : 'sem janelas fechadas ainda'}; ${aberto !== null ? `pelo menos ${fmtPct(aberto)} parcial` : 'sem parcial'}; meta ${fmtPct(goal)}.`;
    return `
      <div class="regua-linha">
        <span class="rotulo">Queda de ${t.pct}%</span>
        <div class="trilha"><svg viewBox="0 -14 ${W} 44" preserveAspectRatio="none" role="img" aria-label="${esc(desc)}">
          <title>${esc(desc)}</title>
          <line class="trilho" x1="0" y1="10" x2="${W}" y2="10"/>
          ${principal !== null ? `<line class="alcance" x1="0" y1="10" x2="${x(principal)}" y2="10"/>` : ''}
          <line class="meta" x1="${x(goal)}" y1="-6" x2="${x(goal)}" y2="26"/>
        </svg>
        ${aberto !== null ? `<span class="marcador anel" data-pos="${(x(aberto) / W) * 100}" aria-hidden="true"></span>` : ''}
        ${fechado !== null ? `<span class="marcador ponto" data-pos="${(x(fechado) / W) * 100}" aria-hidden="true"></span>` : ''}</div>
        <span class="valor"><b>${fechado !== null ? fmtPct(fechado) : aberto !== null ? `≥ ${fmtPct(aberto)}` : '—'}</b><span class="small muted">${fechado !== null ? `${fmtInt(t.atende.closed.activations)} ativações` : 'parcial (piso)'}</span></span>
      </div>`;
  });
  return `
    <div class="regua">${linhas.join('')}</div>
    <div class="legenda-regua">
      <span><i class="cheio"></i>Janelas fechadas (a data já partiu: número definitivo)</span>
      <span><i class="vazio"></i>Parcial: datas que ainda não partiram. É um piso: só pode subir até a partida.</span>
      <span>Só quem começa a acompanhar com 7 dias ou mais de antecedência. Linha tracejada: meta de ${fmtPct(goal)}. A régua vai até ${fmtPct(max)}.</span>
    </div>`;
}

function fraseFase0(thresholds) {
  const t10 = thresholds.find((t) => t.pct === 10);
  const t5 = thresholds.find((t) => t.pct === 5);
  const usa = (t) => t && (t.atende.closed.rate ?? t.atende.open.rate) !== null;
  const t = usa(t5) ? t5 : usa(t10) ? t10 : null;
  if (!t) return 'Ainda não há medição suficiente com 7 dias ou mais de antecedência: as rotas de medição precisam de alguns dias de coleta.';
  const fechado = t.atende.closed.activations >= 30 && t.atende.closed.rate !== null;
  if (fechado) {
    const n = Math.round(t.atende.closed.rate * 100);
    return `Para quem começa a acompanhar com <b>7 dias ou mais</b> de antecedência, em <b>${n} de cada 100</b> vezes o menor preço caiu <b>${t.pct}% ou mais</b> antes da partida.`;
  }
  const r = t.atende.open.rate ?? t.atende.closed.rate;
  const n = Math.round(r * 100);
  return `Até agora, para quem começa a acompanhar com <b>7 dias ou mais</b> de antecedência, o menor preço já caiu <b>${t.pct}% ou mais</b> em <b>pelo menos ${n} de cada 100</b> vezes. <span class="muted">Número parcial: a maior parte dessas datas ainda não partiu, e o número só pode subir até lá. Sem selo de meta enquanto não houver 30 ativações com a data já partida nessa faixa (hoje: ${fmtInt(t.atende.closed.activations)}).</span>`;
}

const FAIXAS = { '0-6': '0 a 6 dias', '7-20': '7 a 20 dias', '21-60': '21 a 60 dias', '61+': '61 dias ou mais' };

/** Tabela por antecedência: mostra de onde vem o número e por que a última hora não conta. */
function tabelaAntecedencia(thresholds) {
  const t5 = thresholds.find((t) => t.pct === 5);
  const t10 = thresholds.find((t) => t.pct === 10);
  if (!t5?.byLead) return '';
  const cel = (r, fechado) => (r.rate === null ? '<td class="n">—</td>' : `<td class="n">${fechado ? '' : '≥ '}${fmtPct(r.rate)} <span class="small muted">(${fmtInt(r.results)} de ${fmtInt(r.activations)})</span></td>`);
  const linhas = t5.byLead
    .map((b, i) => {
      const b10 = t10.byLead[i];
      const atende = b.band !== '0-6';
      return `<tr${atende ? '' : ' class="muted"'}><th scope="row">${FAIXAS[b.band]}${atende ? '' : ' <span class="small">(última hora: fora do produto)</span>'}</th>${cel(b.closed, true)}${cel(b.open, false)}${cel(b10.closed, true)}${cel(b10.open, false)}</tr>`;
    })
    .join('');
  return `
    <div class="superficie rolagem">
      <table>
        <caption>Taxa de queda por antecedência (dias entre começar a acompanhar e a partida). Fechadas: a data já partiu. Parcial: ainda não partiu (piso).</caption>
        <thead><tr><th>Antecedência</th><th class="n">Caiu 5%, fechadas</th><th class="n">Caiu 5%, parcial</th><th class="n">Caiu 10%, fechadas</th><th class="n">Caiu 10%, parcial</th></tr></thead>
        <tbody>${linhas}</tbody>
      </table>
    </div>`;
}

/** As três medidas lado a lado (ADR 0019), por antecedência, cada uma com a sua frase e o horizonte. */
function tresMedidas(d) {
  const m = d.medidas;
  if (!m) return '';
  const t5 = d.thresholds.find((t) => t.pct === 5);
  const cel = (r) => (r.closed.activations ? `${fmtPct(r.closed.rate)} <span class="small muted">(${fmtInt(r.closed.results)} de ${fmtInt(r.closed.activations)}, fechadas)</span>` : r.open.rate !== null ? `≥ ${fmtPct(r.open.rate)} <span class="small muted">(${fmtInt(r.open.results)} de ${fmtInt(r.open.activations)}, parcial)</span>` : '—');
  // Hora boa: só com janelas fechadas, e sempre ao lado da linha de base sem sinal (parecer da Receita).
  const hbFechadas = m.horaBoa.janelas.closed.janelas;
  const hbPronta = hbFechadas >= 30;
  const celHb = (r, r0) => (r.closed.activations ? `${fmtPct(r.closed.rate)} <span class="small muted">(${fmtInt(r.closed.results)} de ${fmtInt(r.closed.activations)}; sem sinal: ${r0.closed.rate === null ? '—' : fmtPct(r0.closed.rate)})</span>` : '—');
  const linhas = t5.byLead
    .map((b, i) => `<tr${b.band === '0-6' ? ' class="muted"' : ''}><th scope="row">${FAIXAS[b.band]}</th><td>${cel(b)}</td><td>${cel(m.flex.byLead[i])}</td>${hbPronta ? `<td>${celHb(m.horaBoa.byLead[i], m.horaBoa.linhaDeBase.byLead[i])}</td>` : ''}</tr>`)
    .join('');
  const jf = m.flex.janelas;
  return `
    <section class="secao" aria-labelledby="t-tres">
      <h2 id="t-tres">Três medidas, lado a lado</h2>
      <p class="small muted">Horizonte de observação: <b>${fmtInt(m.horizonteDias)} ${m.horizonteDias === 1 ? 'dia' : 'dias'}</b> de medição. Com tão pouco tempo, quase nenhuma data partiu: os números são parciais e <b>não se comparam com a meta</b> ainda.</p>
      ${d.truncado ? '<p class="small"><span class="estado atencao">Atenção</span> A medição passou do teto de linhas carregadas: rotas do fim da lista ficaram fora destas contas. Avisar o engenheiro.</p>' : ''}
      <ul class="small medidas-frases">
        <li><b>Data fixa:</b> o preço daquela data caiu 5% ou mais depois de começar a acompanhar.</li>
        <li><b>Com flexibilidade:</b> o menor preço da janela de ±3 dias (todos os aeroportos da cidade) caiu 5% ou mais e pelo menos R$ 50 por pessoa. Janelas distintas (rota + data acompanhada, 7+ dias; janelas vizinhas dividem datas): ${fmtInt(jf.closed.comAcerto)} de ${fmtInt(jf.closed.janelas)} fechadas e ${fmtInt(jf.open.comAcerto)} de ${fmtInt(jf.open.janelas)} abertas com queda. Economia mediana (um valor por janela): <b>${m.flex.economiaMedianaPorPessoa === null ? '—' : fmtBrl(m.flex.economiaMedianaPorPessoa)}</b> por pessoa, <b>${m.flex.economiaMedianaGrupo4 === null ? '—' : fmtBrl(m.flex.economiaMedianaGrupo4)}</b> para 4.</li>
        <li><b>Acerto da "hora boa":</b> quando o preço estava entre os 25% mais baixos já medidos na janela, ele não caiu 5% depois; ao lado, o mesmo acerto sem sinal nenhum. ${hbPronta ? '' : `Aparece aqui com 30 janelas fechadas (rota e data já partida); hoje: <b>${fmtInt(hbFechadas)}</b>. `}${fmtInt(m.horaBoa.semAmostra)} casos ficaram fora por falta de amostra (mínimo de 12 preços medidos).</li>
      </ul>
      <div class="superficie rolagem">
        <table>
          <caption>Por antecedência (dias entre começar a acompanhar e a partida). Fechadas: a data já partiu.</caption>
          <thead><tr><th>Antecedência</th><th>Data fixa</th><th>Com flexibilidade</th>${hbPronta ? '<th>Acerto da "hora boa"</th>' : ''}</tr></thead>
          <tbody>${linhas}</tbody>
        </table>
      </div>
    </section>`;
}

function evolucao(d) {
  const dias = (d.evolucao || []).filter((x) => [x.fixa5, x.flex5, x.fixa10, x.flex10].some((r) => r && r.activations));
  if (!dias.length) return '';
  const cel = (r) => (r ? `${fmtPct(r.rate)} <span class="small muted">(${fmtInt(r.results)} de ${fmtInt(r.activations)})</span>` : '—');
  const linhas = dias
    .slice()
    .reverse()
    .map((x) => `<tr><th scope="row">${esc(x.dia.split('-').reverse().join('/').replace(/\/20(\d\d)$/, '/$1'))}${x.truncado ? ' <span class="small">(com corte)</span>' : ''}</th><td>${cel(x.fixa5)}</td><td>${cel(x.flex5)}</td><td>${cel(x.fixa10)}</td><td>${cel(x.flex10)}</td></tr>`)
    .join('');
  return `
    <section class="secao" aria-labelledby="t-evolucao">
      <h2 id="t-evolucao">Evolução dia a dia</h2>
      <p class="small muted">Cada linha é o que a medição sabia até o fim daquele dia (hoje: até a última hora). Só 7 dias ou mais de antecedência, fechadas e parciais somadas. Parcial ainda pode subir.</p>
      <div class="superficie rolagem">
        <table>
          <caption>Taxa de resultado por dia: data fixa e com flexibilidade (±3 dias, mínimo de R$ 50 por pessoa), queda de 5% e de 10%.</caption>
          <thead><tr><th>Dia</th><th>Data fixa, 5%</th><th>Flexível, 5%</th><th>Data fixa, 10%</th><th>Flexível, 10%</th></tr></thead>
          <tbody>${linhas}</tbody>
        </table>
      </div>
    </section>`;
}

const VEREDITO = {
  acima: '<span class="estado ok">Acima da meta</span>',
  abaixo: '<span class="estado atencao">Abaixo da meta</span>',
  sem_dados: '<span class="estado neutro">Sem selo: amostra ainda pequena</span>',
};

// ---------- gráfico de barras ----------

function barras(points, { label, fmtX }) {
  const W = 600;
  const H = 140;
  const max = Math.max(1, ...points.map((p) => p.count));
  const bw = W / points.length;
  const gap = Math.min(6, bw * 0.25);
  const rects = points
    .map((p, i) => {
      const h = (p.count / max) * (H - 20);
      return `<rect class="barra" x="${i * bw + gap / 2}" y="${H - h}" width="${Math.max(1, bw - gap)}" height="${Math.max(h, p.count ? 2 : 0)}" rx="3"><title>${esc(fmtX(p.key))}: ${fmtInt(p.count)}</title></rect>`;
    })
    .join('');
  const ticks = [0, Math.floor(points.length / 2), points.length - 1].map((i) => `<span>${esc(fmtX(points[i].key))}</span>`).join('');
  const linhas = points.map((p) => `<tr><td>${esc(fmtX(p.key))}</td><td class="n">${fmtInt(p.count)}</td></tr>`).join('');
  return `
    <div class="barras">
      <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${esc(label)}">
        <line class="base" x1="0" y1="${H}" x2="${W}" y2="${H}"/>${rects}
      </svg>
      <div class="rotulos-x" aria-hidden="true">${ticks}</div>
      <details class="tabela-equivalente"><summary>Ver em tabela</summary>
        <div class="rolagem"><table><thead><tr><th>Período</th><th class="n">Quantidade</th></tr></thead><tbody>${linhas}</tbody></table></div>
      </details>
    </div>`;
}

// ---------- seções ----------

async function renderVisaoGeral(main) {
  const d = await api('/api/admin/visao-geral');
  const sources = d.sources
    .map((s) => `<tr><td>${esc(s.name)}</td><td>${estadoFonte(s.state)}</td></tr>`)
    .join('');
  main.innerHTML = `
    ${cabeca('Visão geral', 'A medição da Fase 0 e a saúde da operação, num lugar só.')}
    <section class="superficie" aria-labelledby="t-portao">
      <h2 id="t-portao" class="small muted">Taxa de resultado da Fase 0</h2>
      <p class="regua-frase">${fraseFase0(d.thresholds)}</p>
      ${regua(d.thresholds, d.goal)}
      <p class="small muted vereditos">
        ${d.thresholds.map((t) => `Queda de ${t.pct}%: ${VEREDITO[t.verdict]}`).join(' ')}${d.truncado ? ' <span class="estado atencao">Contas com corte de dados</span>' : ''}
      </p>
    </section>
    <section class="secao" aria-labelledby="t-antecedencia">
      <h2 id="t-antecedencia">Por antecedência</h2>
      ${tabelaAntecedencia(d.thresholds)}
    </section>
    <section class="secao" aria-labelledby="t-num">
      <h2 id="t-num">Números</h2>
      <div class="numeros">
        <div class="numero"><b>${fmtInt(d.waitlist.total)}</b><span>na lista de espera (${fmtInt(d.waitlist.last7d)} nos últimos 7 dias)</span></div>
        <div class="numero"><b>${fmtInt(d.clicks.last30d)}</b><span>cliques em ofertas nos últimos 30 dias</span></div>
        <div class="numero"><b>${fmtHoras(d.drops.medianHours)}</b><span>duração típica de um preço que caiu (mediana de ${fmtInt(d.drops.count)})</span></div>
        <div class="numero"><b>${fmtInt(d.observations)}</b><span>mudanças de preço registradas${d.since ? ` desde ${fmtData(d.since)}` : ''}</span></div>
      </div>
    </section>
    <section class="secao" aria-labelledby="t-app">
      <h2 id="t-app">App (Alfa)</h2>
      <div class="numeros">
        <div class="numero"><b>${fmtInt(d.app.users)}</b><span>pessoas com conta</span></div>
        <div class="numero"><b>${fmtInt(d.app.trips)}</b><span>viagens sendo acompanhadas</span></div>
        <div class="numero"><b>${fmtInt(d.app.targets)}</b><span>consultas compartilhadas (rota e mês)</span></div>
        <div class="numero"><b>${fmtInt(d.app.alerts7d)}</b><span>avisos de preço nos últimos 7 dias</span></div>
      </div>
    </section>
    <section class="secao" aria-labelledby="t-op">
      <h2 id="t-op">Operação</h2>
      <div class="superficie">
        <p>Agendador: ${estadoAgendador(d.scheduler)}</p>
        <div class="rolagem"><table><caption>Fontes de preço</caption><thead><tr><th>Fonte</th><th>Situação</th></tr></thead><tbody>${sources}</tbody></table></div>
      </div>
    </section>`;
}

async function renderFase0(main) {
  const d = await api('/api/admin/fase0');
  const rows = d.routes
    .map(
      (r) => `<tr>
        <th scope="row">${rota(r.route)}</th>
        <td class="n">${fmtInt(r.dates)}</td>
        <td class="n">${fmtInt(r.points)}</td>
        <td class="n">${fmtPct(r.rate5.closed.rate ?? r.rate5.open.rate)}${r.rate5.closed.rate === null && r.rate5.open.rate !== null ? ' <span class="small muted">parcial</span>' : ''}</td>
        <td class="n">${fmtPct(r.rate10.closed.rate ?? r.rate10.open.rate)}${r.rate10.closed.rate === null && r.rate10.open.rate !== null ? ' <span class="small muted">parcial</span>' : ''}</td>
        <td class="n">${fmtHoras(r.dropMedianHours)}</td>
        <td class="n">${fmtBrl(r.currentMinPerPax)}</td>
        <td class="n">${fmtDataHora(r.lastObservedAt)}</td>
      </tr>`,
    )
    .join('');
  const t = (pct) => d.thresholds.find((x) => x.pct === pct);
  const det = (x) => `${fmtInt(x.atende.closed.results)} de ${fmtInt(x.atende.closed.activations)} (fechadas) e ${fmtInt(x.atende.open.results)} de ${fmtInt(x.atende.open.activations)} (parcial, piso)`;
  main.innerHTML = `
    ${cabeca('Fase 0', 'Simula alguém começando a acompanhar cada rota e data, em cada dia medido, e conta se o menor preço caiu depois disso e antes da partida. Fonte: preços em cache da Travelpayouts (indicativos).')}
    <section class="superficie">
      <p class="regua-frase">${fraseFase0(d.thresholds)}</p>
      ${regua(d.thresholds, d.goal)}
    </section>
    <section class="secao">
      <h2>Por antecedência</h2>
      ${tabelaAntecedencia(d.thresholds)}
    </section>
    ${tresMedidas(d)}
    ${evolucao(d)}
    <section class="secao">
      <h2>Como o número é feito</h2>
      <div class="numeros">
        <div class="numero"><b>${fmtInt(d.series)}</b><span>combinações de rota e data</span></div>
        <div class="numero"><b>${fmtInt(d.observations)}</b><span>mudanças de preço registradas</span></div>
        <div class="numero"><b>${fmtHoras(d.drops.medianHours)}</b><span>duração típica de uma queda (${fmtInt(d.drops.ongoing)} ainda valendo)</span></div>
      </div>
      <p class="small muted secao-nota">Queda de 5%: ${det(t(5))}. Queda de 10%: ${det(t(10))}. Contando só 7 dias ou mais de antecedência. Sem selo enquanto houver menos de 30 ativações com a data já partida nessa faixa.</p>
    </section>
    <section class="secao">
      <h2>Por rota</h2>
      <div class="superficie rolagem">
        <table>
          <caption>Preço por pessoa, 1 adulto, ida. Taxas só com 7 dias ou mais de antecedência: fechadas quando existem; senão, parciais (piso).</caption>
          <thead><tr><th>Rota</th><th class="n">Datas</th><th class="n">Mudanças</th><th class="n">Caiu 5%</th><th class="n">Caiu 10%</th><th class="n">Duração da queda</th><th class="n">Menor preço agora</th><th class="n">Última coleta</th></tr></thead>
          <tbody>${rows || '<tr><td colspan="8" class="vazio-txt">Nenhuma rota medida ainda.</td></tr>'}</tbody>
        </table>
      </div>
    </section>`;
}

async function renderLista(main) {
  const d = await api('/api/admin/lista');
  const rotas = d.topRoutes.map((r) => `<tr><td>${esc(r.route)}</td><td class="n">${fmtInt(r.count)}</td></tr>`).join('');
  const dono = state.me?.role === 'dono';
  const situacao = (r) =>
    r.status === 'conta' ? '<span class="estado ok">Tem conta</span>' : r.status === 'convidado' ? '<span class="estado neutro">Convidado</span>' : dono ? `<button class="btn pequeno" data-convidar="${r.id}">Convidar</button>` : '<span class="estado neutro">Esperando</span>';
  const recentes = d.recent
    .map((r) => `<tr><td>${esc(r.email)}</td><td>${esc(r.route ?? '—')}</td><td class="n">${fmtDataHora(r.createdAt)}</td><td class="small muted">${esc(r.consentVersion ?? '—')}</td><td>${situacao(r)}</td></tr>`)
    .join('');
  main.innerHTML = `
    ${cabeca('Lista de espera', 'Quem pediu para ser avisado quando abrir a vaga, pela página raero.com.br.')}
    <div class="numeros">
      <div class="numero"><b>${fmtInt(d.total)}</b><span>pessoas na lista</span></div>
      <div class="numero"><b>${fmtInt(d.last7d)}</b><span>entraram nos últimos 7 dias</span></div>
      <div class="numero"><b>${fmtInt(d.withRoute)}</b><span>disseram qual rota querem</span></div>
    </div>
    <section class="secao">
      <h2>Entradas por semana</h2>
      <div class="superficie">${barras(d.weeks.map((w) => ({ key: w.week, count: w.count })), { label: 'Entradas na lista de espera por semana, últimas 12 semanas', fmtX: (k) => `sem. de ${fmtData(k)}` })}</div>
    </section>
    <section class="secao">
      <h2>Rotas mais pedidas</h2>
      <div class="superficie rolagem"><table><caption>Como as pessoas escreveram (texto livre, em minúsculas).</caption><thead><tr><th>Rota</th><th class="n">Pedidos</th></tr></thead><tbody>${rotas || '<tr><td colspan="2" class="vazio-txt">Ninguém informou rota ainda.</td></tr>'}</tbody></table></div>
    </section>
    <section class="secao">
      <h2>Quem está na lista</h2>
      <div class="superficie rolagem"><table><caption>Mais recentes primeiro. E-mails mascarados; a versão mostra qual texto de consentimento a pessoa aceitou. O convite chega por e-mail e vale 7 dias.</caption><thead><tr><th>E-mail</th><th>Rota</th><th class="n">Quando</th><th>Consentimento</th><th>Situação</th></tr></thead><tbody>${recentes || '<tr><td colspan="5" class="vazio-txt">Lista vazia.</td></tr>'}</tbody></table></div>
    </section>`;
  ligarConvites(main);
}

function ligarConvites(main) {
  main.querySelectorAll('[data-convidar]').forEach((b) =>
    b.addEventListener('click', async () => {
      b.disabled = true;
      b.textContent = 'Convidando…';
      try {
        const r = await api('/api/admin/convites', { method: 'POST', body: { waitlistId: Number(b.dataset.convidar) } });
        b.outerHTML = r.enviado ? '<span class="estado ok">Convite enviado</span>' : `<span class="estado atencao">Criado, e-mail não enviado</span> <span class="small muted">${esc(r.erro ?? '')}</span>`;
      } catch (e) {
        b.disabled = false;
        b.textContent = 'Convidar';
        b.insertAdjacentHTML('afterend', ` <span class="erro" role="alert">${esc(e.message)}</span>`);
      }
    }),
  );
}

const SIT_CONVITE = { aceito: ['ok', 'Aceito'], enviado: ['neutro', 'Enviado'], nao_enviado: ['atencao', 'E-mail não enviado'], vencido: ['neutro', 'Vencido'] };

async function renderConvites(main) {
  const d = await api('/api/admin/convites');
  const rows = d.invites
    .map((i) => {
      const [cls, txt] = SIT_CONVITE[i.status] ?? ['neutro', i.status];
      return `<tr><td>${esc(i.email)}</td><td class="n">${fmtDataHora(i.createdAt)}</td><td><span class="estado ${cls}">${esc(txt)}</span>${i.sendError ? ` <span class="small muted">${esc(i.sendError)}</span>` : ''}</td><td class="n">${fmtDataHora(i.expiresAt)}</td><td class="small">${esc(i.createdBy)}</td></tr>`;
    })
    .join('');
  main.innerHTML = `
    ${cabeca('Convites', 'A Alfa é só por convite. Convide pela lista de espera; a pessoa recebe um link por e-mail, cria a conta e já entra.')}
    ${d.emailConfigured ? '' : '<p class="aviso" role="status">O envio de e-mail ainda não está ligado (falta a chave da Brevo). Convites criados agora ficam registrados como "e-mail não enviado".</p>'}
    ${d.emailConfigured && state.me?.role === 'dono' ? `<section class="superficie secao-nota"><h2>Conferir os e-mails</h2><p class="small muted">Manda para o seu e-mail os 5 modelos (entrada, confirmação, convite, boas-vindas e "acompanhar junto"), com "[TESTE]" no assunto, para você ver no Gmail, no Outlook e no modo escuro.</p><p class="secao-nota"><button class="btn" id="emails-teste">Enviar e-mails de teste para mim</button> <span id="emails-teste-msg" class="small" role="status"></span></p></section>` : ''}
    <div class="numeros secao-nota">
      <div class="numero"><b>${fmtInt(d.users)}</b><span>pessoas com conta</span></div>
      <div class="numero"><b>${fmtInt(d.invites.filter((i) => i.status === 'enviado').length)}</b><span>convites esperando resposta</span></div>
    </div>
    <section class="secao">
      <h2>Convites enviados</h2>
      <div class="superficie rolagem"><table><caption>Os 200 mais recentes. Para convidar alguém, use a seção Lista de espera.</caption><thead><tr><th>E-mail</th><th class="n">Criado</th><th>Situação</th><th class="n">Vale até</th><th>Por</th></tr></thead><tbody>${rows || '<tr><td colspan="5" class="vazio-txt">Nenhum convite ainda.</td></tr>'}</tbody></table></div>
    </section>`;
  ligarEmailsTeste(main);
}

const taxa = (a, b) => (b ? fmtPct(a / b) : '—');

async function renderCampanhas(main) {
  const d = await api('/api/admin/campanhas');
  const nome = (v) => (v ? esc(v) : '<span class="muted">sem campanha</span>');
  const rows = d.campanhas
    .map(
      (c) => `<tr><td>${nome(c.source)}</td><td>${nome(c.medium)}</td><td>${nome(c.campaign)}</td>
        <td class="n">${fmtInt(c.cadastros)}</td><td class="n">${fmtInt(c.convidados)}</td><td class="n">${fmtInt(c.contas)}</td>
        <td class="n">${fmtInt(c.ativados)}</td><td class="n">${taxa(c.ativados, c.cadastros)}</td><td class="n">${fmtInt(c.cliques)}</td></tr>`,
    )
    .join('');
  const cont = d.conteudos.map((c) => `<tr><td>${nome(c.campaign)}</td><td>${esc(c.content)}</td><td class="n">${fmtInt(c.cadastros)}</td></tr>`).join('');
  const i = d.indicacao;
  main.innerHTML = `
    ${cabeca('Campanhas', 'De onde veio cada cadastro, pelos parâmetros utm_* do link. Ativou = criou pelo menos 1 viagem e ligou o aviso no celular. O custo de cada campanha fica no painel do anúncio: divida pelo número de ativados.')}
    <section class="superficie rolagem"><table><caption>Por campanha (as 100 maiores)</caption><thead><tr><th>Origem</th><th>Meio</th><th>Campanha</th><th class="n">Cadastros</th><th class="n">Convidados</th><th class="n">Contas</th><th class="n">Ativados</th><th class="n">Ativados / cadastros</th><th class="n">Cliques em ofertas</th></tr></thead><tbody>${rows || '<tr><td colspan="9" class="vazio-txt">Nenhum cadastro ainda.</td></tr>'}</tbody></table></section>
    <section class="secao">
      <h2>Por criativo (utm_content)</h2>
      <div class="superficie rolagem"><table><thead><tr><th>Campanha</th><th>Criativo</th><th class="n">Cadastros</th></tr></thead><tbody>${cont || '<tr><td colspan="3" class="vazio-txt">Nenhum link com utm_content ainda.</td></tr>'}</tbody></table></div>
    </section>
    <section class="secao">
      <h2>Indicação dentro do app</h2>
      <div class="numeros">
        <div class="numero"><b>${fmtInt(i.enviados)}</b><span>convites "acompanhar junto" enviados, por ${fmtInt(i.quemConvidou)} pessoa(s)</span></div>
        <div class="numero"><b>${fmtInt(i.aceitos)}</b><span>aceitos (${taxa(i.aceitos, i.enviados)})</span></div>
        <div class="numero"><b>${fmtInt(i.ativados)}</b><span>dos que aceitaram ligaram o aviso no celular</span></div>
      </div>
    </section>`;
}

function ligarEmailsTeste(main) {
  main.querySelector('#emails-teste')?.addEventListener('click', async (ev) => {
    ev.target.disabled = true;
    try {
      const r = await api('/api/admin/emails/teste', { method: 'POST' });
      $('#emails-teste-msg').textContent = `Enviados ${r.enviados} de ${r.total} para ${r.para}.`;
    } catch (e) {
      $('#emails-teste-msg').textContent = e.message;
      ev.target.disabled = false;
    }
  });
}

async function renderUsuarios(main) {
  const d = await api('/api/admin/usuarios');
  const dono = state.me?.role === 'dono';
  const rows = d.users
    .map(
      (u) => `<tr>
        <td>${esc(u.email)}</td><td class="n">${fmtDataHora(u.created_at)}</td><td class="n">${fmtDataHora(u.last_login_at)}</td>
        <td class="n">${fmtInt(u.trips)}</td><td class="n">${fmtInt(u.alerts)}</td><td class="n">${fmtInt(u.devices)}</td><td class="n">${fmtInt(u.sessions)}</td>
        <td>${dono ? `<button class="btn pequeno" data-desconectar="${u.id}">Desconectar</button> <button class="btn pequeno" data-excluir="${u.id}">Excluir</button>` : ''}</td>
      </tr>`,
    )
    .join('');
  main.innerHTML = `
    ${cabeca('Usuários', 'Contas do app. E-mails mascarados. Excluir apaga a conta, as viagens, os avisos, os aparelhos e a inscrição na lista de espera, e não dá para desfazer.')}
    <div class="superficie rolagem"><table><caption>As 500 contas mais recentes</caption><thead><tr><th>E-mail</th><th class="n">Desde</th><th class="n">Último login</th><th class="n">Viagens ativas</th><th class="n">Avisos</th><th class="n">Aparelhos com aviso</th><th class="n">Sessões</th><th>Ações</th></tr></thead><tbody>${rows || '<tr><td colspan="8" class="vazio-txt">Ninguém criou conta ainda.</td></tr>'}</tbody></table></div>`;
  main.querySelectorAll('[data-desconectar]').forEach((b) =>
    b.addEventListener('click', async () => {
      b.disabled = true;
      try {
        await api(`/api/admin/usuarios/${b.dataset.desconectar}/desconectar`, { method: 'POST' });
        route();
      } catch (e) {
        b.disabled = false;
        b.insertAdjacentHTML('afterend', ` <span class="erro" role="alert">${esc(e.message)}</span>`);
      }
    }),
  );
  main.querySelectorAll('[data-excluir]').forEach((b) =>
    b.addEventListener('click', async () => {
      const conf = prompt('Isto apaga a conta para sempre. Para confirmar, digite EXCLUIR.');
      if (conf !== 'EXCLUIR') return;
      b.disabled = true;
      try {
        await api(`/api/admin/usuarios/${b.dataset.excluir}/excluir`, { method: 'POST', body: { confirmacao: conf } });
        route();
      } catch (e) {
        b.disabled = false;
        b.insertAdjacentHTML('afterend', ` <span class="erro" role="alert">${esc(e.message)}</span>`);
      }
    }),
  );
}

// ---------- Sala de Gestão ----------

const NOME_STATUS = { a_fazer: 'A fazer', fazendo: 'Fazendo', aguarda_ceo: 'Aguarda você', feito: 'Feito' };
const linkEntrega = (l) => (!l ? '' : /^https:\/\//.test(l) ? `<a href="${esc(l)}" target="_blank" rel="noopener noreferrer">ver entrega</a>` : `<span class="small muted">${esc(l)}</span>`);
const fmtBrl0 = (v) => (v === null || v === undefined ? '' : new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v));
const dono = () => state.me?.role === 'dono';

async function atualizarContadores() {
  try {
    const d = await api('/api/admin/mesa/hoje');
    const sim = d.pendentes.length;
    const msg = d.naoLidas.reduce((n, x) => n + x.n, 0);
    $('#cont-sim').hidden = !sim;
    $('#cont-sim').textContent = sim;
    $('#cont-sim').setAttribute('aria-label', `${sim} pedido(s) esperando você`);
    $('#cont-msg').hidden = !msg;
    $('#cont-msg').textContent = msg;
    $('#cont-msg').setAttribute('aria-label', `${msg} mensagem(ns) nova(s)`);
  } catch { /* contador é só ajuda visual */ }
}

function cartaoPedido(p) {
  const valor = p.valor !== null && p.valor !== undefined ? `<span>Valor: <strong>${fmtBrl0(p.valor)}</strong></span>` : '';
  const prazo = p.prazo ? `<span>Responder até ${fmtData(p.prazo)}</span>` : '';
  return `
    <div class="pedido" id="pedido-${p.id}">
      <p class="pedido-meta">${esc(p.cargo_nome ?? p.cargo)} pediu em ${fmtDataHora(p.criado_em)}${p.tarefa_titulo ? `, sobre a tarefa "${esc(p.tarefa_titulo)}"` : ''}</p>
      <p class="texto-agente">${esc(p.pedido)}</p>
      <p class="pedido-meta">${[valor, prazo].filter(Boolean).join(' ')}</p>
      ${dono() ? `
      <label class="small" for="nota-${p.id}">Comentário (obrigatório para pedir ajuste)</label>
      <textarea id="nota-${p.id}" class="campo-texto" rows="2"></textarea>
      <div class="decisao">
        <button class="btn aprovar" data-decidir="aprovar" data-id="${p.id}">Aprovar</button>
        <button class="btn recusar" data-decidir="recusar" data-id="${p.id}">Recusar</button>
        <button class="btn" data-decidir="ajuste" data-id="${p.id}">Pedir ajuste</button>
        <span class="erro" role="alert"></span>
      </div>` : '<p class="small muted">Só o CEO decide.</p>'}
    </div>`;
}

function ligarDecisoes(main) {
  main.querySelectorAll('[data-decidir]').forEach((b) =>
    b.addEventListener('click', async () => {
      const id = b.dataset.id;
      const box = b.closest('.decisao');
      box.querySelectorAll('button').forEach((x) => (x.disabled = true));
      try {
        await api(`/api/admin/mesa/aprovacoes/${id}`, { method: 'POST', body: { decisao: b.dataset.decidir, nota: $(`#nota-${id}`).value } });
        route();
      } catch (e) {
        box.querySelectorAll('button').forEach((x) => (x.disabled = false));
        box.querySelector('.erro').textContent = e.message;
      }
    }),
  );
}

async function renderHoje(main) {
  const d = await api('/api/admin/mesa/hoje');
  atualizarContadores();
  const bol = d.boletim;
  const num = d.numeros;
  const novas = d.naoLidas.length ? d.naoLidas.map((x) => `<a href="#conversas/${encodeURIComponent(x.cargo)}">${esc(x.cargo)} (${fmtInt(x.n)})</a>`).join(', ') : '';
  main.innerHTML = `
    ${cabeca('Hoje', 'O que a companhia preparou para você e o que precisa do seu sim.')}
    <section class="superficie" aria-labelledby="t-sim">
      <h2 id="t-sim">Precisa do seu sim${d.pendentes.length ? ` (${fmtInt(d.pendentes.length)})` : ''}</h2>
      ${d.pendentes.length ? d.pendentes.map(cartaoPedido).join('') : '<p class="muted secao-nota">Nada esperando você agora.</p>'}
      <p class="small muted secao-nota">Aprovação só vale por estes botões. Texto em conversa nunca conta como aprovação.</p>
    </section>
    <section class="secao" aria-labelledby="t-bol">
      <h2 id="t-bol">Boletim do dia</h2>
      <div class="superficie">${bol ? `<h3>${esc(bol.titulo)}</h3><p class="small muted">${fmtDataHora(bol.criado_em)}</p><div class="secao-nota">${raeroMd(bol.texto)}</div>` : '<p class="muted">O Chefe de Gabinete ainda não publicou um boletim. Ele publica às 8h, nos dias úteis, depois de ativado.</p>'}</div>
    </section>
    <section class="secao" aria-labelledby="t-num2">
      <h2 id="t-num2">Números do dia</h2>
      <div class="superficie">${num ? `<h3>${esc(num.titulo)}</h3><p class="small muted">${fmtDataHora(num.criado_em)}</p><div class="secao-nota">${raeroMd(num.texto)}</div>` : '<p class="muted">O Head de Receita ainda não publicou os números do dia. Enquanto isso, veja a <a href="#visao-geral">Visão geral</a>.</p>'}</div>
    </section>
    <section class="secao" aria-labelledby="t-anda">
      <h2 id="t-anda">Andamento</h2>
      <div class="numeros">
        <div class="numero"><b>${fmtInt(d.aguardando.length)}</b><span>tarefas esperando você no <a href="#quadro">Quadro</a></span></div>
        <div class="numero"><b>${fmtInt(d.atrasadas)}</b><span>tarefas com prazo vencido</span></div>
      </div>
      ${novas ? `<p class="secao-nota">Mensagens novas: ${novas}.</p>` : ''}
    </section>`;
  ligarDecisoes(main);
}

async function renderConversas(main) {
  const d = await api('/api/admin/mesa/conversas');
  const ativos = d.fios.filter((f) => f.ativo || f.nao_lidas || f.ultima);
  const cargo = state.param && d.fios.some((f) => f.id === state.param) ? state.param : (ativos[0] ?? d.fios[0])?.id;
  const lista = ativos
    .map((f) => `<li><a href="#conversas/${encodeURIComponent(f.id)}"${f.id === cargo ? ' aria-current="true"' : ''}><span>${esc(f.nome)}${f.nao_lidas ? `<span class="contador">${fmtInt(f.nao_lidas)}</span>` : ''}</span><span class="area">${f.last_seen_at ? `ativo em ${fmtDataHora(f.last_seen_at)}` : 'ainda não acordou'}</span></a></li>`)
    .join('');
  const fio = cargo ? await api(`/api/admin/mesa/conversas/${encodeURIComponent(cargo)}`) : null;
  atualizarContadores();
  const msgs = fio
    ? fio.mensagens.map((m) => `<div class="balao${m.de === 'ceo' ? ' ceo' : ''}"><p class="quem">${m.de === 'ceo' ? 'Você' : esc(fio.cargo.nome)}, ${fmtDataHora(m.criada_em)}</p>${raeroMd(m.texto)}</div>`).join('')
    : '';
  main.innerHTML = `
    ${cabeca('Conversas', 'Um fio por cargo. Os gestores acordam por agenda (Chefe de Gabinete a cada hora no horário comercial; Heads às 9h, 13h e 17h) e respondem aqui.')}
    <div class="fios">
      <nav class="superficie" aria-label="Fios de conversa"><ul class="fios-lista">${lista || '<li class="muted">Nenhum cargo ativo.</li>'}</ul></nav>
      <section class="superficie" aria-labelledby="t-fio">
        ${fio ? `<h2 id="t-fio">${esc(fio.cargo.nome)}</h2><p class="small muted">${esc(fio.cargo.area)}${fio.cargo.ativo ? '' : '. Cargo ainda não ativado: a mensagem fica guardada até ele começar.'}</p>
        <div class="fio secao-nota">${msgs || '<p class="muted">Nenhuma mensagem ainda.</p>'}</div>
        ${dono() ? `<form class="escrever" id="f-msg">
          <label for="msg-texto">Escrever para ${esc(fio.cargo.nome)}</label>
          <textarea id="msg-texto" class="campo-texto" rows="3" maxlength="8000" required></textarea>
          <button class="btn primario" type="submit">Enviar</button>
          <p class="erro" role="alert" id="erro-msg"></p>
        </form>` : ''}` : '<p class="muted">Escolha um cargo.</p>'}
      </section>
    </div>`;
  $('#f-msg')?.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const btn = ev.submitter ?? $('#f-msg button');
    const texto = $('#msg-texto').value.trim();
    if (!texto) return;
    btn.disabled = true;
    try {
      await api(`/api/admin/mesa/conversas/${encodeURIComponent(cargo)}`, { method: 'POST', body: { texto } });
      route();
    } catch (e) {
      $('#erro-msg').textContent = e.message;
      btn.disabled = false;
    }
  });
}

async function renderQuadro(main) {
  const d = await api('/api/admin/mesa/quadro');
  const coluna = (st) => {
    const ts = d.tarefas.filter((t) => t.status === st);
    return `<section class="coluna" aria-labelledby="col-${st}"><h2 id="col-${st}"><span>${NOME_STATUS[st]}</span><span class="muted">${fmtInt(ts.length)}</span></h2>${
      ts
        .map(
          (t) => `<article class="cartao-tarefa">
            <strong>${esc(t.titulo)}</strong>
            <span class="small muted">${esc(t.dono_nome ?? t.dono)}${t.prazo ? `, até <span class="${t.status !== 'feito' && t.prazo < d.hoje ? 'atrasada' : ''}">${fmtData(t.prazo)}${t.status !== 'feito' && t.prazo < d.hoje ? ' (atrasada)' : ''}</span>` : ''}</span>
            ${t.descricao ? `<details><summary class="small">Detalhes</summary><div class="small">${raeroMd(t.descricao)}</div></details>` : ''}
            ${linkEntrega(t.link)}
            ${dono() ? `<label class="small">Situação <select data-tarefa="${t.id}">${Object.entries(NOME_STATUS).map(([k, v]) => `<option value="${k}"${k === t.status ? ' selected' : ''}>${v}</option>`).join('')}</select></label>` : ''}
          </article>`,
        )
        .join('') || '<p class="small muted">Nada aqui.</p>'
    }</section>`;
  };
  main.innerHTML = `
    ${cabeca('Quadro', 'Toda tarefa da companhia tem dono (cargo), prazo e situação.')}
    ${dono() ? `<form class="superficie form-grade" id="f-tarefa" novalidate>
      <label>Nova tarefa<input id="t-titulo" maxlength="200" required></label>
      <label>Dono<select id="t-dono">${d.cargos.map((c) => `<option value="${esc(c.id)}"${c.id === 'chefe-gabinete' ? ' selected' : ''}>${esc(c.nome)}</option>`).join('')}</select></label>
      <label>Prazo (opcional)<input id="t-prazo" type="date"></label>
      <button class="btn primario" type="submit">Criar tarefa</button>
      <p class="erro" role="alert" id="erro-tarefa"></p>
    </form>` : ''}
    <div class="colunas secao">${['aguarda_ceo', 'a_fazer', 'fazendo', 'feito'].map(coluna).join('')}</div>`;
  $('#f-tarefa')?.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    try {
      await api('/api/admin/mesa/tarefas', { method: 'POST', body: { titulo: $('#t-titulo').value, dono: $('#t-dono').value, prazo: $('#t-prazo').value || null } });
      route();
    } catch (e) {
      $('#erro-tarefa').textContent = e.message;
    }
  });
  main.querySelectorAll('[data-tarefa]').forEach((s) =>
    s.addEventListener('change', async () => {
      try {
        await api(`/api/admin/mesa/tarefas/${s.dataset.tarefa}`, { method: 'POST', body: { status: s.value } });
        route();
      } catch (e) {
        alert(e.message);
      }
    }),
  );
}

async function renderOrganograma(main) {
  const d = await api('/api/admin/mesa/organograma');
  const nomes = new Map(d.cargos.map((c) => [c.id, c.nome]));
  const areas = [...new Set(d.cargos.map((c) => c.area))];
  main.innerHTML = `
    ${cabeca('Organograma', 'A companhia aprovada em 02/12/2026 (docs/empresa/estrutura.md). Você fala com o Chefe de Gabinete e os 4 Heads; os demais respondem a eles.')}
    ${areas
      .map(
        (a) => `<section class="org-area" aria-labelledby="area-${esc(a).replace(/\W+/g, '-')}"><h2 id="area-${esc(a).replace(/\W+/g, '-')}">${esc(a)}</h2><div class="org-cargos secao-nota">${d.cargos
          .filter((c) => c.area === a)
          .map(
            (c) => `<article class="org-cargo${c.ativo ? '' : ' inativo'}">
              <h3>${esc(c.nome)}</h3>
              <span class="small muted">Responde a: ${c.superior ? esc(nomes.get(c.superior) ?? c.superior) : 'CEO'}</span>
              <span class="small">${c.ativo ? (c.last_seen_at ? `Ativo, última atividade em ${fmtDataHora(c.last_seen_at)}` : 'Ativado, ainda não acordou') : 'Ainda não ativado'}</span>
              <span class="small">Tarefas abertas: ${fmtInt(c.abertas)}</span>
              ${c.ultimaEntrega ? `<span class="small">Última entrega: ${esc(c.ultimaEntrega.titulo)} ${linkEntrega(c.ultimaEntrega.link)}</span>` : ''}
              ${c.superior === null || c.superior === 'chefe-gabinete' ? `<a class="small" href="#conversas/${encodeURIComponent(c.id)}">Conversar</a>` : ''}
            </article>`,
          )
          .join('')}</div></section>`,
      )
      .join('')}`;
}

const TIPO_RELATO = { boletim: 'Boletim do dia', numeros: 'Números do dia', ata: 'Ata', fechamento: 'Fechamento do mês', relatorio: 'Relatório' };

async function renderAtas(main) {
  const d = await api('/api/admin/mesa/boletins');
  const itens = d.boletins
    .map((b) => `<details class="boletim"><summary>${esc(TIPO_RELATO[b.tipo] ?? b.tipo)}: ${esc(b.titulo)} <span class="small muted">(${esc(b.cargo_nome ?? b.cargo)}, ${fmtDataHora(b.criado_em)})</span></summary><div class="secao-nota">${raeroMd(b.texto)}</div></details>`)
    .join('');
  const ESTADO_DEC = { aprovado: ['ok', 'Aprovado'], recusado: ['ruim', 'Recusado'], ajuste: ['atencao', 'Pediu ajuste'], retirado: ['neutro', 'Retirado por quem pediu'] };
  const dec = d.decisoes
    .map((x) => {
      const [cls, txt] = ESTADO_DEC[x.status] ?? ['neutro', x.status];
      return `<tr><td class="n">${fmtDataHora(x.decidido_em)}</td><td>${esc(x.cargo)}</td><td class="texto-agente">${esc(x.pedido)}</td><td class="n">${x.valor !== null ? fmtBrl0(x.valor) : ''}</td><td><span class="estado ${cls}">${txt}</span>${x.nota ? ` <span class="small">${esc(x.nota)}</span>` : ''}</td></tr>`;
    })
    .join('');
  main.innerHTML = `
    ${cabeca('Atas e boletins', 'Histórico do que a companhia publicou e das suas decisões. Também fica registrado na Auditoria.')}
    <section class="superficie">${itens || '<p class="muted">Nada publicado ainda.</p>'}</section>
    <section class="secao"><h2>Suas decisões</h2>
      <div class="superficie rolagem"><table><thead><tr><th class="n">Quando</th><th>Quem pediu</th><th>Pedido</th><th class="n">Valor</th><th>Decisão</th></tr></thead><tbody>${dec || '<tr><td colspan="5" class="vazio-txt">Nenhuma decisão ainda.</td></tr>'}</tbody></table></div>
    </section>`;
}

const PAGINA = { ofertas: 'Ofertas', alertas: 'Alertas', painel: 'Painel', outro: 'Outro' };

async function renderCliques(main) {
  const d = await api('/api/admin/cliques');
  const fontes = d.bySource.map((r) => `<tr><td>${esc(r.source)}</td><td class="n">${fmtInt(r.n)}</td><td class="n">${fmtInt(r.with_sub)}</td></tr>`).join('');
  const paginas = d.byPage.map((r) => `<tr><td>${esc(PAGINA[r.from_page] ?? r.from_page)}</td><td class="n">${fmtInt(r.n)}</td></tr>`).join('');
  const ofertas = d.topOffers
    .map((r) => `<tr><td>${esc(r.sub_id ?? '—')}</td><td>${r.origin ? `${esc(r.origin)} → ${esc(r.destination)}` : '—'}</td><td>${fmtData(r.depart_date)}</td><td>${esc(r.source ?? '—')}</td><td class="n">${fmtInt(r.n)}</td></tr>`)
    .join('');
  main.innerHTML = `
    ${cabeca('Cliques', 'Toques em "Abrir oferta". O SubID é o que aparece nas estatísticas da Travelpayouts para ligar a venda à oferta.')}
    <div class="numeros">
      <div class="numero"><b>${fmtInt(d.last30d)}</b><span>cliques nos últimos 30 dias</span></div>
      <div class="numero"><b>${fmtInt(d.total)}</b><span>cliques desde o início</span></div>
    </div>
    <section class="secao">
      <h2>Por dia</h2>
      <div class="superficie">${barras(d.days.map((x) => ({ key: x.day, count: x.count })), { label: 'Cliques em ofertas por dia, últimos 30 dias', fmtX: fmtData })}</div>
    </section>
    <section class="secao">
      <h2>De onde vieram</h2>
      <div class="superficie rolagem"><table><caption>Últimos 30 dias, por fonte do preço</caption><thead><tr><th>Fonte</th><th class="n">Cliques</th><th class="n">Com SubID</th></tr></thead><tbody>${fontes || '<tr><td colspan="3" class="vazio-txt">Nenhum clique nos últimos 30 dias.</td></tr>'}</tbody></table></div>
      <div class="superficie rolagem"><table><caption>Últimos 30 dias, por tela</caption><thead><tr><th>Tela</th><th class="n">Cliques</th></tr></thead><tbody>${paginas || '<tr><td colspan="2" class="vazio-txt">—</td></tr>'}</tbody></table></div>
    </section>
    <section class="secao">
      <h2>Ofertas mais clicadas</h2>
      <div class="superficie rolagem"><table><caption>${esc(d.note)}</caption><thead><tr><th>SubID</th><th>Rota</th><th>Partida</th><th>Fonte</th><th class="n">Cliques</th></tr></thead><tbody>${ofertas || '<tr><td colspan="5" class="vazio-txt">Nenhum clique nos últimos 30 dias.</td></tr>'}</tbody></table></div>
    </section>`;
}

async function renderFontes(main) {
  const d = await api('/api/admin/fontes');
  const dono = state.me?.role === 'dono';
  const linhas = d.sources
    .map((s) => {
      const l = s.limits;
      const uso = l ? `${fmtInt(s.usage.hour)}/${fmtInt(l.maxPerHour)} na hora, ${fmtInt(s.usage.day)}/${fmtInt(l.maxPerDay)} no dia e ${fmtInt(s.usage.month)}/${fmtInt(l.maxPerMonth)} no mês` : '—';
      const acoes =
        dono && (s.state === 'pausada' || s.state === 'erro')
          ? `<button class="btn pequeno" data-reativar="${esc(s.id)}">Reativar</button>`
          : dono && s.configured && s.id === 'serpapi'
            ? `<button class="btn pequeno" data-recalibrar="${esc(s.id)}">Refazer calibração</button>`
            : '';
      return `
        <section class="superficie">
          <h2 class="fonte-titulo">${esc(s.name)} ${estadoFonte(s.state)}</h2>
          <p class="small muted">${esc(s.description)}</p>
          <div class="numeros secao-nota">
            <div class="numero"><b>${s.effectiveIntervalMinutes >= 60 ? `${fmtInt(Math.round(s.effectiveIntervalMinutes / 60))} h` : `${fmtInt(s.effectiveIntervalMinutes)} min`}</b><span>intervalo real entre consultas iguais</span></div>
            <div class="numero"><b>${fmtDataHora(s.lastSuccessAt)}</b><span>última consulta que deu certo</span></div>
          </div>
          <p class="small">Consumo: ${uso}</p>
          ${s.lastError ? `<p class="small">Último erro: ${esc(s.lastError)}${s.failures ? ` (${fmtInt(s.failures)} seguidos)` : ''}</p>` : ''}
          ${s.circuitOpenUntil ? `<p class="small">Pausada até ${fmtDataHora(s.circuitOpenUntil)}.</p>` : ''}
          ${acoes ? `<p class="secao-nota">${acoes}</p>` : ''}
        </section>`;
    })
    .join('');
  const cotas = (d.cotas || [])
    .map((c) => `<tr><th scope="row">${esc(c.nome)}</th><td class="n">${fmtInt(c.uso.hour)}/${fmtInt(c.limites.maxPerHour)}</td><td class="n">${fmtInt(c.uso.day)}/${fmtInt(c.limites.maxPerDay)}</td><td class="n">${fmtInt(c.uso.month)}/${fmtInt(c.limites.maxPerMonth)}</td></tr>`)
    .join('');
  const blocoCotas = cotas
    ? `<section class="superficie rolagem"><h2 class="fonte-titulo">Outras cotas</h2><table><caption>Chamadas que não são uma fonte do agendador, mas gastam a mesma API.</caption><thead><tr><th>Uso</th><th class="n">Hora</th><th class="n">Dia</th><th class="n">Mês</th></tr></thead><tbody>${cotas}</tbody></table></section>`
    : '';
  main.innerHTML = `${cabeca('Fontes e cotas', 'Cada fonte é independente: a falha de uma não para as outras. Os limites por hora, dia e mês param as consultas antes da cota da fonte.')}${linhas}${blocoCotas}`;
  main.querySelectorAll('[data-reativar],[data-recalibrar]').forEach((b) =>
    b.addEventListener('click', async () => {
      b.disabled = true;
      try {
        await api('/api/admin/fontes/reativar', { method: 'POST', body: { source: b.dataset.reativar ?? b.dataset.recalibrar, recalibrate: Boolean(b.dataset.recalibrar) } });
        route();
      } catch (e) {
        b.disabled = false;
        b.insertAdjacentHTML('afterend', ` <span class="erro" role="alert">${esc(e.message)}</span>`);
      }
    }),
  );
}

const STATUS_RODADA = { ok: ['ok', 'Ok'], partial: ['atencao', 'Parcial'], error: ['ruim', 'Erro'], skipped: ['neutro', 'Pulou'], locked: ['neutro', 'Ocupado'], running: ['neutro', 'Rodando'] };

async function renderAgendador(main) {
  const d = await api('/api/admin/agendador');
  const dia = d.last24h.map((r) => `${fmtInt(r.n)} ${esc((STATUS_RODADA[r.status] ?? [0, r.status])[1].toLowerCase())}`).join(', ');
  const runs = d.runs
    .map((r) => {
      const [cls, txt] = STATUS_RODADA[r.status] ?? ['neutro', r.status];
      return `<tr><td class="n">${fmtDataHora(r.started_at)}</td><td>${r.trigger === 'cron' ? 'Automática' : 'Manual'}</td><td><span class="estado ${cls}">${esc(txt)}</span></td><td class="n">${fmtInt(r.tasks_run)}</td><td class="n">${fmtInt(r.offers_upserted)}</td><td class="n">${fmtInt(r.alerts_created)}</td><td class="small">${esc(r.message ?? '')}</td></tr>`;
    })
    .join('');
  main.innerHTML = `
    ${cabeca('Agendador', 'A cada 5 minutos o agendador decide quais consultas estão vencidas, respeitando cache, cotas e pausas das fontes.')}
    <section class="superficie">
      <p>${estadoAgendador(d)}</p>
      <p class="small muted secao-nota">Últimas 24 horas: ${dia || 'nenhuma rodada registrada'}.</p>
    </section>
    <section class="secao">
      <h2>Consultas compartilhadas das viagens do app</h2>
      <div class="superficie rolagem"><table><caption>Uma consulta por rota e mês, não importa quantas pessoas acompanham. Mais ou menos de hora em hora, até 4 por batida.</caption><thead><tr><th>Rota</th><th>Mês</th><th class="n">Pessoas</th><th class="n">Última consulta</th><th>Resultado</th><th class="n">Datas com preço</th></tr></thead><tbody>${
        (d.targets ?? [])
          .map((t) => {
            const [cls, txt] = t.last_status === 'ok' ? ['ok', 'Ok'] : t.last_status === 'empty' ? ['neutro', 'Sem dados'] : t.last_status === 'error' ? ['ruim', 'Erro'] : ['neutro', 'Ainda não consultada'];
            return `<tr><td>${esc(t.origin)} → ${esc(t.destination)}${t.direct_only ? ' <span class="small muted">direto</span>' : ''}</td><td>${esc(t.month)}</td><td class="n">${fmtInt(t.people)}</td><td class="n">${fmtDataHora(t.last_success_at)}</td><td><span class="estado ${cls}">${txt}</span>${t.last_error ? ` <span class="small muted">${esc(t.last_error)}</span>` : ''}</td><td class="n">${t.last_result_count ?? '—'}</td></tr>`;
          })
          .join('') || '<tr><td colspan="6" class="vazio-txt">Nenhuma viagem cadastrada no app ainda.</td></tr>'
      }</tbody></table></div>
    </section>
    <section class="secao">
      <h2>Últimas rodadas</h2>
      <div class="superficie rolagem"><table><thead><tr><th class="n">Início</th><th>Tipo</th><th>Resultado</th><th class="n">Consultas</th><th class="n">Ofertas</th><th class="n">Alertas</th><th>Mensagem</th></tr></thead><tbody>${runs || '<tr><td colspan="7" class="vazio-txt">Nenhuma rodada ainda.</td></tr>'}</tbody></table></div>
    </section>`;
}

async function renderAuditoria(main) {
  const d = await api('/api/admin/auditoria');
  const rows = d.entries
    .map((e) => `<tr><td class="n">${fmtDataHora(e.at)}</td><td>${esc(e.actor)}</td><td>${esc(e.action)}</td><td>${esc(e.target ?? '')}</td><td class="small">${esc(e.detail ?? '')}</td></tr>`)
    .join('');
  main.innerHTML = `
    ${cabeca('Auditoria', 'Quem fez o quê no painel e no admin. Guardado por 1 ano, sem IP e sem senha.')}
    <div class="superficie rolagem"><table><caption>As 200 ações mais recentes</caption><thead><tr><th class="n">Quando</th><th>Quem</th><th>Ação</th><th>Alvo</th><th>Detalhe</th></tr></thead><tbody>${rows || '<tr><td colspan="5" class="vazio-txt">Nada registrado ainda.</td></tr>'}</tbody></table></div>`;
}

start();
