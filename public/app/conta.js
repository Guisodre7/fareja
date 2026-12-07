/* Raero — app do público: entrar (link ou código), aceitar convite e "minha conta". JS puro, sem segredos. */
'use strict';

const $ = (s, el = document) => el.querySelector(s);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fmtData = (iso) => (iso ? new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: 'long', year: 'numeric' }).format(new Date(iso)) : '—');
const fmtDataHora = (iso) => (iso ? new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(iso)) : '—');
const main = $('#conteudo');

/** Texto do consentimento da conta. Mudou o texto, muda TERMS_VERSION em src/accounts.ts. */
const TEXTO_TERMOS =
  'Entendo que o Raero está em teste (Alfa) e é gratuito: ele acompanha preços indicativos das passagens que eu escolher e me avisa quando aparece uma oportunidade. A compra é sempre no site oficial e o preço pode mudar antes de eu pagar. Li a política de privacidade.';
const TEXTO_NOVIDADES = 'Quero receber, de vez em quando, e-mails com novidades do Raero. (Opcional. Dá para desligar a qualquer momento na sua conta.)';

async function api(path, opts = {}) {
  const res = await fetch(path, {
    method: opts.method ?? 'GET',
    headers: { 'content-type': 'application/json', 'x-raero': '1' },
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

/** Lê e apaga o token do endereço (#t=...): ele não fica no histórico nem é enviado a outros sites. */
function tokenDoEndereco() {
  const m = /[#&]t=([A-Za-z0-9_-]{20,})/.exec(location.hash);
  if (m) history.replaceState(null, '', location.pathname);
  return m ? m[1] : null;
}

/** Muda de tela. `trocar` = redirecionamento automático (sem clique): substitui a entrada do histórico,
 *  senão o botão Voltar cai num endereço que só redireciona de novo (e o Chrome avisa no console). */
function ir(path, trocar = false) {
  if (trocar) history.replaceState(null, '', path);
  else history.pushState(null, '', path);
  render();
}
window.addEventListener('popstate', render);

function ocupado(btn, sim, texto) {
  btn.disabled = sim;
  if (texto) btn.textContent = texto;
}

// ---------- entrar ----------

function telaEntrar(estado, aviso = '') {
  document.title = 'Raero — entrar';
  main.innerHTML = `
    <h1>Entrar no Raero</h1>
    ${aviso ? `<p class="aviso" role="status">${esc(aviso)}</p>` : ''}
    ${estado.emailDisponivel ? '' : '<p class="aviso" role="status">A entrada por e-mail está sendo ligada. Se você recebeu um convite, use o link dele.</p>'}
    <form class="bloco" id="f-email" novalidate>
      <label class="campo">Seu e-mail
        <input type="email" id="email" name="email" autocomplete="email" inputmode="email" spellcheck="false" required>
      </label>
      <p class="erro" id="erro-email" role="alert"></p>
      <button class="btn primario largo" type="submit">Receber link e código</button>
      <p class="small muted">${estado.cadastroAberto ? 'Não usamos senha: você recebe um link e um código de 6 dígitos no e-mail.' : 'O Raero está em teste, só para quem recebeu convite da lista de espera. Não usamos senha: você recebe um link e um código de 6 dígitos no e-mail.'}</p>
      ${estado.cadastroAberto ? '<p>Ainda não tem conta? <a href="/criar" data-nav>Criar conta</a></p>' : ''}
    </form>
    <form class="bloco" id="f-codigo" hidden novalidate>
      <h2>Confira o seu e-mail</h2>
      <p id="msg-enviado" class="muted"></p>
      <label class="campo">Código de 6 dígitos
        <input type="text" id="codigo" name="codigo" class="codigo" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}" spellcheck="false" required>
      </label>
      <p class="erro" id="erro-codigo" role="alert"></p>
      <button class="btn primario largo" type="submit">Entrar</button>
      <button class="link small" type="button" id="outro-email">Usar outro e-mail</button>
    </form>`;
  main.querySelectorAll('[data-nav]').forEach((a) => a.addEventListener('click', (ev) => (ev.preventDefault(), ir(a.getAttribute('href')))));
  const fEmail = $('#f-email');
  const fCodigo = $('#f-codigo');
  fEmail.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const btn = ev.submitter ?? fEmail.querySelector('button');
    const email = $('#email').value.trim();
    $('#erro-email').textContent = '';
    if (!email) {
      $('#erro-email').textContent = 'Digite o seu e-mail.';
      $('#email').focus();
      return;
    }
    ocupado(btn, true, 'Enviando…');
    try {
      const r = await api('/api/app/entrar', { method: 'POST', body: { email } });
      $('#msg-enviado').textContent = r.mensagem;
      fEmail.hidden = true;
      fCodigo.hidden = false;
      $('#codigo').focus();
    } catch (e) {
      $('#erro-email').textContent = e.message;
    } finally {
      ocupado(btn, false, 'Receber link e código');
    }
  });
  fCodigo.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const btn = ev.submitter ?? fCodigo.querySelector('button[type=submit]');
    const code = $('#codigo').value.replace(/\D/g, '');
    $('#erro-codigo').textContent = '';
    if (code.length !== 6) {
      $('#erro-codigo').textContent = 'O código tem 6 números.';
      $('#codigo').focus();
      return;
    }
    ocupado(btn, true, 'Entrando…');
    try {
      await api('/api/app/entrar/confirmar', { method: 'POST', body: { email: $('#email').value.trim(), code } });
      ir('/conta');
    } catch (e) {
      $('#erro-codigo').textContent = e.message;
      ocupado(btn, false, 'Entrar');
    }
  });
  $('#outro-email').addEventListener('click', () => {
    fCodigo.hidden = true;
    fEmail.hidden = false;
    $('#email').focus();
  });
}

async function entrarComLink(token) {
  main.innerHTML = '<p class="muted">Entrando…</p>';
  try {
    await api('/api/app/entrar/confirmar', { method: 'POST', body: { token } });
    ir('/conta');
  } catch (e) {
    telaEntrar(await api('/api/app/estado'), e.message);
  }
}

// ---------- criar conta (só com o cadastro aberto) ----------

function telaCriar(estado, aviso = '') {
  document.title = 'Raero — criar conta';
  if (!estado.cadastroAberto) {
    main.innerHTML = '<h1>Criar conta</h1><p class="aviso" role="status">O Raero está em teste e, por enquanto, só entra quem recebe convite. Entre na lista de espera em <a href="https://raero.com.br/">raero.com.br</a>.</p>';
    return;
  }
  main.innerHTML = `
    <h1>Criar conta no Raero</h1>
    ${aviso ? `<p class="aviso" role="status">${esc(aviso)}</p>` : ''}
    <form class="bloco" id="f-criar" novalidate>
      <label class="campo">Seu e-mail
        <input type="email" id="c-email" name="email" autocomplete="email" inputmode="email" spellcheck="false" required>
      </label>
      <label class="check"><input type="checkbox" id="c-termos" required><span>${esc(TEXTO_TERMOS)} <a href="https://raero.com.br/privacidade" target="_blank" rel="noopener">Ler a política de privacidade</a>.</span></label>
      <label class="check"><input type="checkbox" id="c-novidades"><span>${esc(TEXTO_NOVIDADES)}</span></label>
      <p class="erro" id="erro-criar" role="alert"></p>
      <button class="btn primario largo" type="submit">Receber link e código</button>
      <p class="small muted">Já tem conta? <a href="/entrar" data-nav>Entrar</a></p>
    </form>
    <form class="bloco" id="f-criar-codigo" hidden novalidate>
      <h2>Confirme o seu e-mail</h2>
      <p id="msg-criar" class="muted"></p>
      <label class="campo">Código de 6 dígitos
        <input type="text" id="c-codigo" name="codigo" class="codigo" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}" spellcheck="false" required>
      </label>
      <p class="erro" id="erro-criar-codigo" role="alert"></p>
      <button class="btn primario largo" type="submit">Confirmar e entrar</button>
    </form>`;
  main.querySelectorAll('[data-nav]').forEach((a) => a.addEventListener('click', (ev) => (ev.preventDefault(), ir(a.getAttribute('href')))));
  $('#f-criar').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const btn = ev.submitter ?? $('#f-criar button');
    $('#erro-criar').textContent = '';
    if (!$('#c-email').value.trim()) { $('#erro-criar').textContent = 'Digite o seu e-mail.'; $('#c-email').focus(); return; }
    if (!$('#c-termos').checked) { $('#erro-criar').textContent = 'Para criar a conta, marque que leu e concorda com o aviso acima.'; $('#c-termos').focus(); return; }
    ocupado(btn, true, 'Enviando…');
    try {
      const r = await api('/api/app/criar-conta', { method: 'POST', body: { email: $('#c-email').value.trim(), termos: true, novidades: $('#c-novidades').checked } });
      $('#msg-criar').textContent = r.mensagem;
      $('#f-criar').hidden = true;
      $('#f-criar-codigo').hidden = false;
      $('#c-codigo').focus();
    } catch (e) {
      $('#erro-criar').textContent = e.message;
      ocupado(btn, false, 'Receber link e código');
    }
  });
  $('#f-criar-codigo').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const btn = ev.submitter ?? $('#f-criar-codigo button');
    const code = $('#c-codigo').value.replace(/\D/g, '');
    if (code.length !== 6) { $('#erro-criar-codigo').textContent = 'O código tem 6 números.'; $('#c-codigo').focus(); return; }
    ocupado(btn, true, 'Confirmando…');
    try {
      const r = await api('/api/app/criar-conta/confirmar', { method: 'POST', body: { email: $('#c-email').value.trim(), code } });
      ir(r.novaConta ? '/nova-viagem' : '/conta');
    } catch (e) {
      $('#erro-criar-codigo').textContent = e.message;
      ocupado(btn, false, 'Confirmar e entrar');
    }
  });
}

async function criarComLink(token) {
  main.innerHTML = '<p class="muted">Confirmando o seu e-mail…</p>';
  try {
    const r = await api('/api/app/criar-conta/confirmar', { method: 'POST', body: { token } });
    ir(r.novaConta ? '/nova-viagem' : '/conta');
  } catch (e) {
    telaCriar(await api('/api/app/estado'), e.message);
  }
}

// ---------- convite ----------

