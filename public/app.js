'use strict';
/* Raero — painel (JS puro, sem build). Nenhum segredo é usado aqui: a sessão é um cookie HttpOnly. */

const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const brl = (n) => (n == null || !isFinite(n) ? '—' : Number(n).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }));
const dt = (iso) => (iso ? new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—');
const dmy = (d) => (d ? d.split('-').reverse().join('/') : '—');
const weekday = (d) => new Date(d + 'T12:00:00Z').toLocaleDateString('pt-BR', { weekday: 'short', timeZone: 'UTC' });
const dur = (m) => (m == null ? '—' : `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}`);
const ago = (iso) => {
  if (!iso) return 'nunca';
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return 'agora';
  if (m < 60) return `há ${m} min`;
  if (m < 1440) return `há ${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}`;
  return `há ${Math.floor(m / 1440)} d`;
};
const BAG = { included: 'incluída', not_included: 'não incluída', unknown: 'desconhecida' };
const STATUS_LABEL = { CONFIRMADO: 'CONFIRMADO', INDICATIVO: 'INDICATIVO', DESATUALIZADO: 'DESATUALIZADO', INDISPONIVEL: 'INDISPONÍVEL' };
const BASIS = {
  group_total: 'cotado para o grupo',
  per_pax_extrapolated: 'estimado (1 adulto × grupo)',
  unknown_scope: 'escopo do preço não verificado',
};
const SOURCE_STATE = {
  ok: ['ok', 'Funcionando'],
  erro: ['bad', 'Com erro'],
  pausada: ['bad', 'Pausada (falhas)'],
  sem_credencial: ['neutral', 'Sem credencial'],
  desativada: ['neutral', 'Desativada'],
  incompativel: ['warn', 'Incompatível com a busca'],
  nunca_consultada: ['info', 'Ainda não consultada'],
};

const state = {
  data: null,
  tab: 'painel',
  filters: { status: 'all', direct: false, budget: false, criteria: false, date: '', dest: '', airline: '', bag: '', sort: 'price', showStale: false },
  historyKey: '',
  editing: null,
  configErrors: [],
};

// em app.raero.com.br/viagens/ a API do painel fica em /viagens/api (atrás do Cloudflare Access)
const API_BASE = location.pathname.startsWith('/viagens') ? '/viagens/api' : '/api';
const apiUrl = (path) => (path.startsWith('/api/') ? API_BASE + path.slice(4) : path);

async function api(path, opts = {}) {
  const res = await fetch(apiUrl(path), {
    method: opts.method || 'GET',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json', 'x-radar': '1' },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  let data = null;
  try { data = await res.json(); } catch { data = null; }
  if (res.status === 401 && path !== '/api/login') {
    // na abertura (/api/session) é só "ainda não entrou"; no meio do uso, a sessão expirou de fato
    const e = new Error('Sua sessão expirou. Entre de novo.');
    e.status = 401;
    showLogin(path === '/api/session' ? '' : e.message);
    throw e;
  }
  if (!res.ok) {
    const e = new Error((data && data.error) || `Erro ${res.status}`);
    e.details = data && data.details;
    e.status = res.status;
    throw e;
  }
  return data;
}

function toast(msg, ms = 4000) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.remove('hidden');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.add('hidden'), ms);
}

function showLogin(msg) {
  $('#app-view').classList.add('hidden');
  $('#login-view').classList.remove('hidden');
  $('#login-error').textContent = msg || '';
}

async function boot() {
  try {
    await api('/api/session');
    $('#login-view').classList.add('hidden');
    $('#app-view').classList.remove('hidden');
    await refresh();
  } catch (e) {
    if (e.status === 503) showLogin(e.message);
    else if (e.status !== 401) showLogin(e.message);
  }
}

$('#login-form').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  try {
    await api('/api/login', { method: 'POST', body: { password: $('#login-password').value } });
    $('#login-password').value = '';
    boot();
  } catch (e) {
    $('#login-error').textContent = e.message;
  }
});

$('#btn-logout').addEventListener('click', async () => {
  await api('/api/logout', { method: 'POST' }).catch(() => {});
  showLogin('Você saiu.');
});

$('#btn-search').addEventListener('click', async (ev) => {
  const b = ev.currentTarget;
  b.disabled = true;
  b.textContent = 'Pesquisando…';
  try {
    const r = await api('/api/search-now', { method: 'POST' });
    const det = (r.details || []).map((d) => `${d.source} ${d.label}: ${d.outcome}`).join('\n');
    toast(r.message + (det ? '\n' + det : ''), 8000);
  } catch (e) {
    toast(e.message, 6000);
  } finally {
    b.disabled = false;
    b.textContent = 'Pesquisar agora';
    refresh();
  }
});

$('#btn-toggle').addEventListener('click', async () => {
  const enabled = !state.data.config.cfg.monitoring.enabled;
  await api('/api/monitoring', { method: 'POST', body: { enabled } });
  toast(enabled ? 'Monitoramento retomado.' : 'Monitoramento pausado.');
  refresh();
});

function setTab(tab) {
  state.tab = tab;
  $$('#tabs a').forEach((a) => a.classList.toggle('active', a.dataset.tab === tab));
  $$('main > section').forEach((s) => s.classList.toggle('hidden', s.id !== `tab-${tab}`));
  render();
}
window.addEventListener('hashchange', () => setTab(location.hash.slice(1) || 'painel'));

async function refresh() {
  try {
    state.data = await api('/api/dashboard');
    render();
  } catch (e) {
    if (e.status !== 401) toast(e.message);
  }
}
setInterval(() => { if (!document.hidden && state.data && state.tab !== 'config') refresh(); }, 60000);

function render() {
  const d = state.data;
  if (!d) return;
  const mon = d.config.cfg.monitoring.enabled;
  $('#btn-toggle').textContent = mon ? 'Pausar monitoramento' : 'Retomar monitoramento';
  const dot = $('#mon-dot');
  dot.className = 'dot ' + (mon && d.summary.scheduler.healthy && d.summary.sourcesAutomated ? 'on' : 'off');
  dot.title = d.summary.scheduler.message;
  const ac = $('#alert-count');
  ac.textContent = d.unreadAlerts;
  ac.classList.toggle('hidden', !d.unreadAlerts);
  ({ painel: renderPainel, ofertas: renderOfertas, historico: renderHistorico, alertas: renderAlertas, config: renderConfig, fontes: renderFontes })[state.tab]();
}

// ------------------------------------------------------------------ Painel
function offerLine(o) {
  if (!o) return '<div class="value">—</div><div class="sub">nenhuma oferta</div>';
  return `<div class="value">${brl(o.price_per_pax)}<span class="small muted"> /pessoa</span></div>
    <div class="sub">${esc(o.origin)}→${esc(o.destination)} ${dmy(o.depart_date)} ${esc(o.depart_time || '')} · ${esc(o.airline || '?')}</div>
    <div class="sub">Total ${brl(o.price_total)} · <span class="pill st-${o.status}">${STATUS_LABEL[o.status]}</span></div>`;
}

function renderPainel() {
  const d = state.data;
  const s = d.summary;
  const cfg = d.config.cfg;
  const pax = cfg.trip.adults + cfg.trip.children + cfg.trip.infantsInSeat;
  const banners = [];
  if (!s.sourcesAutomated) {
    banners.push(`<div class="banner warn"><b>Nenhuma fonte automática está ativa.</b> Configure TRAVELPAYOUTS_TOKEN e/ou SERPAPI_KEY (veja o README) ou use os <a href="#fontes">links de pesquisa manual</a>. Nenhum preço é inventado.</div>`);
  } else if (!s.scheduler.healthy && s.monitoringEnabled) {
    banners.push(`<div class="banner ${s.scheduler.lastCronAt ? 'bad' : 'info'}">${esc(s.scheduler.message)}</div>`);
  }
  if (pushState.status !== 'subscribed') banners.push(`<div class="banner info">📲 <b>Receba os alertas no celular:</b> <a href="#alertas">ativar notificações neste aparelho</a>.</div>`);
  if (!s.monitoringEnabled) banners.push('<div class="banner info">Monitoramento automático pausado. "Pesquisar agora" continua funcionando.</div>');
  if (d.pastDates.length) banners.push(`<div class="banner info">Datas que já passaram e não são mais consultadas: ${d.pastDates.map(dmy).join(', ')}.</div>`);

  const best = s.bestMatching || s.bestOverall;
  $('#tab-painel').innerHTML = `
    ${banners.join('')}
    <div class="banner warn small">Preços podem mudar a qualquer momento antes da compra. Nenhuma oferta é reserva. Confira sempre no site da companhia ou agência.</div>
    <div class="card">
      <h2>${esc(d.config.name)}</h2>
      <div class="small muted">${esc(cfg.trip.origin)}${cfg.trip.alternativeOrigins.length ? ' (+' + esc(cfg.trip.alternativeOrigins.join(', ')) + ')' : ''} → ${esc(cfg.trip.destinations.join(', '))} ·
        ${cfg.trip.adults} adulto(s)${cfg.trip.children ? `, ${cfg.trip.children} criança(s)` : ''}${cfg.trip.infantsInSeat + cfg.trip.infantsOnLap ? `, ${cfg.trip.infantsInSeat + cfg.trip.infantsOnLap} bebê(s)` : ''} · somente ida · ${esc(cfg.trip.cabin)} ·
        meta ${brl(cfg.price.idealPerPax)} / desejado ${brl(cfg.price.desiredPerPax)} / máx. ${brl(cfg.price.maxPerPax)} por pessoa · orçamento ${brl(cfg.price.maxTotal)}</div>
      <div class="toolbar" id="date-chips">
        ${cfg.trip.dates.map((dd) => `<span class="chip">${dmy(dd)} <span class="small muted">${weekday(dd)}</span><button class="x" data-del-date="${dd}" title="Remover data">✕</button></span>`).join('')}
        <input type="date" id="add-date-input" aria-label="Nova data">
        <button class="btn sm" id="add-date-btn">+ Adicionar data</button>
        <a class="btn sm" href="#config">Editar filtros</a>
      </div>
    </div>
    <div class="grid-cards">
      <div class="stat"><div class="label">Melhor preço ${s.bestMatching ? '(dentro dos critérios)' : 'encontrado'}</div>${offerLine(best)}</div>
      <div class="stat"><div class="label">Melhor preço confirmado</div>${offerLine(s.bestConfirmed)}</div>
      <div class="stat"><div class="label">Melhor preço indicativo</div>${offerLine(s.bestIndicative)}</div>
      <div class="stat"><div class="label">Total do grupo (${pax} pagantes)</div><div class="value">${best ? brl(best.price_total) : '—'}</div>
        <div class="sub">${best ? (best.price_total <= cfg.price.maxTotal ? 'dentro do orçamento' : 'ACIMA do orçamento') + ' de ' + brl(cfg.price.maxTotal) : ''}</div>
        <div class="sub">${best ? esc(BASIS[best.price_basis] || '') : ''}</div></div>
      <div class="stat"><div class="label">Ofertas válidas</div><div class="value">${s.offersCount}</div><div class="sub">${s.matchingCount} dentro dos critérios · ${s.staleCount} desatualizada(s)</div></div>
      <div class="stat"><div class="label">Última consulta bem-sucedida</div><div class="value small">${dt(s.lastSuccessAt)}</div><div class="sub">${ago(s.lastSuccessAt)}</div></div>
      <div class="stat"><div class="label">Próxima consulta programada</div><div class="value small">${s.nextRunAt ? dt(s.nextRunAt) : '—'}</div><div class="sub">${esc(s.scheduler.message)}</div></div>
      <div class="stat"><div class="label">Fontes</div><div class="value">${s.sourcesOk} ok · ${s.sourcesError} erro</div><div class="sub">${s.sourcesAutomated} automática(s) ativa(s) · <a href="#fontes">detalhes</a></div></div>
    </div>
    <div class="card" id="phase0-card"><h2>Medição da Fase 0</h2><div class="small muted">Carregando a medição…</div></div>
    <div class="card">
      <h2>Cobertura das consultas</h2>
      <div class="table-wrap"><table class="responsive">
        <thead><tr><th>Fonte</th><th>Consulta</th><th>Situação</th><th>Resultados</th><th>Última tentativa</th><th>Último sucesso</th><th>Observação</th></tr></thead>
        <tbody>${d.coverage.map((c) => {
          const src = d.sources.find((x) => x.id === c.source);
          const st = !src || ['sem_credencial', 'desativada', 'incompativel'].includes(src.state)
            ? `<span class="pill neutral">${esc(SOURCE_STATE[src ? src.state : 'desativada'][1])}</span>`
            : c.availability === 'OK' ? '<span class="pill ok">OK</span>'
            : c.availability === 'INDISPONIVEL' ? '<span class="pill st-INDISPONIVEL">INDISPONÍVEL</span>'
            : c.availability === 'LIMITE' ? '<span class="pill warn">limite de cota</span>' : '<span class="pill neutral">não consultada</span>';
          return `<tr><td data-label="Fonte">${esc(c.source)}</td><td data-label="Consulta">${esc(c.label)}</td><td data-label="Situação">${st}</td>
            <td data-label="Resultados">${c.resultCount ?? '—'}</td><td data-label="Tentativa">${dt(c.lastAttemptAt)}</td><td data-label="Sucesso">${dt(c.lastSuccessAt)}</td>
            <td data-label="Obs." class="small muted">${esc(c.note || (c.nextAllowedAt ? 'backoff até ' + dt(c.nextAllowedAt) : ''))}</td></tr>`;
        }).join('') || '<tr><td colspan="7" class="muted">Nenhuma consulta planejada (verifique datas futuras e fontes).</td></tr>'}</tbody>
      </table></div>
    </div>`;

  $$('[data-del-date]').forEach((b) => b.addEventListener('click', async () => {
    const date = b.dataset.delDate;
    if (!confirm(`Remover ${dmy(date)} da busca?`)) return;
    try {
      await api(`/api/configs/${d.config.id}/dates/${date}`, { method: 'DELETE' });
      toast(`Data ${dmy(date)} removida.`);
      refresh();
    } catch (e) { toast((e.details || [e.message]).join('; ')); }
  }));
  loadPhase0();
  $('#add-date-btn').addEventListener('click', async () => {
    const date = $('#add-date-input').value;
    if (!date) { $('#add-date-input').focus(); return; }
    try {
      await api(`/api/configs/${d.config.id}/dates`, { method: 'POST', body: { date } });
      toast(`Data ${dmy(date)} adicionada.`);
      refresh();
    } catch (e) { toast((e.details || [e.message]).join('; ')); }
  });
}