async function telaJunto(token) {
  document.title = 'Raero — acompanhar junto';
  if (!token) {
    main.innerHTML = '<h1>Convite</h1><p class="aviso" role="status">Abra o link direto do e-mail que você recebeu.</p>';
    return;
  }
  let info;
  try {
    info = await api('/api/app/junto/info', { method: 'POST', body: { token } });
  } catch (e) {
    main.innerHTML = `<h1>Convite</h1><p class="aviso" role="alert">${esc(e.message)}</p>`;
    return;
  }
  main.innerHTML = `
    <h1>Acompanhar o preço junto</h1>
    <p>${esc(info.de)} convidou você para acompanhar a viagem <strong>${esc(info.viagem)}</strong>. O Raero avisa quando o preço cair.</p>
    <form class="bloco" id="f-junto" novalidate>
      <label class="check"><input type="checkbox" id="termos" required><span>${esc(TEXTO_TERMOS)} <a href="https://raero.com.br/privacidade" target="_blank" rel="noopener">Ler a política de privacidade</a>.</span></label>
      <label class="check"><input type="checkbox" id="novidades"><span>${esc(TEXTO_NOVIDADES)}</span></label>
      <p class="erro" id="erro-junto" role="alert"></p>
      <button class="btn primario largo" type="submit">Acompanhar esta viagem</button>
    </form>`;
  $('#f-junto').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const btn = ev.submitter ?? $('#f-junto button');
    $('#erro-junto').textContent = '';
    if (!$('#termos').checked) {
      $('#erro-junto').textContent = 'Para aceitar, marque que leu e concorda com o aviso acima.';
      $('#termos').focus();
      return;
    }
    ocupado(btn, true, 'Entrando…');
    try {
      await api('/api/app/junto/aceitar', { method: 'POST', body: { token, termos: true, novidades: $('#novidades').checked } });
      ir('/conta');
    } catch (e) {
      $('#erro-junto').textContent = e.message;
      ocupado(btn, false, 'Acompanhar esta viagem');
    }
  });
}

function telaConvite(token) {
  document.title = 'Raero — criar conta';
  if (!token) {
    main.innerHTML = `<h1>Convite</h1><p class="aviso" role="status">Abra o link do convite direto do e-mail que você recebeu. Se ele não funcionar, responda àquele e-mail.</p>`;
    return;
  }
  main.innerHTML = `
    <h1>Sua vaga no Raero abriu</h1>
    <p class="muted">Falta só um passo para criar a sua conta.</p>
    <form class="bloco" id="f-convite" novalidate>
      <label class="check"><input type="checkbox" id="termos" required><span>${esc(TEXTO_TERMOS)} <a href="https://raero.com.br/privacidade" target="_blank" rel="noopener">Ler a política de privacidade</a>.</span></label>
      <label class="check"><input type="checkbox" id="novidades"><span>${esc(TEXTO_NOVIDADES)}</span></label>
      <p class="erro" id="erro-convite" role="alert"></p>
      <button class="btn primario largo" type="submit">Criar minha conta</button>
    </form>`;
  $('#f-convite').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const btn = ev.submitter ?? $('#f-convite button');
    $('#erro-convite').textContent = '';
    if (!$('#termos').checked) {
      $('#erro-convite').textContent = 'Para criar a conta, marque que leu e concorda com o aviso acima.';
      $('#termos').focus();
      return;
    }
    ocupado(btn, true, 'Criando…');
    try {
      await api('/api/app/convite/aceitar', { method: 'POST', body: { token, termos: true, novidades: $('#novidades').checked } });
      ir('/conta');
    } catch (e) {
      $('#erro-convite').textContent = e.message;
      ocupado(btn, false, 'Criar minha conta');
    }
  });
}

// ---------- utilidades da conta e das viagens ----------