// ------------------------------------------------------------------ Medição da Fase 0
const pct = (r) => (r && r.rate != null ? `${Math.round(r.rate * 100)}%` : '—');

async function loadPhase0() {
  const card = $('#phase0-card');
  if (!card) return;
  let m;
  try { m = await api('/api/metrics'); } catch { card.querySelector('div').textContent = 'Não foi possível carregar a medição agora.'; return; }
  if (!$('#phase0-card')) return;
  if (!m.observations) {
    card.innerHTML = `<h2>Medição da Fase 0</h2><p class="small muted">Ainda sem dados. A medição começa na próxima execução do agendador, desde que a chave da Travelpayouts esteja configurada. Ela acompanha ${esc(String((state.data.config.cfg.research || {}).routes?.length || 0))} rotas entre Sudeste/Centro-Oeste e Nordeste.</p><p class="small">Lista de espera: <strong>${m.waitlist}</strong> e-mail(s).</p>`;
    return;
  }
  const t5 = m.thresholds.find((t) => t.pct === 5), t10 = m.thresholds.find((t) => t.pct === 10);
  const rateLine = (t) => t.closed.activations >= 30
    ? `${pct(t.closed)} <span class="small muted">(${t.closed.activations} simulações com a partida já passada)</span>`
    : `${pct(t.open)} <span class="small muted">parcial: ${t.open.activations} simulações com partida ainda por vir</span>`;
  card.innerHTML = `<h2>Medição da Fase 0</h2>
    <p class="small muted">Em quantas vezes o menor preço caiu depois que alguém começaria a acompanhar a rota. É o número que decide se o Raero vale como negócio. Dados desde ${dt(m.since)}, ${m.series} combinações de rota e data, ${m.observations} mudanças de preço registradas.</p>
    <div class="grid-cards">
      <div class="stat"><div class="label">Taxa de resultado (queda de 5% ou mais)</div><div class="value">${rateLine(t5)}</div></div>
      <div class="stat"><div class="label">Taxa de resultado (queda de 10% ou mais)</div><div class="value">${rateLine(t10)}</div></div>
      <div class="stat"><div class="label">Quanto dura um preço que caiu</div><div class="value">${m.drops.medianHours == null ? '—' : `${Math.round(m.drops.medianHours)} h`}</div><div class="sub">mediana de ${m.drops.count} queda(s); ${m.drops.ongoing} ainda valendo; precisão de cerca de 6 h</div></div>
      <div class="stat"><div class="label">Toques em "Abrir oferta"</div><div class="value">${m.clicks.total}</div><div class="sub">${m.clicks.last30d} nos últimos 30 dias</div></div>
      <div class="stat"><div class="label">Lista de espera</div><div class="value">${m.waitlist}</div><div class="sub">e-mails deixados em raero.com.br</div></div>
    </div>`;
}

// ------------------------------------------------------------------ Ofertas
function filteredOffers() {
  const f = state.filters;
  let list = state.data.offers.slice();
  if (!f.showStale) list = list.filter((o) => o.status !== 'DESATUALIZADO');
  if (f.status === 'confirmed') list = list.filter((o) => o.status === 'CONFIRMADO');
  if (f.direct) list = list.filter((o) => o.stops === 0);
  if (f.budget) list = list.filter((o) => o.criteria.withinBudget);
  if (f.criteria) list = list.filter((o) => o.criteria.matches);
  if (f.date) list = list.filter((o) => o.depart_date === f.date);
  if (f.dest) list = list.filter((o) => o.destination === f.dest);
  if (f.airline) list = list.filter((o) => (o.airline || '?') === f.airline);
  if (f.bag) list = list.filter((o) => (f.bag === 'checked' ? o.baggage_checked === 'included' : f.bag === 'cabin' ? o.baggage_cabin === 'included' : o.baggage_checked === 'unknown' && o.baggage_cabin === 'unknown'));
  const nz = (v) => (v == null ? Infinity : v);
  const sorters = {
    price: (a, b) => a.price_per_pax - b.price_per_pax,
    date: (a, b) => (a.depart_date + (a.depart_time || '')).localeCompare(b.depart_date + (b.depart_time || '')) || a.price_per_pax - b.price_per_pax,
    duration: (a, b) => nz(a.duration_min) - nz(b.duration_min) || a.price_per_pax - b.price_per_pax,
    stops: (a, b) => nz(a.stops) - nz(b.stops) || a.price_per_pax - b.price_per_pax,
  };
  return list.sort(sorters[f.sort]);
}