const brl = (v) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }).format(v);
const brlCentavos = (v) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v);
const nomeMes = (m) => new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', month: 'long', year: 'numeric' }).format(new Date(`${m}-15T12:00:00Z`));
const mesCurto = (m) => {
  const d = new Date(`${m}-15T12:00:00Z`);
  return { mes: new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', month: 'short' }).format(d).replace('.', ''), ano: String(d.getUTCFullYear()) };
};
const diaMes = (d) => new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', day: '2-digit', month: 'short' }).format(new Date(`${d}T12:00:00Z`)).replace('.', '').replace(' de ', '/');
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
const semAcento = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const iniciais = (email) => {
  const nome = String(email ?? '').split('@')[0].replace(/[._-]+/g, ' ').trim();
  const partes = nome.split(/\s+/).filter(Boolean);
  return ((partes[0]?.[0] ?? '?') + (partes[1]?.[0] ?? '')).toUpperCase();
};
const rotuloLocal = (p) => (p.aeroporto === 'todos os aeroportos' ? `${p.cidade}, todos os aeroportos` : p.cidade === p.aeroporto ? p.cidade : `${p.cidade}, ${p.aeroporto}`);

const hora = (iso) => new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
const quando = (iso) => {
  const d = new Date(iso);
  const hojeBr = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short' }).format(new Date());
  const dia = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short' }).format(d);
  return dia === hojeBr ? `hoje às ${hora(iso)}` : `${dia.slice(0, 5)} às ${hora(iso)}`;
};

/** Mini-gráfico do menor preço (uma série, cor da marca), com resumo em texto e linha do tempo. */
function historicoViagem(v) {
  const h = v.historico ?? [];
  if (h.length < 2) return '';
  const W = 300;
  const H = 64;
  const ps = h.map((x) => x.p);
  const min = Math.min(...ps);
  const max = Math.max(...ps);
  const t0 = Date.parse(h[0].t);
  const t1 = Date.parse(h[h.length - 1].t);
  const x = (t) => (t1 === t0 ? 0 : ((Date.parse(t) - t0) / (t1 - t0)) * (W - 8) + 4);
  const y = (p) => (max === min ? H / 2 : H - 6 - ((p - min) / (max - min)) * (H - 12));
  // degraus: o preço vale até a próxima mudança
  let d = `M ${x(h[0].t).toFixed(1)} ${y(h[0].p).toFixed(1)}`;
  for (let i = 1; i < h.length; i++) d += ` H ${x(h[i].t).toFixed(1)} V ${y(h[i].p).toFixed(1)}`;
  const ult = h[h.length - 1];
  const resumo = `Menor preço por pessoa: ${brl(h[0].p)} em ${quando(h[0].t)}; agora ${brl(ult.p)}. Mínimo ${brl(min)}, máximo ${brl(max)}.`;
  const linhas = [...h]
    .reverse()
    .slice(0, 12)
    .map((p, i, arr) => {
      const ant = arr[i + 1];
      const delta = ant ? Math.round((p.p / ant.p - 1) * 100) : null;
      const seta = delta === null ? '' : delta < 0 ? `<span class="caiu-txt">↓ ${Math.abs(delta)}%</span>` : delta > 0 ? `<span class="subiu-txt">↑ ${delta}%</span>` : '';
      return `<li><span>${quando(p.t)}</span><strong>${brl(p.p)}</strong>${seta}</li>`;
    })
    .join('');
  return `
    <figure class="mini-grafico">
      <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${esc(resumo)}"><title>${esc(resumo)}</title>
        <path d="${d}" class="linha"/>
      </svg>
      <figcaption class="small muted">${esc(resumo)}</figcaption>
    </figure>
    <details class="linha-tempo"><summary>Linha do tempo das mudanças</summary><ul>${linhas}</ul></details>`;
}

/** "1 h 3 min", "12 min", "menos de 1 min": fácil de ler (antes "62:37" parecia horário). */
function duracao(seg) {
  const min = Math.ceil(seg / 60);
  if (min <= 1) return 'menos de 1 min';
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h ? (m ? `${h} h ${m} min` : `${h} h`) : `${m} min`;
}

/** Contagem regressiva até a próxima consulta real do agendador (sem anunciar a cada segundo). */
let relogio = null;
function ligarRelogio() {
  clearInterval(relogio);
  const tic = () => {
    const els = document.querySelectorAll('[data-proxima]');
    if (!els.length) return clearInterval(relogio);
    for (const el of els) {
      const faltam = Math.round((Date.parse(el.dataset.proxima) - Date.now()) / 1000);
      if (faltam <= 0) el.textContent = 'Consultando agora; o preço atualiza em alguns minutos.';
      else el.textContent = `Próxima consulta prevista em ${duracao(faltam)}.`;
    }
  };
  tic();
  // de 15 em 15 s: o texto muda de minuto em minuto, sem segundos correndo na tela
  relogio = setInterval(tic, 15_000);
}

let dadosViagens = null; // cache da última leitura de /api/app/viagens (cidades, meses, limite)
let avisoTopo = '';

// ---------- conta ----------

function saudacao() {
  const h = new Date().getHours();
  return h < 5 ? 'Boa noite' : h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
}

/** Resumo de verdade, a partir das viagens (sem inventar número). */
function resumoDasViagens(viagens) {
  const ativas = viagens.filter((v) => v.situacao === 'ativa');
  if (!ativas.length) return viagens.length ? 'Suas viagens estão pausadas.' : 'Diga para onde vai, e o Raero fica de olho no preço.';
  const caiu = ativas.filter((v) => v.melhor && v.inicioPorPessoa && v.melhor.porPessoa <= v.inicioPorPessoa * 0.95).length;
  const base = `O Raero está acompanhando ${plural(ativas.length, 'viagem', 'viagens')} para você.`;
  return caiu ? `${base} ${caiu === 1 ? 'Uma caiu' : `${caiu} caíram`} 5% ou mais desde que você começou.` : base;
}

const PORQUE = `
  <section class="porque" aria-labelledby="t-porque">
    <h2 id="t-porque">Por que acompanhar com o Raero</h2>
    <div class="par"><div class="eles"><b>Procurando sozinho</b>Abrir o site todo dia e ver o preço de 1 adulto.</div><div class="nos"><b>Com o Raero</b>Ele consulta de hora em hora e avisa quando cai, já com o total de quem vai.</div></div>
    <div class="par"><div class="eles"><b>Procurando sozinho</b>Sem saber se o preço de hoje é bom.</div><div class="nos"><b>Com o Raero</b>O histórico de cada viagem mostra como o preço andou.</div></div>
    <div class="par"><div class="eles"><b>Procurando sozinho</b>Site em inglês, cobrando em dólar.</div><div class="nos"><b>Com o Raero</b>O site da companhia brasileira em reais, quando dá; o mais barato sempre à mostra.</div></div>
  </section>`;

async function telaConta() {
  document.title = 'Raero — suas viagens';
  let eu;
  try {
    eu = await api('/api/app/eu');
  } catch (e) {
    if (e.status === 401) return ir('/entrar', true);
    throw e;
  }
  const aparelhos = eu.aparelhos
    .map((a) => `<li><span>${esc(a.aparelho)}${a.este ? '<span class="selo">este aparelho</span>' : ''}</span><span class="small muted">usado em ${fmtDataHora(a.vistoEm)}</span></li>`)
    .join('');
  main.innerHTML = `
    <div class="ola">
      <span class="avatar" aria-hidden="true">${esc(iniciais(eu.email))}</span>
      <div><h1>${saudacao()}</h1><p class="resumo-viagens" id="resumo-viagens"></p><p class="small muted">${esc(eu.email)}</p></div>
    </div>
    ${avisoTopo ? `<p class="feito" role="status" id="aviso-topo">${avisoTopo}</p>` : ''}
    <section aria-labelledby="t-viagens" class="secao-viagens" aria-busy="true" id="sec-viagens">
      <h2 id="t-viagens" class="visualmente-oculto">Viagens que você acompanha</h2>
      <div id="viagens">${esqueleto()}</div>
      <p class="small muted atualizado" id="atualizado" role="status"></p>
    </section>
    <section class="bloco" aria-labelledby="t-notif" id="bloco-notif">
      <h2 id="t-notif">Avisos neste aparelho</h2>
      <div id="notif"></div>
    </section>
    <section class="bloco" aria-labelledby="t-avisos" id="avisos-bloco" hidden>
      <h2 id="t-avisos">Avisos recentes</h2>
      <ul class="lista-avisos" id="avisos"></ul>
    </section>
    <details class="bloco conta-dados" id="conta-dados">
      <summary><h2>Sua conta</h2></summary>
      <p class="small muted">No Raero desde ${fmtData(eu.desde)}.</p>
      <h3>E-mails</h3>
      <label class="check"><input type="checkbox" id="novidades" ${eu.novidades ? 'checked' : ''}><span>Receber e-mails com novidades do Raero</span></label>
      ${eu.avisoEmailDisponivel ? `<label class="check"><input type="checkbox" id="aviso-email" ${eu.avisoEmail ? 'checked' : ''}><span>Receber também por e-mail os avisos de queda de preço (no máximo 1 e-mail por viagem a cada 12 horas)</span></label>` : ''}
      <p class="small muted">E-mails de entrada e de convite sempre chegam, porque fazem parte da conta.</p>
      <p class="feito" id="ok-novidades" role="status" hidden>Preferência salva.</p>
      <h3>Aparência</h3>
      <div class="aparencia" role="radiogroup" aria-label="Aparência">
        <label class="check"><input type="radio" name="tema" value="claro"><span>Clara (padrão)</span></label>
        <label class="check"><input type="radio" name="tema" value="escuro"><span>Escura</span></label>
      </div>
      <h3>Aparelhos conectados</h3>
      <ul class="lista-aparelhos">${aparelhos}</ul>
      <div class="acoes"><button class="btn" id="sair">Sair deste aparelho</button><button class="btn" id="sair-todos">Sair de todos</button></div>
      <h3>Seus dados</h3>
      <p class="small muted">Pela LGPD, você pode baixar tudo o que o Raero guarda sobre você, e pode excluir a conta quando quiser.</p>
      <div class="acoes"><a class="btn" href="/api/app/meus-dados" download>Baixar meus dados</a><button class="btn perigo" id="excluir">Excluir minha conta</button></div>
      <form id="f-excluir" class="bloco" hidden novalidate>
        <p><strong>Isto apaga a sua conta para sempre</strong>, com as viagens, os avisos, os aparelhos conectados, os consentimentos, o convite e a sua inscrição na lista de espera. Não dá para desfazer.</p>
        <label class="campo">Para confirmar, digite o seu e-mail
          <input type="email" id="confirma-email" name="confirma-email" autocomplete="off" spellcheck="false" required>
        </label>
        <p class="erro" id="erro-excluir" role="alert"></p>
        <div class="acoes"><button class="btn perigo" type="submit">Excluir para sempre</button><button class="btn" type="button" id="cancelar-excluir">Cancelar</button></div>
      </form>
    </details>`;
  const acabouDeCriar = Boolean(avisoTopo);
  avisoTopo = '';
  assinaturaViagens = '';
  carregarViagens();
  ligarTempoReal();
  montarNotificacoes().then((ligado) => {
    // só pede para ligar os avisos se este aparelho ainda não está inscrito
    if (acabouDeCriar && !ligado) {
      const bloco = $('#bloco-notif');
      bloco?.classList.add('destaque');
      const t = $('#aviso-topo');
      if (t) {
        t.textContent += ' Para receber o aviso quando o preço cair, ligue os avisos neste aparelho logo abaixo.';
        // o cartão dos avisos vem logo depois desta frase (antes ficava no fim da página)
        if (bloco) t.after(bloco);
      }
    }
  });
  // aparência: clara por padrão; a escura fica guardada só neste aparelho (public/tema.js aplica antes de pintar)
  const temaAtual = document.documentElement.dataset.tema === 'escuro' ? 'escuro' : 'claro';
  main.querySelectorAll('input[name=tema]').forEach((r) => {
    r.checked = r.value === temaAtual;
    r.addEventListener('change', () => {
      if (r.value === 'escuro') document.documentElement.dataset.tema = 'escuro';
      else delete document.documentElement.dataset.tema;
      try {
        if (r.value === 'escuro') localStorage.setItem('raero-tema', 'escuro');
        else localStorage.removeItem('raero-tema');
      } catch {
        /* sem armazenamento: vale só até fechar */
      }
    });
  });
  $('#aviso-email')?.addEventListener('change', async (ev) => {
    $('#ok-novidades').hidden = true;
    try {
      await api('/api/app/aviso-email', { method: 'POST', body: { ativo: ev.target.checked } });
      $('#ok-novidades').textContent = ev.target.checked ? 'Pronto: os avisos também chegam por e-mail.' : 'Pronto: sem avisos por e-mail.';
    } catch (e) {
      ev.target.checked = !ev.target.checked;
      $('#ok-novidades').textContent = e.message;
    }
    $('#ok-novidades').hidden = false;
  });
  $('#novidades').addEventListener('change', async (ev) => {
    $('#ok-novidades').hidden = true;
    try {
      await api('/api/app/novidades', { method: 'POST', body: { ativo: ev.target.checked } });
      $('#ok-novidades').hidden = false;
    } catch (e) {
      ev.target.checked = !ev.target.checked;
      $('#ok-novidades').hidden = false;
      $('#ok-novidades').textContent = e.message;
    }
  });
  const sair = (rota) => async () => {
    await api(rota, { method: 'POST' }).catch(() => {});
    ir('/entrar');
  };
  $('#sair').addEventListener('click', sair('/api/app/sair'));
  $('#sair-todos').addEventListener('click', sair('/api/app/sair-de-todos'));
  $('#excluir').addEventListener('click', () => {
    $('#f-excluir').hidden = false;
    $('#confirma-email').focus();
  });
  $('#cancelar-excluir').addEventListener('click', () => {
    $('#f-excluir').hidden = true;
    $('#excluir').focus();
  });
  $('#f-excluir').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const btn = ev.submitter ?? $('#f-excluir button');
    ocupado(btn, true, 'Excluindo…');
    try {
      await api('/api/app/excluir-conta', { method: 'POST', body: { confirmacao: $('#confirma-email').value } });
      main.innerHTML = '<h1>Conta excluída</h1><p class="feito" role="status">Pronto: a sua conta e os seus dados foram apagados do Raero.</p><p><a href="https://raero.com.br/">Voltar para raero.com.br</a></p>';
    } catch (e) {
      $('#erro-excluir').textContent = e.message;
      ocupado(btn, false, 'Excluir para sempre');
    }
  });
  if (location.hash === '#conta') $('#conta-dados').open = true;
}

const esqueleto = () => `<div class="esqueleto" aria-hidden="true"><span></span><span></span><span></span></div><p class="visualmente-oculto">Carregando as viagens…</p>`;

// ---------- cartão da viagem ----------

function resumoViagem(v) {
  const partes = [nomeMes(v.mes)];
  if (v.diaDe || v.diaAte) partes.push(v.diaDe && v.diaAte ? `dias ${v.diaDe} a ${v.diaAte}` : v.diaDe ? `a partir do dia ${v.diaDe}` : `até o dia ${v.diaAte}`);
  const pax = [plural(v.adultos, 'adulto', 'adultos')];
  if (v.criancas) pax.push(plural(v.criancas, 'criança', 'crianças'));
  if (v.bebes) pax.push(plural(v.bebes, 'bebê no colo', 'bebês no colo'));
  partes.push(pax.join(', '));
  partes.push(v.soDireto ? 'só voo direto' : 'com ou sem parada');
  if (v.maxPorPessoa) partes.push(`avisar abaixo de ${brl(v.maxPorPessoa)} por pessoa`);
  return partes.join(' · ');
}

function grupoTexto(v) {
  const pax = [plural(v.adultos, 'adulto', 'adultos')];
  if (v.criancas) pax.push(plural(v.criancas, 'criança', 'crianças'));
  if (v.bebes) pax.push(plural(v.bebes, 'bebê no colo', 'bebês no colo'));
  return pax.length > 1 ? `${pax.slice(0, -1).join(', ')} e ${pax.at(-1)}` : pax[0];
}

/**
 * Onde comprar (ADR 0018). Voo de companhia brasileira: o botão principal leva ao site dela (português,
 * reais, Pix, parcelado), com o que preencher. O preço visto na Aviasales nunca some: fica no botão ao lado.
 */
/** Quanto o preço daquela data mudou desde o último aviso (para quem chegou pelo aviso). */
function desdeOAviso(v) {
  const u = v.ultimoAviso;
  if (!u) return '';
  const quando = `no aviso de ${fmtDataHora(u.em)} (${diaMes(u.data)})`;
  if (u.agoraPorPessoa === null) return `<p class="small muted">${brl(u.porPessoa)} por pessoa ${quando}. Essa data não aparece mais na consulta de agora.</p>`;
  const dif = Math.round(u.agoraPorPessoa - u.porPessoa);
  if (dif === 0) return `<p class="small muted">Igual ${quando}: ${brl(u.porPessoa)} por pessoa.</p>`;
  return dif < 0
    ? `<p class="small caiu-txt"><span aria-hidden="true">↓</span> ${brl(-dif)} mais barato do que ${quando}, que era ${brl(u.porPessoa)}.</p>`
    : `<p class="small subiu-txt"><span aria-hidden="true">↑</span> Subiu ${brl(dif)} desde ${quando}, que era ${brl(u.porPessoa)}.</p>`;
}

/** Conferência em tempo real (Google Flights, em reais) e os dois preços às claras. */
function blocoConferencia(v, b) {
  const c = b.conferencia;
  if (!c) return '';
  const hora = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' }).format(new Date(c.conferidoEm));
  if (c.situacao === 'diferente') {
    return `<p class="small aviso-preco">No Google Flights às ${hora}, a partir de ${brl(c.googleMenor)}: o preço pode ter mudado.</p>`;
  }
  const linhas = [];
  if (c.precoBr !== null && c.companhiaBr) linhas.push(`<li><strong>${brl(c.precoBr)}</strong> por pessoa no site da ${esc(c.companhiaBr)}, em reais</li>`);
  if (c.precoBr === null || c.maisBarato < c.precoBr) {
    const eco = c.precoBr !== null ? c.precoBr - c.maisBarato : 0;
    const grupo = v.pessoasPagantes > 1 && eco > 0 ? `: economia de ${brl(eco * v.pessoasPagantes)} para o grupo` : eco > 0 ? `: economia de ${brl(eco)}` : '';
    const onde = c.maisBaratoOnde === 'google'
      ? `no Google Flights${c.maisBaratoCia ? ` (${esc(c.maisBaratoCia)})` : ''}`
      : 'na Aviasales (alguns vendedores cobram em dólar, com IOF e câmbio)';
    linhas.push(`<li><strong>${brl(c.maisBarato)}</strong> por pessoa, o mais barato, ${onde}${grupo}</li>`);
  }
  return `<div class="conferido"><p class="small"><span aria-hidden="true">✓</span> Conferido no Google Flights às ${hora}</p><ul class="dois-precos">${linhas.join('')}</ul></div>`;
}

function botoesCompra(v, b) {
  const aviasales = `/api/app/ir/${v.id}?d=${b.data}`;
  const avisoAviasales = '<p class="small muted">Abre a busca daquela data na Aviasales, que compara vendedores. O site é em inglês e mostra os preços em dólar; alguns vendedores cobram em dólar (com IOF e câmbio).</p>';
  if (!b.siteCompanhia) {
    return `<a class="btn primario largo" href="${aviasales}" target="_blank" rel="noopener">Ver os voos de ${diaMes(b.data)} na Aviasales</a>${avisoAviasales}`;
  }
  const cia = esc(b.siteCompanhia);
  const siteCia = `/api/app/cia/${v.id}?d=${b.data}`;
  // o mais barato vai para o destaque se a economia passar de 8% ou R$ 50 por pessoa (ADR 0018)
  if (b.buscaCompanhiaConferida && !(b.conferencia && b.conferencia.maisBaratoGanha)) {
    // busca preenchida conferida: o site da companhia brasileira vem primeiro; o preço da Aviasales continua à mostra
    return `
      <a class="btn primario largo" href="${siteCia}" target="_blank" rel="noopener">Comprar no site da ${cia}</a>
      <p class="small muted">Abre a busca da ${cia} já com a rota, a data e o grupo. Lá o preço é em reais e pode ser diferente do visto aqui.</p>
      <a class="btn secundario largo" href="${aviasales}" target="_blank" rel="noopener">Ver o preço de ${brl(b.porPessoa)} na Aviasales</a>${avisoAviasales}`;
  }
  // sem busca preenchida conferida: nunca mandar para uma página inicial como botão principal
  const rota = `${esc(v.origem.cidade ?? v.origem.nome)} → ${esc(v.destino.cidade ?? v.destino.nome)}`;
  return `
      <a class="btn primario largo" href="${aviasales}" target="_blank" rel="noopener">Ver os voos de ${diaMes(b.data)} na Aviasales (desde ${brl(b.porPessoa)})</a>${avisoAviasales}
      <a class="btn secundario largo" href="${siteCia}" target="_blank" rel="noopener">Prefiro o site da ${cia}</a>
      <p class="small muted como-preencher">Abre a página inicial da ${cia}; lá você escolhe <strong>${rota}</strong>, só ida, <strong>${diaMes(b.data)}</strong>, <strong>${esc(grupoTexto(v))}</strong>. Preço em reais, que pode ser diferente do visto aqui.</p>`;
}

/** Promoção fora das datas da pessoa (ADR 0021): o preço do aviso, o de agora naquela data e o botão daquela data. */
function blocoPromo(v) {
  const p = v.promo;
  if (!p) return '';
  const melhor = v.melhor ? v.melhor.porPessoa : null;
  const agora = p.agoraPorPessoa === null
    ? '<p class="small muted">Essa data não aparece mais na consulta de agora: o preço pode ter acabado.</p>'
    : p.agoraPorPessoa > p.porPessoa
      ? `<p class="small subiu-txt"><span aria-hidden="true">↑</span> Agora ${brl(p.agoraPorPessoa)} por pessoa (subiu desde o aviso).</p>`
      : '';
  const conferido = p.conferencia === 'confirmado' && p.conferidoEm
    ? `<p class="small"><span aria-hidden="true">✓</span> Conferido no Google Flights às ${new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' }).format(new Date(p.conferidoEm))}.</p>`
    : '<p class="small muted">Preço visto na Aviasales; não deu para conferir em tempo real.</p>';
  return `
    <section class="promo" aria-labelledby="tp-${v.id}">
      <h4 id="tp-${v.id}">Promoção fora das suas datas</h4>
      <p class="promo-preco"><strong>${brl(p.porPessoa)}</strong> <span>por pessoa, ${diaMes(p.data)}</span></p>
      ${melhor ? `<p class="small">Nas suas datas, o menor agora é ${brl(melhor)}${v.pessoasPagantes > 1 && melhor > p.porPessoa ? `: ${brl((melhor - p.porPessoa) * v.pessoasPagantes)} a menos para ${v.pessoasPagantes} pessoas, se der para mudar a data` : ''}.</p>` : ''}
      ${agora}${conferido}
      <a class="btn secundario largo" href="/api/app/ir/${v.id}?d=${p.data}" target="_blank" rel="noopener">Ver os voos de ${diaMes(p.data)} na Aviasales</a>
      <p class="small muted">Preço indicativo: pode mudar a qualquer momento. Confira no site antes de pagar.</p>
    </section>`;
}

function cartaoViagem(v) {
  let preco;
  if (!v.melhor) {
    preco = v.situacao === 'ativa'
      ? '<div class="sem-preco"><span class="radar-mini" aria-hidden="true"></span><p>Ainda sem preço. A primeira consulta acontece em até 1 hora; se a fonte não tiver dado para essa rota e mês, nada aparece aqui.</p></div>'
      : '<p class="muted">Viagem pausada: o Raero não está consultando o preço.</p>';
  } else {
    const b = v.melhor;
    const voo = [b.companhia, b.horario ? `saída ${b.horario}` : null, b.paradas === 0 ? 'direto' : b.paradas ? plural(b.paradas, 'parada', 'paradas') : null].filter(Boolean).join(', ');
    const queda = v.inicioPorPessoa && b.porPessoa < v.inicioPorPessoa ? Math.round((1 - b.porPessoa / v.inicioPorPessoa) * 100) : 0;
    // estilo B (protótipo de 05/12): comprar logo depois do preço; a prova junta, embaixo; depois o histórico
    preco = `
      ${queda >= 1 ? `<p class="caiu"><span aria-hidden="true">↓</span> Caiu ${queda}% desde que você começou a acompanhar</p>` : ''}
      ${botoesCompra(v, b)}
      <section class="prova" aria-labelledby="tprova-${v.id}">
        <h4 id="tprova-${v.id}">De onde vem este preço</h4>
        ${blocoConferencia(v, b)}
        <p class="small muted">Visto ${b.vistoEm ? `em ${fmtDataHora(b.vistoEm)} ` : ''}na fonte: ${esc(v.fonte)}. Pode mudar: confira no site antes de pagar.</p>
        ${voo ? `<p class="small muted">${esc(voo)}</p>` : ''}
        ${desdeOAviso(v)}
      </section>
      ${historicoViagem(v)}`;
  }
  // Direção B (escolhida pelo CEO em 03/12/2026): a viagem é um bilhete. Cidade em destaque, código como detalhe.
  const cidade = (p) => esc(p.cidade ?? p.nome);
  const detalhe = (p) => `${esc(p.code)}${p.cidade && p.nome && p.nome !== p.cidade ? ` · ${esc(String(p.nome).replace(/^.*\((.*)\)$/, '$1'))}` : ''}`;
  const quandoVai = v.diaDe || v.diaAte ? resumoViagem(v).split(' · ').slice(0, 2).join(', ') : nomeMes(v.mes);
  const b = v.melhor;
  const queda = b && v.inicioPorPessoa && b.porPessoa < v.inicioPorPessoa ? Math.round((1 - b.porPessoa / v.inicioPorPessoa) * 100) : 0;
  const carimbo = v.situacao === 'pausada'
    ? '<span class="carimbo cinza">Pausada</span>'
    : b && v.inicioPorPessoa && b.porPessoa <= v.inicioPorPessoa * 0.95
      ? `<span class="carimbo"><span aria-hidden="true">↓</span> ${queda}%<br>desde o início</span>`
      : '<span class="carimbo cinza">Vigiando</span>';
  return `
    <article class="bilhete viagem" id="viagem-${v.id}" aria-labelledby="tv-${v.id}">
      <div class="bilhete-cima">
        <h3 class="rota" id="tv-${v.id}">
          <span class="ponta"><span class="cidade">${cidade(v.origem)}</span><span class="cod">${detalhe(v.origem)}</span></span>
          <span class="aviao" aria-hidden="true">✈</span><span class="visualmente-oculto">para</span>
          <span class="ponta fim"><span class="cidade">${cidade(v.destino)}</span><span class="cod">${detalhe(v.destino)}</span></span>
        </h3>
        <p class="bilhete-info"><span>${esc(quandoVai)}, só ida</span><span>${esc(grupoTexto(v))}</span></p>
      </div>
      <div class="picote" aria-hidden="true"></div>
      <div class="bilhete-baixo">
        ${b
          ? `<p class="preco"><strong>${brl(b.porPessoa)}</strong> <span>por pessoa, ${diaMes(b.data)}</span></p>
             ${v.pessoasPagantes > 1 ? `<p class="total">${brl(b.totalEstimado)} para ${v.pessoasPagantes} pessoas que pagam <span class="muted">(estimativa)</span></p>` : ''}`
          : `<p class="preco sem"><span>${v.situacao === 'ativa' ? 'Ainda sem preço' : 'Sem consulta enquanto pausada'}</span></p>`}
        ${carimbo}
      </div>
      <div class="bilhete-resto">
        ${v.situacao === 'ativa' ? `<p class="consulta"><span class="pulso" aria-hidden="true"></span><span>${v.ultimaConsulta ? `Última consulta ${quando(v.ultimaConsulta)}${b ? `: menor preço visto ${brl(b.porPessoa)} por pessoa` : ''}.` : 'Ainda não consultada.'} <span data-proxima="${v.proximaConsulta}" class="proxima"></span></span></p>` : ''}
        ${preco}
        ${blocoPromo(v)}
        ${v.diaDe || v.diaAte || v.soDireto || v.maxPorPessoa ? `<p class="small muted">${esc(resumoViagem(v))}</p>` : ''}
        ${v.promoFora !== null && v.promoFora !== undefined && v.situacao === 'ativa' ? `<label class="check"><input type="checkbox" data-promo="${v.id}" ${v.promoFora ? 'checked' : ''}><span>Avisar também promoções fora das minhas datas (até 15 dias antes ou depois, no máximo 1 aviso por semana)</span></label>` : ''}
        <div class="acoes acoes-viagem">
          <button class="btn" data-acao="${v.situacao === 'ativa' ? 'pausar' : 'retomar'}" data-id="${v.id}" aria-label="${v.situacao === 'ativa' ? 'Pausar' : 'Retomar'} a viagem ${cidade(v.origem)} para ${cidade(v.destino)}">${v.situacao === 'ativa' ? 'Pausar' : 'Retomar'}</button>
          <button class="btn" data-acao="apagar" data-id="${v.id}" aria-label="Apagar a viagem ${cidade(v.origem)} para ${cidade(v.destino)}">Apagar</button>
        </div>
        ${v.situacao === 'ativa' && v.convites.enviados < v.convites.limite ? `
        <form class="convidar" data-convidar="${v.id}" novalidate>
          <label class="campo" for="conv-${v.id}">Quem mais vai nessa viagem? Convide para acompanhar o preço junto</label>
          <div class="linha-convite">
            <input type="email" id="conv-${v.id}" name="email" autocomplete="off" inputmode="email" spellcheck="false" placeholder="e-mail da pessoa…">
            <button class="btn" type="submit">Convidar</button>
          </div>
          <p class="small muted">A pessoa recebe um e-mail com o seu endereço e um link para acompanhar esta viagem.${v.convites.enviados ? ` Você já convidou ${plural(v.convites.enviados, 'pessoa', 'pessoas')}; ${plural(v.convites.aceitos, 'aceitou', 'aceitaram')}.` : ''}</p>
          <p class="erro" role="alert"></p>
        </form>` : ''}
      </div>
    </article>`;
}