function renderOfertas() {
  const d = state.data;
  const f = state.filters;
  const cfg = d.config.cfg;
  const airlines = [...new Set(d.offers.map((o) => o.airline || '?'))].sort();
  const list = filteredOffers();
  const chip = (key, label, on) => `<button class="chip ${on ? 'on' : ''}" data-chip="${key}">${label}</button>`;
  const opt = (v, label, cur) => `<option value="${esc(v)}" ${v === cur ? 'selected' : ''}>${esc(label)}</option>`;
  $('#tab-ofertas').innerHTML = `
    <div class="banner warn small">Preços podem mudar antes da compra. INDICATIVO = ainda não confirmado para o grupo. Totais "estimados" multiplicam o preço de 1 adulto.</div>
    <div class="card">
      <div class="toolbar">
        ${chip('cheapest', 'Menor preço', f.sort === 'price')}
        ${chip('confirmed', 'Preço confirmado', f.status === 'confirmed')}
        ${chip('direct', 'Voos diretos', f.direct)}
        ${chip('budget', 'Dentro do orçamento', f.budget)}
        ${chip('criteria', 'Dentro dos critérios', f.criteria)}
        ${chip('stale', 'Mostrar desatualizadas', f.showStale)}
      </div>
      <div class="toolbar">
        <select id="f-date">${opt('', 'Todas as datas', f.date)}${cfg.trip.dates.map((x) => opt(x, dmy(x), f.date)).join('')}</select>
        <select id="f-dest">${opt('', 'Todos os aeroportos', f.dest)}${cfg.trip.destinations.map((x) => opt(x, x, f.dest)).join('')}</select>
        <select id="f-airline">${opt('', 'Todas as companhias', f.airline)}${airlines.map((x) => opt(x, x, f.airline)).join('')}</select>
        <select id="f-bag">${opt('', 'Bagagem: qualquer', f.bag)}${opt('checked', 'Despachada incluída', f.bag)}${opt('cabin', 'Mão incluída', f.bag)}${opt('unknown', 'Bagagem desconhecida', f.bag)}</select>
        <select id="f-sort">${opt('price', 'Ordenar: preço', f.sort)}${opt('date', 'Ordenar: data', f.sort)}${opt('duration', 'Ordenar: duração', f.sort)}${opt('stops', 'Ordenar: conexões', f.sort)}</select>
        <span class="small muted">${list.length} de ${d.offers.length} ofertas</span>
      </div>
      <div class="table-wrap"><table class="responsive">
        <thead><tr><th>Data</th><th>Trecho</th><th>Companhia</th><th>Saída → Chegada</th><th>Duração</th><th>Conexões</th><th>Por pessoa</th><th>Total grupo</th><th>Taxas</th><th>Bagagem</th><th>Estado</th><th>Fonte</th><th>Verificado</th><th>Ações</th></tr></thead>
        <tbody>${list.map((o) => `
          <tr class="${o.criteria.matches ? '' : 'outside'}">
            <td data-label="Data" class="nowrap">${dmy(o.depart_date)} <span class="small muted">${weekday(o.depart_date)}</span></td>
            <td data-label="Trecho" class="nowrap">${esc(o.origin)} → ${esc(o.destination)}</td>
            <td data-label="Companhia">${esc(o.airline || '?')}<div class="small muted">${esc(o.flight_numbers || '')}</div></td>
            <td data-label="Horários" class="nowrap">${esc(o.depart_time || '—')} → ${esc(o.arrive_time || '—')}</td>
            <td data-label="Duração">${dur(o.duration_min)}</td>
            <td data-label="Conexões">${o.stops == null ? '—' : o.stops === 0 ? 'direto' : o.stops}</td>
            <td data-label="Por pessoa" class="price tier-${o.criteria.tier}">${brl(o.price_per_pax)}</td>
            <td data-label="Total" class="price">${brl(o.price_total)}<div class="small muted">${esc(BASIS[o.price_basis] || o.price_basis)}</div>${o.manual_confirmed_total ? `<div class="small">confirmado: ${brl(o.manual_confirmed_total)}</div>` : ''}</td>
            <td data-label="Taxas" class="small">${o.fees_status === 'included_per_source' ? 'incluídas (segundo a fonte)' : 'não informadas'}</td>
            <td data-label="Bagagem" class="small" title="${esc(o.baggage_note || '')}">mão: ${BAG[o.baggage_cabin]}<br>despachada: ${BAG[o.baggage_checked]}</td>
            <td data-label="Estado"><span class="pill st-${o.status}" title="${esc(o.statusReason)}">${STATUS_LABEL[o.status]}</span>
              ${o.criteria.issues.length ? `<div class="small muted">${esc(o.criteria.issues.join(', '))}</div>` : ''}</td>
            <td data-label="Fonte" class="small">${esc(o.source)}</td>
            <td data-label="Verificado" class="small nowrap">${dt(o.last_seen_at)}</td>
            <td data-label="Ações" class="full"><div class="actions">
              ${o.deep_link ? `<a class="btn sm" href="${API_BASE}/go/${o.id}?from=ofertas" target="_blank" rel="noopener">Abrir oferta</a>` : ''}
              <button class="btn sm" data-history="${esc(o.fare_key)}">Histórico</button>
              ${o.manual_confirmed_at ? `<button class="btn sm" data-unconfirm="${o.id}">Desfazer confirmação</button>` : `<button class="btn sm" data-confirm="${o.id}">Confirmei</button>`}
            </div></td>
          </tr>`).join('') || `<tr><td colspan="14" class="muted full">Nenhuma oferta ${d.offers.length ? 'com esses filtros' : 'encontrada ainda. Use "Pesquisar agora" ou os links manuais em "Fontes e links"'}.</td></tr>`}
        </tbody>
      </table></div>
    </div>`;

  $$('[data-chip]').forEach((b) => b.addEventListener('click', () => {
    const k = b.dataset.chip;
    if (k === 'cheapest') f.sort = 'price';
    if (k === 'confirmed') f.status = f.status === 'confirmed' ? 'all' : 'confirmed';
    if (k === 'direct') f.direct = !f.direct;
    if (k === 'budget') f.budget = !f.budget;
    if (k === 'criteria') f.criteria = !f.criteria;
    if (k === 'stale') f.showStale = !f.showStale;
    renderOfertas();
  }));
  [['#f-date', 'date'], ['#f-dest', 'dest'], ['#f-airline', 'airline'], ['#f-bag', 'bag'], ['#f-sort', 'sort']].forEach(([sel, k]) =>
    $(sel).addEventListener('change', (e) => { f[k] = e.target.value; renderOfertas(); }));
  $$('[data-history]').forEach((b) => b.addEventListener('click', () => { state.historyKey = b.dataset.history; location.hash = 'historico'; }));
  $$('[data-confirm]').forEach((b) => b.addEventListener('click', () => openConfirm(Number(b.dataset.confirm))));
  $$('[data-unconfirm]').forEach((b) => b.addEventListener('click', async () => {
    await api(`/api/offers/${b.dataset.unconfirm}/confirm`, { method: 'POST', body: { undo: true } });
    refresh();
  }));
}

function openConfirm(id) {
  const o = state.data.offers.find((x) => x.id === id);
  const dlg = $('#confirm-dialog');
  $('#confirm-total').value = o ? o.price_total : '';
  $('#confirm-note').value = '';
  dlg.returnValue = '';
  dlg.showModal();
  dlg.onclose = async () => {
    if (dlg.returnValue !== 'ok') return;
    try {
      await api(`/api/offers/${id}/confirm`, { method: 'POST', body: { total: Number($('#confirm-total').value), note: $('#confirm-note').value } });
      toast('Oferta marcada como CONFIRMADA (manual).');
      refresh();
    } catch (e) { toast(e.message); }
  };
}

// ------------------------------------------------------------------ Histórico
async function renderHistorico() {
  const d = state.data;
  const series = new Map();
  for (const o of d.offers) {
    const cur = series.get(o.fare_key);
    if (!cur || o.price_per_pax < cur.price_per_pax) series.set(o.fare_key, o);
  }
  const entries = [...series.entries()].sort((a, b) => a[1].depart_date.localeCompare(b[1].depart_date) || a[1].price_per_pax - b[1].price_per_pax);
  if (!state.historyKey && entries.length) state.historyKey = entries[0][0];
  const label = (o) => `${dmy(o.depart_date)} · ${o.origin}→${o.destination} · ${o.airline || '?'} · ${o.cabin} · bag ${BAG[o.baggage_cabin]}/${BAG[o.baggage_checked]} · ${o.source} · ${BASIS[o.price_basis] || ''} — atual ${brl(o.price_per_pax)}`;
  $('#tab-historico').innerHTML = `
    <div class="card">
      <h2>Evolução de preços</h2>
      <p class="small muted">Cada série é uma combinação única de data, rota, companhia, condições de bagagem, classe, grupo de passageiros e fonte — tarifas diferentes nunca são misturadas. Pontos mostram o menor preço por pessoa observado em cada consulta, com data e hora da observação.</p>
      <select id="h-series">${entries.map(([k, o]) => `<option value="${esc(k)}" ${k === state.historyKey ? 'selected' : ''}>${esc(label(o))}</option>`).join('') || '<option>Sem dados ainda</option>'}</select>
      <div id="h-chart"></div>
      <div id="h-table" class="table-wrap"></div>
    </div>`;
  $('#h-series').addEventListener('change', (e) => { state.historyKey = e.target.value; renderHistorico(); });
  if (!state.historyKey || !entries.length) return;
  try {
    const r = await api(`/api/history?fare_key=${encodeURIComponent(state.historyKey)}`);
    drawChart($('#h-chart'), r.points, d.config.cfg.price);
    $('#h-table').innerHTML = `<table><thead><tr><th>Observado em</th><th>Por pessoa</th><th>Total</th><th>Variação</th></tr></thead><tbody>${r.points.slice().reverse().map((p, i, arr) => {
      const prev = arr[i + 1];
      const delta = prev ? p.price_per_pax - prev.price_per_pax : 0;
      return `<tr><td>${dt(p.observed_at)}</td><td class="price">${brl(p.price_per_pax)}</td><td>${brl(p.price_total)}</td><td class="${delta < 0 ? 'tier-ideal' : delta > 0 ? 'tier-acima' : 'muted'}">${prev ? (delta > 0 ? '+' : '') + brl(delta) : '—'}</td></tr>`;
    }).join('')}</tbody></table>`;
  } catch (e) { toast(e.message); }
}