// ---------- tempo real: a tela se atualiza sozinha enquanto está aberta ----------

const ATUALIZAR_A_CADA_MS = 45_000;
let atualizador = null;
let assinaturaViagens = '';
let ultimaLeitura = 0;

/** A pessoa está mexendo num cartão (digitando um convite, confirmando "apagar"): não redesenhar agora. */
function mexendoNaViagem() {
  const alvo = $('#viagens');
  if (!alvo) return false;
  const ativo = document.activeElement;
  if (ativo && alvo.contains(ativo) && /^(INPUT|TEXTAREA|SELECT)$/.test(ativo.tagName)) return true;
  return Boolean(alvo.querySelector('[data-confirmar="1"]'));
}

function atualizarAgora() {
  if (location.pathname.replace(/\/+$/, '') !== '/conta' || !$('#viagens')) return;
  carregarViagens(true);
}

/** Liga a atualização: de tempos em tempos com a tela visível, e na hora ao voltar para a tela. */
function ligarTempoReal() {
  clearInterval(atualizador);
  atualizador = setInterval(() => {
    if (location.pathname.replace(/\/+$/, '') !== '/conta' || !$('#viagens')) return clearInterval(atualizador);
    if (document.visibilityState === 'visible') atualizarAgora();
  }, ATUALIZAR_A_CADA_MS);
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && Date.now() - ultimaLeitura > 5_000) atualizarAgora();
});
window.addEventListener('pageshow', (ev) => ev.persisted && atualizarAgora());
window.addEventListener('online', atualizarAgora);
// push recebido com a tela aberta (o service worker avisa) ou toque numa notificação
navigator.serviceWorker?.addEventListener('message', (ev) => {
  const m = ev.data || {};
  if (m.tipo === 'aviso') atualizarAgora();
  if (typeof m.hash === 'string' && m.hash.startsWith('#viagem-')) {
    carregarViagens(true).then(() => document.getElementById(m.hash.slice(1))?.scrollIntoView({ block: 'start' }));
  }
});
navigator.serviceWorker?.startMessages?.();

async function carregarViagens(silencioso = false) {
  const alvo = $('#viagens');
  const sec = $('#sec-viagens');
  if (!alvo) return;
  let d;
  try {
    d = await api('/api/app/viagens');
  } catch (e) {
    if (silencioso) {
      // atualização em segundo plano: mantém o que está na tela; só sai se a sessão acabou
      if (e.status === 401) ir('/entrar', true);
      return;
    }
    sec.removeAttribute('aria-busy');
    alvo.innerHTML = `<div class="estado-erro" role="alert"><p>Não deu para carregar as suas viagens agora (${esc(e.message)}).</p><button class="btn" id="tentar">Tentar de novo</button></div>`;
    $('#tentar').addEventListener('click', () => {
      alvo.innerHTML = esqueleto();
      carregarViagens();
    });
    return;
  }
  ultimaLeitura = Date.now();
  const assinatura = JSON.stringify([d.viagens, d.avisos]);
  if (silencioso && (assinatura === assinaturaViagens || mexendoNaViagem() || !$('#viagens'))) return;
  const mudou = silencioso && assinaturaViagens !== '';
  assinaturaViagens = assinatura;
  // guarda o que estava aberto (linha do tempo, convidar) para reabrir depois de redesenhar
  const abertos = new Set(
    [...alvo.querySelectorAll('article[id]')].flatMap((art) => [...art.querySelectorAll('details')].map((x, i) => (x.open ? `${art.id}:${i}` : null)).filter(Boolean)),
  );
  dadosViagens = d;
  sec.removeAttribute('aria-busy');
  const resumo = $('#resumo-viagens');
  if (resumo) resumo.textContent = resumoDasViagens(d.viagens);
  const ativas = d.viagens.filter((v) => v.situacao === 'ativa').length;
  const botaoNova = ativas < d.limite
    ? `<a class="btn ${d.viagens.length ? 'secundario' : 'primario'} largo nova" href="/nova-viagem" data-nav>+ Acompanhar uma viagem</a>`
    : `<p class="small muted">No teste, cada pessoa acompanha até ${d.limite} viagens ao mesmo tempo. Pause ou apague uma para incluir outra.</p>`;
  alvo.innerHTML = d.viagens.length
    ? `${d.viagens.map(cartaoViagem).join('')}${botaoNova}`
    : `<div class="estado-vazio">
        <img src="/brand/raero-symbol.svg" alt="" width="64" height="64">
        <h3>Diga para onde vai, e o Raero fica de olho.</h3>
        <p class="muted">Escolha a rota e o mês. O Raero acompanha o preço e avisa quando cair.</p>
        ${botaoNova}
      </div>${PORQUE}`;
  const avisos = d.avisos ?? [];
  $('#avisos-bloco').hidden = avisos.length === 0;
  $('#avisos').innerHTML = avisos.map((a) => `<li><strong>${esc(a.title)}</strong><span>${esc(a.body)}</span><span class="small muted">${fmtDataHora(a.created_at)}</span></li>`).join('');
  if (avisos.some((a) => !a.read_at)) api('/api/app/avisos/lidos', { method: 'POST' }).catch(() => {});
  alvo.querySelectorAll('[data-nav]').forEach((a) => a.addEventListener('click', (ev) => (ev.preventDefault(), ir(a.getAttribute('href')))));
  ligarRelogio();
  alvo.querySelectorAll('article[id]').forEach((art) => art.querySelectorAll('details').forEach((x, i) => abertos.has(`${art.id}:${i}`) && (x.open = true)));
  if (mudou) {
    // mesmo fuso das outras horas da tela (Brasília)
    $('#atualizado').textContent = `Atualizado às ${new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' }).format(new Date())}.`;
  }
  alvo.querySelectorAll('[data-promo]').forEach((c) =>
    c.addEventListener('change', async () => {
      c.disabled = true;
      try {
        await api(`/api/app/viagens/${c.dataset.promo}/promo`, { method: 'POST', body: { ligado: c.checked } });
      } catch (e) {
        c.checked = !c.checked;
        const label = c.closest('label');
        let erro = label?.nextElementSibling?.classList.contains('erro-acao') ? label.nextElementSibling : null;
        if (!erro && label) {
          erro = document.createElement('p');
          erro.className = 'erro erro-acao';
          erro.setAttribute('role', 'alert');
          label.after(erro);
        }
        if (erro) erro.textContent = e.message;
      } finally {
        c.disabled = false;
      }
    }),
  );
  alvo.querySelectorAll('[data-acao]').forEach((b) =>
    b.addEventListener('click', async () => {
      if (b.dataset.acao === 'apagar' && b.dataset.confirmar !== '1') {
        b.dataset.confirmar = '1';
        b.dataset.rotulo = b.getAttribute('aria-label') ?? '';
        b.textContent = 'Confirmar: apagar';
        b.setAttribute('aria-label', `Confirmar: ${b.dataset.rotulo.replace(/^A/, 'a')}`);
        b.classList.add('perigo');
        // desistiu: em 8 s o botão volta ao normal e a tela volta a se atualizar sozinha
        setTimeout(() => {
          if (!b.isConnected || b.dataset.confirmar !== '1') return;
          delete b.dataset.confirmar;
          b.textContent = 'Apagar';
          b.setAttribute('aria-label', b.dataset.rotulo);
          b.classList.remove('perigo');
        }, 8_000);
        return;
      }
      b.disabled = true;
      try {
        await api(`/api/app/viagens/${b.dataset.id}/${b.dataset.acao}`, { method: 'POST' });
        carregarViagens();
      } catch (e) {
        b.disabled = false;
        // uma mensagem só por botão: tentar de novo troca o texto em vez de empilhar
        let erro = b.nextElementSibling?.classList.contains('erro-acao') ? b.nextElementSibling : null;
        if (!erro) {
          erro = document.createElement('span');
          erro.className = 'erro erro-acao';
          erro.setAttribute('role', 'alert');
          b.after(erro);
        }
        erro.textContent = e.message;
      }
    }),
  );
  alvo.querySelectorAll('form[data-convidar]').forEach((fc) =>
    fc.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const btn = fc.querySelector('button');
      const erro = fc.querySelector('.erro');
      const email = fc.email.value.trim();
      erro.textContent = '';
      if (!email) {
        erro.textContent = 'Digite o e-mail de quem vai na viagem.';
        fc.email.focus();
        return;
      }
      ocupado(btn, true, 'Enviando…');
      try {
        await api(`/api/app/viagens/${fc.dataset.convidar}/convidar`, { method: 'POST', body: { email } });
        fc.outerHTML = `<p class="feito" role="status">Convite enviado para ${esc(email)}.</p>`;
      } catch (e) {
        erro.textContent = e.message;
        ocupado(btn, false, 'Convidar');
      }
    }),
  );
}

// ---------- nova viagem ----------

/** Campo de cidade com sugestões (combobox acessível: setas, Enter, Esc). */
function campoCidade(id, rotulo, cidades) {
  return `
    <div class="campo-cidade" data-campo="${id}">
      <label for="${id}-busca">${rotulo}</label>
      <input type="text" id="${id}-busca" name="${id}-busca" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="${id}-lista" autocomplete="off" spellcheck="false" placeholder="Digite a cidade ou o aeroporto…" aria-describedby="${id}-erro">
      <input type="hidden" id="${id}" name="${id}">
      <ul id="${id}-lista" role="listbox" class="sugestoes" hidden></ul>
      <p class="erro" id="${id}-erro"></p>
    </div>`;
}

function ligarCidade(id, cidades) {
  const busca = $(`#${id}-busca`);
  const valor = $(`#${id}`);
  const lista = $(`#${id}-lista`);
  let ativo = -1;
  let itens = [];
  const fechar = () => {
    lista.hidden = true;
    busca.setAttribute('aria-expanded', 'false');
    busca.removeAttribute('aria-activedescendant');
    ativo = -1;
  };
  const escolher = (p) => {
    valor.value = p.code;
    busca.value = rotuloLocal(p);
    busca.removeAttribute('aria-invalid');
    $(`#${id}-erro`).textContent = '';
    fechar();
    valor.dispatchEvent(new Event('change', { bubbles: true }));
  };
  const marcar = (i) => {
    ativo = i;
    lista.querySelectorAll('[role=option]').forEach((li, j) => li.setAttribute('aria-selected', String(j === i)));
    if (i >= 0) {
      busca.setAttribute('aria-activedescendant', `${id}-op-${i}`);
      lista.children[i]?.scrollIntoView({ block: 'nearest' });
    }
  };
  const abrir = () => {
    const q = semAcento(busca.value).trim();
    valor.value = '';
    itens = (q
      ? cidades.filter((p) => semAcento(`${p.cidade} ${p.aeroporto} ${p.uf} ${p.code} ${p.apelidos ?? ''}`).includes(q))
      : cidades
    ).slice(0, 8);
    lista.innerHTML = itens.length
      ? itens.map((p, i) => `<li role="option" id="${id}-op-${i}" aria-selected="false" data-i="${i}"><strong>${esc(p.cidade)}</strong><span>${esc(p.aeroporto)} · ${esc(p.uf)}</span></li>`).join('')
      : '<li class="nada" role="presentation">Nenhuma cidade com esse nome. O Raero acompanha cidades do Brasil e alguns destinos fora dele.</li>';
    lista.hidden = false;
    busca.setAttribute('aria-expanded', 'true');
    marcar(itens.length ? 0 : -1);
  };
  busca.addEventListener('input', () => {
    busca.removeAttribute('aria-invalid');
    $(`#${id}-erro`).textContent = '';
    abrir();
  });
  busca.addEventListener('focus', () => { if (!valor.value) abrir(); });
  busca.addEventListener('keydown', (ev) => {
    if (lista.hidden && (ev.key === 'ArrowDown' || ev.key === 'ArrowUp')) return abrir();
    if (ev.key === 'ArrowDown') { ev.preventDefault(); marcar(Math.min(ativo + 1, itens.length - 1)); }
    else if (ev.key === 'ArrowUp') { ev.preventDefault(); marcar(Math.max(ativo - 1, 0)); }
    else if (ev.key === 'Enter' && !lista.hidden && ativo >= 0) { ev.preventDefault(); escolher(itens[ativo]); }
    else if (ev.key === 'Escape') fechar();
  });
  lista.addEventListener('mousedown', (ev) => ev.preventDefault());
  lista.addEventListener('click', (ev) => {
    const li = ev.target.closest('[data-i]');
    if (li) escolher(itens[Number(li.dataset.i)]);
  });
  busca.addEventListener('blur', () => {
    // texto digitado que corresponde a uma única cidade vale como escolha
    if (!valor.value && itens.length === 1) escolher(itens[0]);
    fechar();
  });
  return { set: (code) => { const p = cidades.find((c) => c.code === code); if (p) escolher(p); else { valor.value = ''; busca.value = ''; } } };
}

/** Passageiros com − e +. */
function contador(id, rotulo, ajuda, min, max, valor) {
  return `
    <div class="contador-pax" data-contador="${id}" data-min="${min}" data-max="${max}">
      <div><span class="rotulo" id="${id}-rotulo">${rotulo}</span><span class="small muted">${ajuda}</span></div>
      <div class="controle" role="group" aria-labelledby="${id}-rotulo">
        <button type="button" class="redondo" data-passo="-1" aria-label="Menos ${rotulo.toLowerCase()}">−</button>
        <output id="${id}" aria-live="polite">${valor}</output>
        <button type="button" class="redondo" data-passo="1" aria-label="Mais ${rotulo.toLowerCase()}">+</button>
      </div>
    </div>`;
}

/** Máscara de moeda: só dígitos, sempre em centavos ("50000" vira "R$ 500,00"). */
function mascaraReais(input) {
  const formatar = () => {
    const dig = input.value.replace(/\D/g, '').replace(/^0+/, '').slice(0, 7);
    input.value = dig ? brlCentavos(Number(dig) / 100) : '';
  };
  input.addEventListener('input', formatar);
  return () => {
    const dig = input.value.replace(/\D/g, '');
    return dig ? Number(dig) / 100 : null;
  };
}