function drawChart(el, points, price) {
  if (!points.length) { el.innerHTML = '<p class="muted">Sem observações.</p>'; return; }
  const W = Math.max(320, Math.round(el.clientWidth || 800)), H = 260, P = { l: 52, r: 12, t: 12, b: 32 };
  const xs = points.map((p) => new Date(p.observed_at).getTime());
  const ys = points.map((p) => p.price_per_pax);
  const refs = [price.idealPerPax, price.maxPerPax];
  let ymin = Math.min(...ys, ...refs) * 0.95, ymax = Math.max(...ys, ...refs) * 1.05;
  const xmin = Math.min(...xs), xmax = Math.max(...xs) === xmin ? xmin + 3600e3 : Math.max(...xs);
  const X = (x) => P.l + ((x - xmin) / (xmax - xmin)) * (W - P.l - P.r);
  const Y = (y) => H - P.b - ((y - ymin) / (ymax - ymin)) * (H - P.t - P.b);
  const ticks = 4;
  let g = '';
  for (let i = 0; i <= ticks; i++) {
    const v = ymin + ((ymax - ymin) * i) / ticks;
    g += `<line class="grid" x1="${P.l}" x2="${W - P.r}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${P.l - 6}" y="${Y(v) + 4}" text-anchor="end">${Math.round(v)}</text>`;
  }
  g += `<line class="ref" x1="${P.l}" x2="${W - P.r}" y1="${Y(price.idealPerPax)}" y2="${Y(price.idealPerPax)}"><title>meta ${brl(price.idealPerPax)}</title></line>`;
  g += `<line class="ref max" x1="${P.l}" x2="${W - P.r}" y1="${Y(price.maxPerPax)}" y2="${Y(price.maxPerPax)}"><title>máximo ${brl(price.maxPerPax)}</title></line>`;
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${X(xs[i]).toFixed(1)},${Y(p.price_per_pax).toFixed(1)}`).join(' ');
  const dots = points.map((p, i) => `<circle class="pt" cx="${X(xs[i]).toFixed(1)}" cy="${Y(p.price_per_pax).toFixed(1)}" r="3"><title>${dt(p.observed_at)} — ${brl(p.price_per_pax)}</title></circle>`).join('');
  g += `<text x="${P.l}" y="${H - 8}">${dt(points[0].observed_at)}</text><text x="${W - P.r}" y="${H - 8}" text-anchor="end">${dt(points[points.length - 1].observed_at)}</text>`;
  el.innerHTML = `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Gráfico de preço por pessoa">${g}<path class="line" d="${path}"/>${dots}</svg>
    <div class="small muted">Linha verde tracejada: meta (${brl(price.idealPerPax)}). Linha vermelha: máximo (${brl(price.maxPerPax)}). Valores em R$ por pessoa.</div>`;
}

// ------------------------------------------------------------------ Alertas
function renderAlertas() {
  const d = state.data;
  const sev = { alta: 'ok', media: 'info', baixa: 'neutral', aviso: 'warn' };
  $('#tab-alertas').innerHTML = `
    ${pushCardHtml()}
    <div class="card">
      <div class="toolbar"><h2>Alertas</h2><button class="btn sm" id="ack-all">Marcar todos como lidos</button></div>
      <p class="small muted">Alertas repetidos para a mesma oferta são suprimidos durante o intervalo de silêncio. Preços são indicativos: confira no site antes de pagar.</p>
      ${d.alerts.map((a) => `<div class="card ${a.acknowledged_at ? 'muted' : ''}">
        <div class="toolbar"><span class="pill ${sev[a.severity] || 'neutral'}">${esc(a.severity)}</span><b>${esc(a.title)}</b>
          <span class="small muted">${dt(a.created_at)} · ${esc(a.delivered_channels)}</span>
          ${a.offer_link && a.offer_id ? `<a class="btn sm primary" href="${API_BASE}/go/${a.offer_id}?from=alertas" target="_blank" rel="noopener">Abrir oferta</a>` : ''}
          ${a.acknowledged_at ? '' : `<button class="btn sm" data-ack="${a.id}">Lido</button>`}</div>
        <div class="small">${esc(a.message.replace(/\s*Abrir: \S+/g, ''))}</div></div>`).join('') || '<p class="muted">Nenhum alerta ainda.</p>'}
    </div>`;
  bindPushCard();
  $('#ack-all').addEventListener('click', async () => { await api('/api/alerts/ack', { method: 'POST', body: { all: true } }); refresh(); });
  $$('[data-ack]').forEach((b) => b.addEventListener('click', async () => { await api('/api/alerts/ack', { method: 'POST', body: { id: Number(b.dataset.ack) } }); refresh(); }));
}

// ------------------------------------------------------------------ Configurações
function renderConfig() {
  const d = state.data;
  if (!state.editing || state.editing.id !== d.config.id) state.editing = { id: d.config.id, name: d.config.name, cfg: structuredClone(d.config.cfg) };
  const e = state.editing;
  const c = e.cfg;
  const t = c.trip, p = c.price, b = c.baggage, m = c.monitoring, a = c.alerts;
  const field = (label, html) => `<label class="field"><span>${label}</span>${html}</label>`;
  const numIn = (path, v, attrs = '') => `<input type="number" data-path="${path}" value="${v ?? ''}" ${attrs}>`;
  const txt = (path, v) => `<input type="text" data-path="${path}" value="${esc(v)}">`;
  const chk = (path, v, label) => `<label class="check"><input type="checkbox" data-path="${path}" ${v ? 'checked' : ''}> ${label}</label>`;
  const time = (path, v) => `<input type="time" data-path="${path}" value="${esc(v)}">`;
  const srcLabels = Object.fromEntries(d.sources.map((s) => [s.id, s.name]));

  $('#tab-config').innerHTML = `
    <div class="card">
      <div class="toolbar">
        <label class="field"><span>Configuração ativa</span>
          <select id="cfg-select">${d.configs.map((x) => `<option value="${x.id}" ${x.id === d.config.id ? 'selected' : ''}>${esc(x.name)}${x.isActive ? ' (ativa)' : ''}</option>`).join('')}</select></label>
        <button class="btn sm" id="cfg-duplicate">Duplicar</button>
        <label class="field"><span>Restaurar</span><select id="cfg-versions"><option value="">Escolha uma versão…</option><option value="default">Valores iniciais (padrão)</option></select></label>
        <button class="btn sm" id="cfg-restore">Restaurar</button>
      </div>
      ${state.configErrors.length ? `<div class="banner bad">${state.configErrors.map(esc).join('<br>')}</div>` : ''}
      ${field('Nome', `<input type="text" id="cfg-name" value="${esc(e.name)}">`)}

      <h3>Viagem</h3>
      <div class="form-grid">
        ${field('Aeroporto de origem', txt('trip.origin', t.origin))}
        ${field('Aeroportos alternativos de origem (vírgula)', txt('trip.alternativeOrigins', t.alternativeOrigins.join(', ')))}
        ${field('Aeroportos de destino (vírgula)', txt('trip.destinations', t.destinations.join(', ')))}
        ${field('Adultos', numIn('trip.adults', t.adults, 'min="1" max="9"'))}
        ${field('Crianças (2–11)', numIn('trip.children', t.children, 'min="0" max="8"'))}
        ${field('Bebês com assento', numIn('trip.infantsInSeat', t.infantsInSeat, 'min="0" max="4"'))}
        ${field('Bebês no colo', numIn('trip.infantsOnLap', t.infantsOnLap, 'min="0" max="4"'))}
        ${field('Classe', `<select data-path="trip.cabin">${[['economy', 'Econômica'], ['premium_economy', 'Premium economy'], ['business', 'Executiva'], ['first', 'Primeira']].map(([v, l]) => `<option value="${v}" ${t.cabin === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`)}
        ${field('Trecho', '<select disabled><option>Somente ida</option></select><span class="small muted">Ida e volta ainda não é suportado pelas fontes integradas.</span>')}
        ${field('Modo de busca (Google Flights)', `<select data-path="trip.searchMode"><option value="individual" ${t.searchMode === 'individual' ? 'selected' : ''}>Por passageiro — compra individual</option><option value="group" ${t.searchMode === 'group' ? 'selected' : ''}>Grupo inteiro de uma vez</option></select><span class="small muted">Individual acha assentos baratos avulsos (compre um por vez); grupo só mostra preços com assentos para todos.</span>`)}
        ${field('Máximo de conexões', numIn('trip.maxConnections', t.maxConnections, 'min="0" max="3"'))}
        ${field('Duração máxima (minutos, vazio = sem limite)', numIn('trip.maxDurationMinutes', t.maxDurationMinutes, 'min="60"'))}
        ${field('Partida a partir de', time('trip.departureWindow.start', t.departureWindow.start))}
        ${field('Partida até', time('trip.departureWindow.end', t.departureWindow.end))}
        ${field('Deslocamento máx. entre aeroportos (min, informativo)', numIn('trip.maxAirportTransferMinutes', t.maxAirportTransferMinutes, 'min="0"'))}
      </div>
      <div class="toolbar">${chk('trip.preferDirect', t.preferDirect, 'Preferir voos diretos')}${chk('trip.allowConnections', t.allowConnections, 'Aceitar conexões')}${chk('trip.allowRedEye', t.allowRedEye, 'Aceitar voos de madrugada (antes das 06:00)')}</div>
      <h3>Datas de partida</h3>
      <div class="toolbar">${t.dates.map((x) => `<span class="chip">${dmy(x)}<button class="x" data-rm-date="${x}">✕</button></span>`).join('')}
        <input type="date" id="cfg-new-date"><button class="btn sm" id="cfg-add-date">+ Adicionar</button></div>

      <h3>Preço (R$)</h3>
      <div class="form-grid">
        ${field('Preço ideal por pessoa', numIn('price.idealPerPax', p.idealPerPax, 'min="1"'))}
        ${field('Preço desejado por pessoa', numIn('price.desiredPerPax', p.desiredPerPax, 'min="1"'))}
        ${field('Preço máximo por pessoa', numIn('price.maxPerPax', p.maxPerPax, 'min="1"'))}
        ${field('Orçamento máximo total', numIn('price.maxTotal', p.maxTotal, 'min="1"'))}
      </div>
      <div class="toolbar">${chk('price.requireMandatoryFees', p.requireMandatoryFees, 'Sinalizar ofertas cujas taxas obrigatórias não foram confirmadas pela fonte')}</div>

      <h3>Bagagem</h3>
      <div class="toolbar">${chk('baggage.personalItem', b.personalItem, 'Item pessoal')}${chk('baggage.cabinBag', b.cabinBag, 'Bagagem de mão')}${chk('baggage.checkedBag', b.checkedBag, 'Bagagem despachada')}${chk('baggage.acceptNoCheckedBag', b.acceptNoCheckedBag, 'Aceitar tarifas sem bagagem despachada')}</div>
      <div class="form-grid">${field('Peso desejado da despachada (kg)', numIn('baggage.checkedBagKg', b.checkedBagKg, 'min="0" max="64"'))}</div>
      <p class="small muted">As fontes gratuitas raramente informam a franquia. Bagagem aparece como incluída / não incluída / desconhecida, exatamente como a fonte informa.</p>

      <h3>Monitoramento</h3>
      <div class="toolbar">${chk('monitoring.enabled', m.enabled, 'Monitoramento automático ativo')}</div>
      <div class="form-grid">
        ${field('Intervalo desejado (min, mínimo 5)', numIn('monitoring.intervalMinutes', m.intervalMinutes, 'min="5"'))}
        ${field('Início do monitoramento', time('monitoring.windowStart', m.windowStart))}
        ${field('Fim do monitoramento', time('monitoring.windowEnd', m.windowEnd))}
        ${field('Consultas por execução (1–6)', numIn('monitoring.maxTasksPerRun', m.maxTasksPerRun, 'min="1" max="6"'))}
      </div>
      ${Object.entries(m.sources).map(([id, s]) => `
        <h3>${esc(srcLabels[id] || id)}</h3>
        <div class="toolbar">${chk(`monitoring.sources.${id}.enabled`, s.enabled, 'Fonte ativada')}</div>
        <div class="form-grid">
          ${field('Intervalo mínimo / cache (min)', numIn(`monitoring.sources.${id}.minIntervalMinutes`, s.minIntervalMinutes, 'min="5"'))}
          ${field('Validade do resultado (min)', numIn(`monitoring.sources.${id}.validityMinutes`, s.validityMinutes, 'min="5"'))}
          ${field('Máx. consultas por hora', numIn(`monitoring.sources.${id}.maxPerHour`, s.maxPerHour, 'min="0"'))}
          ${field('Máx. consultas por dia', numIn(`monitoring.sources.${id}.maxPerDay`, s.maxPerDay, 'min="0"'))}
          ${field('Máx. consultas por mês', numIn(`monitoring.sources.${id}.maxPerMonth`, s.maxPerMonth, 'min="0"'))}
        </div>`).join('')}

      <h3>Rotas de medição (Fase 0)</h3>
      <p class="small muted">Coletam o menor preço por data só para medir com que frequência o preço cai. Não geram alertas e não entram em "Pesquisar agora".</p>
      <div class="toolbar">${chk('research.enabled', c.research.enabled, 'Medição ligada')}</div>
      <div class="form-grid">
        ${field('Rotas (origem-destino, separadas por vírgula)', txt('research.routes', c.research.routes.join(', ')))}
        ${field('Meses à frente', numIn('research.monthsAhead', c.research.monthsAhead, 'min="1" max="6"'))}
      </div>

      <h3>Alertas</h3>
      <div class="form-grid">
        ${field('Prioritário: até R$/pessoa', numIn('alerts.priorityPerPax', a.priorityPerPax, 'min="0"'))}
        ${field('Desejado: até R$/pessoa', numIn('alerts.desiredPerPax', a.desiredPerPax, 'min="0"'))}
        ${field('Oportunidade: até R$/pessoa', numIn('alerts.opportunityPerPax', a.opportunityPerPax, 'min="0"'))}
        ${field('Queda relevante (%)', numIn('alerts.dropPercent', a.dropPercent, 'min="1" max="90"'))}
        ${field('Silêncio entre alertas iguais (min)', numIn('alerts.silenceMinutes', a.silenceMinutes, 'min="0"'))}
        ${field('Novo menor preço: melhora mínima (R$/pessoa)', numIn('alerts.newLowMinImprovement', a.newLowMinImprovement, 'min="0"'))}
      </div>
      <div class="toolbar">${chk('alerts.onConfirmed', a.onConfirmed, 'Oferta confirmada')}${chk('alerts.onSourceDown', a.onSourceDown, 'Fonte parou de funcionar')}${chk('alerts.onStale', a.onStale, 'Resultados desatualizados')}${chk('alerts.push', a.push, 'Notificações no celular (push)')}${chk('alerts.onNewLow', a.onNewLow, 'Avisar todo novo menor preço (qualquer valor)')}${chk('alerts.telegram', a.telegram, 'Enviar também pelo Telegram')}</div>
      <div class="toolbar"><button class="btn sm" id="tg-test" type="button">Enviar mensagem de teste no Telegram</button>
        <span class="small ${d.telegramConfigured ? 'muted' : 'errors'}">${d.telegramConfigured ? 'Secrets do Telegram configurados.' : 'Telegram ainda não configurado (secrets TELEGRAM_BOT_TOKEN e TELEGRAM_CHAT_ID).'} Lembre-se de marcar a opção acima e salvar.</span></div>

      <div class="sticky-actions">
        <button class="btn primary" id="cfg-save">Salvar</button>
        <button class="btn" id="cfg-discard">Descartar alterações</button>
      </div>
    </div>`;

  api(`/api/configs/${d.config.id}/versions`).then((r) => {
    const sel = $('#cfg-versions');
    if (!sel) return;
    for (const v of r.versions) sel.insertAdjacentHTML('beforeend', `<option value="${v.id}">#${v.id} · ${dt(v.created_at)} · ${esc(v.reason)}</option>`);
  }).catch(() => {});

  $$('#tab-config [data-path]').forEach((inp) => inp.addEventListener('change', () => setPath(c, inp.dataset.path, readInput(inp))));
  $('#cfg-name').addEventListener('input', (ev) => { e.name = ev.target.value; });
  $$('[data-rm-date]').forEach((btn) => btn.addEventListener('click', () => { t.dates = t.dates.filter((x) => x !== btn.dataset.rmDate); renderConfig(); }));
  $('#cfg-add-date').addEventListener('click', () => {
    const v = $('#cfg-new-date').value;
    if (v && !t.dates.includes(v)) { t.dates.push(v); t.dates.sort(); }
    renderConfig();
  });
  $('#cfg-save').addEventListener('click', async () => {
    try {
      await api(`/api/configs/${e.id}`, { method: 'PUT', body: { name: e.name, config: c } });
      state.configErrors = [];
      state.editing = null;
      toast('Configuração salva.');
      await refresh();
    } catch (err) {
      state.configErrors = err.details || [err.message];
      renderConfig();
    }
  });
  $('#tg-test').addEventListener('click', async () => {
    try {
      await api('/api/alerts/test-telegram', { method: 'POST' });
      toast('Mensagem de teste enviada. Confira o Telegram.');
    } catch (err) { toast(err.message, 7000); }
  });
  $('#cfg-discard').addEventListener('click', () => { state.editing = null; state.configErrors = []; renderConfig(); });
  $('#cfg-duplicate').addEventListener('click', async () => {
    const r = await api(`/api/configs/${d.config.id}/duplicate`, { method: 'POST' });
    toast(`Cópia criada (#${r.id}). Selecione-a para ativar.`);
    refresh();
  });
  $('#cfg-select').addEventListener('change', async (ev) => {
    const id = Number(ev.target.value);
    if (id === d.config.id) return;
    if (!confirm('Ativar esta configuração? O monitoramento passará a usá-la.')) { ev.target.value = d.config.id; return; }
    await api(`/api/configs/${id}/activate`, { method: 'POST' });
    state.editing = null;
    toast('Configuração ativada.');
    refresh();
  });
  $('#cfg-restore').addEventListener('click', async () => {
    const v = $('#cfg-versions').value;
    if (!v) return;
    if (!confirm('Restaurar esta versão? A configuração atual fica salva no histórico de versões.')) return;
    try {
      await api(`/api/configs/${d.config.id}/restore`, { method: 'POST', body: { versionId: v === 'default' ? 'default' : Number(v) } });
      state.editing = null;
      toast('Configuração restaurada.');
      refresh();
    } catch (err) { toast(err.message); }
  });
}

function readInput(inp) {
  if (inp.type === 'checkbox') return inp.checked;
  if (inp.type === 'number') return inp.value === '' ? null : Number(inp.value);
  const p = inp.dataset.path;
  if (p === 'research.routes') return inp.value.split(/[\s,;]+/).map((x) => x.trim().toUpperCase()).filter(Boolean);
  if (p === 'trip.destinations' || p === 'trip.alternativeOrigins') return inp.value.split(/[\s,;]+/).map((x) => x.trim().toUpperCase()).filter(Boolean);
  if (p === 'trip.origin') return inp.value.trim().toUpperCase();
  return inp.value;
}

function setPath(obj, path, value) {
  const keys = path.split('.');
  let o = obj;
  for (const k of keys.slice(0, -1)) o = o[k];
  o[keys[keys.length - 1]] = value;
}

// ------------------------------------------------------------------ Fontes e links
function renderFontes() {
  const d = state.data;
  $('#tab-fontes').innerHTML = `
    <div class="card">
      <h2>Fontes automáticas</h2>
      ${d.sources.map((s) => {
        const [cls, label] = SOURCE_STATE[s.state];
        const u = s.usage || { hour: 0, day: 0, month: 0 };
        const l = s.limits || {};
        return `<div class="card">
          <div class="toolbar"><b>${esc(s.name)}</b><span class="pill ${cls}">${label}</span>
            <span class="small muted">frequência real: a cada ${s.effectiveIntervalMinutes} min por consulta</span></div>
          <div class="small">${esc(s.description)}</div>
          ${s.unsupported ? `<div class="small errors">${esc(s.unsupported)}</div>` : ''}
          ${!s.configured ? `<div class="small muted">Credencial ausente: configure o secret ${s.id === 'travelpayouts' ? 'TRAVELPAYOUTS_TOKEN' : 'SERPAPI_KEY'} (ver README). Fonte desativada até lá.</div>` : ''}
          ${s.circuitOpenUntil ? `<div class="small errors">Pausada até ${dt(s.circuitOpenUntil)} (circuit breaker).</div>` : ''}
          <div class="small muted">Consumo: ${u.hour}/${l.maxPerHour} na hora · ${u.day}/${l.maxPerDay} no dia · ${u.month}/${l.maxPerMonth} no mês (UTC)</div>
          <div class="toolbar"><button class="btn sm" data-reset="${s.id}">Reativar fonte</button>${s.id === 'serpapi' ? '<button class="btn sm" data-recal="serpapi">Refazer calibração de preço</button>' : ''}</div>
        </div>`;
      }).join('')}
    </div>
    <div class="card">
      <h2>Pesquisa manual (companhias e comparadores)</h2>
      <p class="small muted">GOL, LATAM, Azul e os comparadores não oferecem API gratuita aberta; não são consultados automaticamente. Links "não oficiais" usam o formato de URL público dos sites, sem garantia — confira os campos ao abrir. Para as companhias, o link abre a página inicial.</p>
      <div class="table-wrap"><table class="responsive"><thead><tr><th>Data</th><th>Trecho</th><th>Links</th></tr></thead><tbody>
        ${d.manualLinks.map((r) => `<tr><td data-label="Data" class="nowrap">${dmy(r.date)} ${weekday(r.date)}</td><td data-label="Trecho">${esc(r.origin)} → ${esc(r.destination)}</td>
          <td class="full"><div class="actions">${r.links.map((l) => `<a class="btn sm" href="${esc(l.url)}" target="_blank" rel="noopener noreferrer" title="${l.kind === 'documented' ? 'formato documentado' : l.kind === 'home' ? 'página inicial' : 'formato não oficial'}">${esc(l.provider)}${l.kind === 'unofficial' ? '*' : ''}</a>`).join('')}</div></td></tr>`).join('')}
      </tbody></table></div>
      <p class="small muted">* link pré-preenchido em formato não oficial.</p>
    </div>
    <div class="card">
      <h2>Últimas execuções</h2>
      <div class="table-wrap"><table class="responsive"><thead><tr><th>Início</th><th>Origem</th><th>Status</th><th>Vencidas</th><th>Executadas</th><th>Ofertas</th><th>Alertas</th><th>Mensagem</th></tr></thead><tbody>
        ${d.runs.map((r) => `<tr><td data-label="Início">${dt(r.started_at)}</td><td data-label="Origem">${r.trigger === 'cron' ? 'agendada' : 'manual'}</td><td data-label="Status">${esc(r.status)}</td><td data-label="Vencidas">${r.tasks_due}</td><td data-label="Executadas">${r.tasks_run}</td><td data-label="Ofertas">${r.offers_upserted}</td><td data-label="Alertas">${r.alerts_created}</td><td data-label="Mensagem" class="small">${esc(r.message || '')}</td></tr>`).join('') || '<tr><td colspan="8" class="muted">Nenhuma execução ainda.</td></tr>'}
      </tbody></table></div>
    </div>`;
  $$('[data-reset]').forEach((b) => b.addEventListener('click', async () => { await api('/api/sources/reset', { method: 'POST', body: { source: b.dataset.reset } }); toast('Fonte reativada.'); refresh(); }));
  $$('[data-recal]').forEach((b) => b.addEventListener('click', async () => { await api('/api/sources/reset', { method: 'POST', body: { source: b.dataset.recal, recalibrate: true } }); toast('A calibração será refeita na próxima consulta (usa 1 busca extra).'); refresh(); }));
}

// ------------------------------------------------------------------ Notificações push
const pushState = { status: 'checking' };

function pushSupport() {
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
  const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return ios && !standalone ? 'ios-install' : 'unsupported';
  return 'ok';
}

async function refreshPushState() {
  const sup = pushSupport();
  if (sup !== 'ok') { pushState.status = sup; return; }
  if (Notification.permission === 'denied') { pushState.status = 'denied'; return; }
  try {
    const reg = await navigator.serviceWorker.ready;
    pushState.status = (await reg.pushManager.getSubscription()) ? 'subscribed' : 'off';
  } catch { pushState.status = 'off'; }
}

function b64uToBytes(s) {
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
}

function pushCardHtml() {
  const st = pushState.status;
  const devices = state.data ? state.data.pushDevices : 0;
  const msg = {
    checking: 'Verificando…',
    subscribed: '✅ Notificações ATIVAS neste aparelho.',
    off: 'Notificações desativadas neste aparelho.',
    denied: 'Notificações bloqueadas neste aparelho. No iPhone: Ajustes → Notificações → Raero → Permitir notificações. No computador: libere nas permissões do site. Depois toque em Ativar.',
    'ios-install': 'No iPhone: abra este painel no Safari → botão Compartilhar → "Adicionar à Tela de Início". Depois abra pelo ícone do Raero e volte aqui para ativar.',
    unsupported: 'Este navegador não suporta notificações push.',
  }[st];
  return `<div class="card">
    <h2>📲 Notificações no celular</h2>
    <div class="small">${esc(msg)}</div>
    <div class="small muted">${devices} aparelho(s) inscrito(s). Ao tocar na notificação, o painel abre aqui nos alertas; use "Abrir oferta" para ir comprar.</div>
    <div class="toolbar">
      ${st === 'off' || st === 'denied' ? '<button class="btn primary" id="push-enable">Ativar notificações</button>' : ''}
      ${st === 'subscribed' ? '<button class="btn" id="push-test">Enviar notificação de teste</button><button class="btn sm" id="push-disable">Desativar neste aparelho</button>' : ''}
    </div>
  </div>`;
}

function bindPushCard() {
  const en = $('#push-enable');
  if (en) en.addEventListener('click', async () => {
    try {
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') { toast('Permissão não concedida.'); await refreshPushState(); render(); return; }
      const reg = await navigator.serviceWorker.ready;
      const { publicKey } = await api('/api/push/key');
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64uToBytes(publicKey) });
      await api('/api/push/subscribe', { method: 'POST', body: { subscription: sub.toJSON() } });
      toast('Notificações ativadas! Toque em "Enviar notificação de teste" para conferir.');
    } catch (e) { toast('Não foi possível ativar: ' + e.message, 7000); }
    await refreshPushState();
    refresh();
  });
  const te = $('#push-test');
  if (te) te.addEventListener('click', async () => {
    try { const r = await api('/api/push/test', { method: 'POST' }); toast(`Notificação enviada para ${r.sent} aparelho(s).`); }
    catch (e) { toast(e.message, 7000); }
  });
  const dis = $('#push-disable');
  if (dis) dis.addEventListener('click', async () => {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (sub) { await api('/api/push/unsubscribe', { method: 'POST', body: { endpoint: sub.endpoint } }).catch(() => {}); await sub.unsubscribe(); }
    await refreshPushState();
    refresh();
  });
}

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch(() => {});
  navigator.serviceWorker.addEventListener('message', (e) => {
    if (e.data && e.data.hash) location.hash = e.data.hash;
    refresh();
  });
}
refreshPushState().then(() => render());

setTab(location.hash.slice(1) || 'painel');
boot();