function ultimoDia(mes) {
  const [y, m] = mes.split('-').map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

async function telaNovaViagem() {
  document.title = 'Raero — acompanhar uma viagem';
  let d = dadosViagens;
  if (!d) {
    try {
      d = dadosViagens = await api('/api/app/viagens');
    } catch (e) {
      if (e.status === 401) return ir('/entrar', true);
      throw e;
    }
  }
  const ativas = d.viagens.filter((v) => v.situacao === 'ativa').length;
  if (ativas >= d.limite) {
    avisoTopo = `No teste, cada pessoa acompanha até ${d.limite} viagens ao mesmo tempo. Pause ou apague uma para incluir outra.`;
    return ir('/conta');
  }
  const hoje = new Date().toISOString().slice(0, 10);
  main.innerHTML = `
    <p><a href="/conta" data-nav class="voltar">← Suas viagens</a></p>
    <h1>Acompanhar uma viagem</h1>
    <article class="bilhete previa" aria-hidden="true">
      <div class="bilhete-cima">
        <div class="rota"><span class="ponta"><span class="cidade" id="pv-de">De onde?</span><span class="cod" id="pv-de-cod">&nbsp;</span></span><span class="aviao">✈</span><span class="ponta fim"><span class="cidade" id="pv-para">Para onde?</span><span class="cod" id="pv-para-cod">&nbsp;</span></span></div>
        <p class="bilhete-info"><span id="pv-quando">Quando?</span><span id="pv-quem">1 adulto</span></p>
      </div>
    </article>
    <p class="etapa-contagem" id="etapa-contagem" aria-live="polite"></p>
    <form id="f-viagem" class="form-viagem" novalidate>
      <fieldset class="bloco etapa" data-etapa="1" data-nome="Para onde" tabindex="-1">
        <legend>Para onde você vai</legend>
        ${campoCidade('v-origem', 'De onde você sai', d.cidades)}
        <button type="button" class="trocar" id="trocar" aria-label="Trocar origem e destino">⇅ Trocar</button>
        ${campoCidade('v-destino', 'Para onde vai', d.cidades)}
        <p class="aviso small" id="aviso-intl" hidden>Viagem internacional: o preço também vem das buscas recentes na Aviasales, em reais. Em rotas menos procuradas o primeiro preço pode demorar, e taxas, bagagem e documentos se confirmam no site de compra.</p>
      </fieldset>
      <fieldset class="bloco etapa" data-etapa="2" data-nome="Quando" tabindex="-1" hidden>
        <legend>Quando é a ida</legend>
        <div class="meses" role="radiogroup" aria-label="Mês da ida">
          ${d.meses.map((m, i) => { const c = mesCurto(m); return `<label class="mes"><input type="radio" name="mes" value="${m}"${i === 0 ? ' checked' : ''}><span><strong>${esc(c.mes)}</strong><small>${c.ano}</small></span></label>`; }).join('')}
        </div>
        <button type="button" class="chave" role="switch" aria-checked="false" id="so-dias"><span class="trilho" aria-hidden="true"></span>Só alguns dias do mês</button>
        <div class="grade2" id="dias" hidden>
          <label class="campo">A partir de<input type="date" id="v-de" name="v-de"></label>
          <label class="campo">Até<input type="date" id="v-ate" name="v-ate"></label>
        </div>
        <p class="erro" id="v-dias-erro"></p>
      </fieldset>
      <fieldset class="bloco etapa" data-etapa="3" data-nome="Quem vai" tabindex="-1" hidden>
        <legend>Quem vai</legend>
        ${contador('v-adultos', 'Adultos', '12 anos ou mais', 1, 9, 1)}
        ${contador('v-criancas', 'Crianças', '2 a 11 anos', 0, 8, 0)}
        ${contador('v-bebes', 'Bebês no colo', 'até 2 anos, não entram no total', 0, 4, 0)}
        <p class="erro" id="v-pax-erro"></p>
      </fieldset>
      <fieldset class="bloco etapa" data-etapa="4" data-nome="Preferências" tabindex="-1" hidden>
        <legend>Preferências</legend>
        <button type="button" class="chave" role="switch" aria-checked="false" id="so-direto"><span class="trilho" aria-hidden="true"></span>Só voo direto</button>
        <label class="rotulo-campo" for="v-max">Avisar só abaixo de, por pessoa <span class="muted">(opcional)</span></label>
        <input type="text" id="v-max" name="v-max" inputmode="numeric" autocomplete="off" placeholder="R$ 500,00" aria-describedby="v-max-ajuda v-max-erro">
        <p class="small muted" id="v-max-ajuda">Sem valor, o Raero avisa sempre que o preço cair 5% ou mais.</p>
        <p class="erro" id="v-max-erro"></p>
      </fieldset>
      <p class="small muted" id="nota-consulta" hidden>O Raero consulta o preço de 1 adulto, só ida, em cache da Aviasales, mais ou menos de hora em hora. O total do grupo é uma estimativa.</p>
      <div class="rodape-acao">
        <p class="erro" id="erro-viagem" role="alert"></p>
        <div class="etapas-nav">
          <button class="btn" type="button" id="etapa-voltar" hidden>Voltar</button>
          <button class="btn primario largo" type="button" id="etapa-avancar">Continuar</button>
          <button class="btn primario largo" type="submit" id="salvar-viagem" hidden><span class="radar-btn" aria-hidden="true"></span><span class="txt">Começar a acompanhar</span></button>
        </div>
      </div>
    </form>`;
  main.querySelectorAll('[data-nav]').forEach((a) => a.addEventListener('click', (ev) => (ev.preventDefault(), ir(a.getAttribute('href')))));
  const origem = ligarCidade('v-origem', d.cidades);
  const destino = ligarCidade('v-destino', d.cidades);
  const intl = (code) => Boolean(d.cidades.find((c) => c.code === code)?.internacional);
  const avisoIntl = () => { $('#aviso-intl').hidden = !(intl($('#v-origem').value) || intl($('#v-destino').value)); };
  $('#v-origem').addEventListener('change', avisoIntl);
  $('#v-destino').addEventListener('change', avisoIntl);
  $('#v-origem-busca').addEventListener('input', avisoIntl);
  $('#v-destino-busca').addEventListener('input', avisoIntl);
  $('#trocar').addEventListener('click', () => {
    const o = $('#v-origem').value;
    const de = $('#v-destino').value;
    origem.set(de);
    destino.set(o);
  });
  const chave = (b, aoMudar) => b.addEventListener('click', () => {
    const on = b.getAttribute('aria-checked') !== 'true';
    b.setAttribute('aria-checked', String(on));
    aoMudar?.(on);
  });
  const mesEscolhido = () => main.querySelector('input[name=mes]:checked').value;
  const limitarDias = () => {
    const m = mesEscolhido();
    const min = m === hoje.slice(0, 7) ? hoje : `${m}-01`;
    const max = `${m}-${String(ultimoDia(m)).padStart(2, '0')}`;
    for (const el of [$('#v-de'), $('#v-ate')]) {
      el.min = min;
      el.max = max;
      if (el.value && (el.value < min || el.value > max)) el.value = '';
    }
  };
  chave($('#so-dias'), (on) => {
    $('#dias').hidden = !on;
    if (on) { limitarDias(); $('#v-de').focus(); }
  });
  chave($('#so-direto'));
  main.querySelectorAll('input[name=mes]').forEach((r) => r.addEventListener('change', limitarDias));
  main.querySelectorAll('[data-contador]').forEach((c) => {
    const out = c.querySelector('output');
    const min = Number(c.dataset.min);
    const max = Number(c.dataset.max);
    const atualizar = () => {
      const n = Number(out.value);
      c.querySelector('[data-passo="-1"]').disabled = n <= min;
      c.querySelector('[data-passo="1"]').disabled = n >= max;
    };
    c.querySelectorAll('[data-passo]').forEach((b) => b.addEventListener('click', () => {
      out.value = String(Math.min(max, Math.max(min, Number(out.value) + Number(b.dataset.passo))));
      atualizar();
      $('#v-pax-erro').textContent = '';
    }));
    atualizar();
  });
  const lerMax = mascaraReais($('#v-max'));

  const erroCampo = (id, msg, foco) => {
    const el = $(`#${id}-erro`);
    if (el) el.textContent = msg;
    if (foco) { foco.setAttribute('aria-invalid', 'true'); }
    return foco;
  };
  // ---- etapas guiadas (Direção B): uma por vez, o bilhete de prévia se monta em cima ----
  let etapa = 1;
  let viuQuando = false; // depois de passar pela etapa 2, o bilhete guarda o mês mesmo ao voltar
  const TOTAL = 4;
  const fieldsets = [...main.querySelectorAll('fieldset.etapa')];
  const lugar = (code) => d.cidades.find((c) => c.code === code);
  const atualizarPrevia = () => {
    const o = lugar($('#v-origem').value);
    const de = lugar($('#v-destino').value);
    $('#pv-de').textContent = o ? o.cidade : 'De onde?';
    $('#pv-de-cod').textContent = o ? o.code : '\u00a0';
    $('#pv-para').textContent = de ? de.cidade : 'Para onde?';
    $('#pv-para-cod').textContent = de ? de.code : '\u00a0';
    const m = mesEscolhido();
    const soDias = $('#so-dias').getAttribute('aria-checked') === 'true';
    const dd = (v) => (v ? `${Number(v.slice(8, 10))}` : '');
    const dias = soDias && ($('#v-de').value || $('#v-ate').value) ? `dias ${[dd($('#v-de').value), dd($('#v-ate').value)].filter(Boolean).join(' a ')} de ` : '';
    if (etapa >= 2) viuQuando = true;
    $('#pv-quando').textContent = viuQuando ? `${dias}${nomeMes(m)}, só ida` : 'Quando?';
    $('#pv-quem').textContent = grupoTexto({ adultos: Number($('#v-adultos').value), criancas: Number($('#v-criancas').value), bebes: Number($('#v-bebes').value) });
  };
  const mostrarEtapa = (n, focar = true) => {
    etapa = n;
    fieldsets.forEach((f) => (f.hidden = Number(f.dataset.etapa) !== n));
    $('#etapa-voltar').hidden = n === 1;
    $('#etapa-avancar').hidden = n === TOTAL;
    $('#salvar-viagem').hidden = n !== TOTAL;
    $('#nota-consulta').hidden = n !== TOTAL;
    $('#etapa-contagem').textContent = `Etapa ${n} de ${TOTAL}: ${fieldsets[n - 1].dataset.nome}`;
    atualizarPrevia();
    if (focar) fieldsets[n - 1].focus();
  };
  const validarEtapa = (n) => {
    main.querySelectorAll('.erro').forEach((e) => (e.textContent = ''));
    main.querySelectorAll('[aria-invalid]').forEach((e) => e.removeAttribute('aria-invalid'));
    const focos = [];
    if (n === 1) {
      const o = $('#v-origem').value;
      const de = $('#v-destino').value;
      if (!o) focos.push(erroCampo('v-origem', 'Escolha de onde você sai na lista de sugestões.', $('#v-origem-busca')));
      if (!de) focos.push(erroCampo('v-destino', 'Escolha para onde você vai na lista de sugestões.', $('#v-destino-busca')));
      if (o && de && o === de) focos.push(erroCampo('v-destino', 'A origem e o destino precisam ser diferentes.', $('#v-destino-busca')));
    }
    if (n === 2 && $('#so-dias').getAttribute('aria-checked') === 'true') {
      const a = $('#v-de').value;
      const b = $('#v-ate').value;
      if (a && b && a > b) focos.push(erroCampo('v-dias', 'A primeira data precisa vir antes da segunda.', $('#v-de')));
      if (!a && !b) focos.push(erroCampo('v-dias', 'Escolha pelo menos uma data, ou desligue "Só alguns dias".', $('#v-de')));
    }
    if (n === 3 && Number($('#v-bebes').value) > Number($('#v-adultos').value)) focos.push(erroCampo('v-pax', 'Cada bebê no colo precisa de um adulto.', $('#v-bebes')));
    if (focos.length) focos[0]?.focus();
    return focos.length === 0;
  };
  $('#etapa-avancar').addEventListener('click', () => { if (validarEtapa(etapa)) mostrarEtapa(Math.min(TOTAL, etapa + 1)); });
  $('#etapa-voltar').addEventListener('click', () => mostrarEtapa(Math.max(1, etapa - 1)));
  $('#f-viagem').addEventListener('change', atualizarPrevia);
  $('#f-viagem').addEventListener('click', () => setTimeout(atualizarPrevia, 0));
  mostrarEtapa(1, false);

  $('#f-viagem').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    // Enter numa etapa intermediária avança em vez de enviar
    if (etapa < TOTAL) {
      if (validarEtapa(etapa)) mostrarEtapa(etapa + 1);
      return;
    }
    main.querySelectorAll('.erro').forEach((e) => (e.textContent = ''));
    main.querySelectorAll('[aria-invalid]').forEach((e) => e.removeAttribute('aria-invalid'));
    const o = $('#v-origem').value;
    const de = $('#v-destino').value;
    const adultos = Number($('#v-adultos').value);
    const bebes = Number($('#v-bebes').value);
    const soDias = $('#so-dias').getAttribute('aria-checked') === 'true';
    const dataDe = soDias ? $('#v-de').value : '';
    const dataAte = soDias ? $('#v-ate').value : '';
    const max = lerMax();
    const focos = [];
    if (!o) focos.push(erroCampo('v-origem', 'Escolha de onde você sai na lista de sugestões.', $('#v-origem-busca')));
    if (!de) focos.push(erroCampo('v-destino', 'Escolha para onde você vai na lista de sugestões.', $('#v-destino-busca')));
    if (o && de && o === de) focos.push(erroCampo('v-destino', 'A origem e o destino precisam ser diferentes.', $('#v-destino-busca')));
    if (soDias && dataDe && dataAte && dataDe > dataAte) focos.push(erroCampo('v-dias', 'A primeira data precisa vir antes da segunda.', $('#v-de')));
    if (soDias && !dataDe && !dataAte) focos.push(erroCampo('v-dias', 'Escolha pelo menos uma data, ou desligue "Só alguns dias".', $('#v-de')));
    if (bebes > adultos) focos.push(erroCampo('v-pax', 'Cada bebê no colo precisa de um adulto.', $('#v-bebes')));
    if (max !== null && (max < 50 || max > 20000)) focos.push(erroCampo('v-max', 'Use um valor entre R$ 50,00 e R$ 20.000,00 por pessoa.', $('#v-max')));
    if (focos.length) {
      const fs = focos[0]?.closest('fieldset.etapa');
      if (fs) mostrarEtapa(Number(fs.dataset.etapa), false);
      $('#erro-viagem').textContent = 'Confira os campos marcados.';
      focos[0]?.focus();
      return;
    }
    const btn = $('#salvar-viagem');
    btn.disabled = true;
    btn.classList.add('varrendo');
    btn.querySelector('.txt').textContent = 'Começando…';
    try {
      const res = await fetch('/api/app/viagens', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-raero': '1' },
        credentials: 'same-origin',
        body: JSON.stringify({
          origin: o,
          destination: de,
          month: mesEscolhido(),
          dayFrom: dataDe ? Number(dataDe.slice(8, 10)) : null,
          dayTo: dataAte ? Number(dataAte.slice(8, 10)) : null,
          adults: adultos,
          children: Number($('#v-criancas').value),
          infants: bebes,
          directOnly: $('#so-direto').getAttribute('aria-checked') === 'true',
          maxPerPax: max,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error((data.detalhes ?? [data.error ?? `Erro ${res.status}`]).join(' '));
      dadosViagens = null;
      avisoTopo = 'Pronto: o Raero começou a acompanhar esta viagem. A primeira consulta acontece em até 1 hora.';
      ir('/conta');
    } catch (e) {
      $('#erro-viagem').textContent = e.message;
      btn.disabled = false;
      btn.classList.remove('varrendo');
      btn.querySelector('.txt').textContent = 'Começar a acompanhar';
    }
  });
}

// ---------- notificações ----------

/** Sistema e navegador, só para escolher o passo a passo certo (nada é enviado ao servidor). */
function ondeEstou() {
  const ua = navigator.userAgent;
  // iPad (iPadOS 13+) se apresenta como Mac: a tela de toque denuncia
  const ipad = /Macintosh/.test(ua) && navigator.maxTouchPoints > 1;
  const so = /iPhone|iPad/.test(ua) || ipad ? 'ios' : /Android/.test(ua) ? 'android' : /Mac OS X|Macintosh/.test(ua) ? 'mac' : /Windows/.test(ua) ? 'windows' : 'outro';
  const nav = /Edg\//.test(ua) ? 'Edge' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'navegador';
  return { so, nav, computador: so === 'mac' || so === 'windows' || so === 'outro' };
}

/** Como desbloquear no navegador (quando a permissão foi negada). */
function passosDesbloquear({ so, nav }) {
  if (nav === 'Safari' && so === 'mac') return ['No menu <strong>Safari</strong>, abra <strong>Ajustes</strong> e depois <strong>Sites</strong> → <strong>Notificações</strong>.', 'Ache <strong>app.raero.com.br</strong> e escolha <strong>Permitir</strong>.', 'Recarregue esta página.'];
  if (nav === 'Firefox') return ['Clique no ícone à esquerda do endereço (o cadeado ou os controles).', 'Em <strong>Permissões</strong>, tire o bloqueio de <strong>Enviar notificações</strong>.', 'Recarregue esta página.'];
  return [`Clique no ícone à esquerda do endereço, no ${nav}.`, 'Em <strong>Notificações</strong>, escolha <strong>Permitir</strong>.', 'Recarregue esta página.'];
}

/** O sistema também precisa deixar o navegador mostrar notificações (o motivo mais comum de "não chegou"). */
function passosSistema({ so, nav }) {
  if (so === 'mac') return `No Mac: <strong>Ajustes do Sistema</strong> → <strong>Notificações</strong> → <strong>${nav}</strong> → ligue <strong>Permitir notificações</strong>. Se o modo <strong>Foco</strong> (lua) estiver ligado, os avisos ficam escondidos.`;
  if (so === 'windows') return `No Windows: <strong>Configurações</strong> → <strong>Sistema</strong> → <strong>Notificações</strong> → ligue para o <strong>${nav}</strong>. Se o <strong>Não incomodar</strong> estiver ligado, os avisos ficam escondidos.`;
  if (so === 'android') return `No Android: <strong>Configurações</strong> → <strong>Apps</strong> → <strong>${nav}</strong> → <strong>Notificações</strong> → ligado.`;
  if (so === 'ios') return 'No iPhone: <strong>Ajustes</strong> → <strong>Notificações</strong> → <strong>Raero</strong> → <strong>Permitir notificações</strong>.';
  return 'Confira nas configurações do sistema se o navegador pode mostrar notificações.';
}

function situacaoPush() {
  const ios = /iPhone|iPad/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  const instalado = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return ios && !instalado ? 'ios-instalar' : 'sem-suporte';
  return Notification.permission === 'denied' ? 'negado' : 'ok';
}

function b64uParaBytes(s) {
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
}

let vigiaPermissao = false;

async function montarNotificacoes() {
  const alvo = $('#notif');
  const st = situacaoPush();
  if (st === 'ios-instalar') {
    alvo.innerHTML = `<p>No iPhone, os avisos só chegam com o Raero instalado na tela de início. Leva 20 segundos:</p>
      <ol class="passos">
        <li>No Safari, toque no botão <strong>Compartilhar</strong> (o quadrado com a seta para cima).</li>
        <li>Toque em <strong>Adicionar à Tela de Início</strong> e depois em <strong>Adicionar</strong>.</li>
        <li>Abra o Raero <strong>pelo ícone</strong> na tela de início e entre com o seu e-mail.</li>
        <li>Volte aqui e toque em <strong>Ativar avisos neste celular</strong>.</li>
      </ol>`;
    return false;
  }
  if (st === 'sem-suporte') {
    alvo.innerHTML = '<p>Este navegador não recebe notificações. No computador, use Chrome, Edge, Firefox ou o Safari do Mac; os avisos continuam aparecendo aqui no app.</p>';
    return false;
  }
  if (st === 'negado') {
    alvo.innerHTML = `<p>As notificações do Raero estão bloqueadas neste navegador. Para liberar:</p><ol class="passos">${passosDesbloquear(ondeEstou()).map((t) => `<li>${t}</li>`).join('')}</ol>`;
    return false;
  }
  const reg = await navigator.serviceWorker.register('/sw.js').then(() => navigator.serviceWorker.ready).catch(() => null);
  const sub = reg ? await reg.pushManager.getSubscription() : null;
  const aqui = ondeEstou();
  const aparelho = aqui.computador ? 'computador' : 'celular';
  alvo.innerHTML = sub
    ? `<p>Este ${aparelho} recebe os avisos das suas viagens${aqui.computador ? `, mesmo com o ${aqui.nav} minimizado (precisa estar aberto)` : ''}.</p><div class="acoes"><button class="btn" id="push-teste">Enviar um teste</button><button class="btn" id="push-desligar">Desligar neste ${aparelho}</button></div><p class="feito" id="ok-push" role="status" hidden></p><p class="erro" id="erro-push" role="alert"></p>`
    : `<p>Receba um aviso neste ${aparelho} quando o preço de uma viagem sua cair.${aqui.computador ? ' Dá para ligar no celular e no computador.' : ''}</p><button class="btn primario" id="push-ligar">Ativar avisos neste ${aparelho}</button><p class="small muted">O ${aqui.nav} vai perguntar se o Raero pode mostrar notificações: escolha <strong>Permitir</strong>.</p><p class="erro" id="erro-push" role="alert"></p>`;
  // o pedido de permissão pode ficar pendente (o Chrome às vezes esconde o balão): nunca prender o botão
  const comPrazo = (p, ms, msg) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(msg)), ms))]);
  if (!vigiaPermissao) {
    vigiaPermissao = true; // um único observador, mesmo com a tela redesenhada várias vezes
    try {
      navigator.permissions?.query({ name: 'notifications' }).then((st) => {
        st.onchange = () => { if ($('#notif')) montarNotificacoes(); };
      }).catch(() => {});
    } catch {
      /* navegador sem permissions API */
    }
  }
  $('#push-ligar')?.addEventListener('click', async (ev) => {
    if (!reg) {
      $('#erro-push').textContent = `Não deu para preparar os avisos neste ${aqui.nav}. Recarregue a página e tente de novo; numa janela anônima, os avisos não funcionam.`;
      return;
    }
    ocupado(ev.target, true, 'Ativando…');
    try {
      const perm = await comPrazo(Notification.requestPermission(), 25_000, `O ${aqui.nav} ainda não respondeu ao pedido de permissão. Procure o aviso perto do endereço (ou o sino na barra), escolha Permitir e toque em "Tentar de novo".`);
      if (perm !== 'granted') throw new Error('Sem permissão para notificar. Libere nas configurações do navegador.');
      const { publicKey } = await api('/api/app/push/chave');
      const s = await comPrazo(reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64uParaBytes(publicKey) }), 20_000, 'O navegador não terminou de ligar os avisos. Toque em "Tentar de novo".');
      await api('/api/app/push/inscrever', { method: 'POST', body: { subscription: s.toJSON() } });
      montarNotificacoes();
    } catch (e) {
      $('#erro-push').textContent = e.message;
      ocupado(ev.target, false, 'Tentar de novo');
    }
  });
  $('#push-teste')?.addEventListener('click', async () => {
    try {
      await api('/api/app/push/teste', { method: 'POST' });
      // se não aparecer, quase sempre é o sistema segurando as notificações do navegador
      const ok = $('#ok-push');
      ok.innerHTML = `Teste enviado. Deve aparecer em alguns segundos. Se não aparecer: ${passosSistema(aqui)}`;
      ok.hidden = false;
    } catch (e) {
      $('#erro-push').textContent = e.message;
    }
  });
  $('#push-desligar')?.addEventListener('click', async () => {
    await api('/api/app/push/remover', { method: 'POST', body: { endpoint: sub.endpoint } }).catch(() => {});
    await sub.unsubscribe().catch(() => {});
    montarNotificacoes();
  });
  return Boolean(sub);
}


// ---------- roteamento ----------

async function render() {
  const path = location.pathname.replace(/\/+$/, '') || '/';
  try {
    if (path === '/convite') return telaConvite(tokenDoEndereco());
    if (path === '/junto') return telaJunto(tokenDoEndereco());
    if (path === '/criar') {
      const token = tokenDoEndereco();
      if (token) return await criarComLink(token);
    }
    if (path === '/entrar') {
      const token = tokenDoEndereco();
      if (token) return await entrarComLink(token);
    }
    const estado = await api('/api/app/estado');
    if (estado.entrou && path !== '/conta' && path !== '/nova-viagem') return ir('/conta', true);
    if (!estado.entrou && path === '/criar') return telaCriar(estado);
    if (!estado.entrou && path !== '/entrar') return ir('/entrar', true);
    if (path === '/nova-viagem') return telaNovaViagem();
    if (path === '/conta') return telaConta();
    return telaEntrar(estado);
  } catch (e) {
    main.innerHTML = `<p class="aviso" role="alert">Não foi possível carregar agora (${esc(e.message)}). Recarregue a página para tentar de novo.</p>`;
  } finally {
    main.focus({ preventScroll: true });
  }
}

render();
