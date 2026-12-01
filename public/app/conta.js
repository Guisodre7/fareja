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

function ir(path) {
  history.pushState(null, '', path);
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
      <p class="small muted">O Raero está em teste, só para quem recebeu convite da lista de espera. Não usamos senha: você recebe um link e um código de 6 dígitos no e-mail.</p>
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
      $('#erro-junto').textContent = 'Para aceitar, marque a primeira caixa.';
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
      $('#erro-convite').textContent = 'Para criar a conta, marque a primeira caixa.';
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

// ---------- conta ----------

async function telaConta() {
  document.title = 'Raero — minha conta';
  let eu;
  try {
    eu = await api('/api/app/eu');
  } catch (e) {
    if (e.status === 401) return ir('/entrar');
    throw e;
  }
  const aparelhos = eu.aparelhos
    .map((a) => `<li><span>${esc(a.aparelho)}${a.este ? '<span class="selo">este aparelho</span>' : ''}</span><span class="small muted">usado em ${fmtDataHora(a.vistoEm)}</span></li>`)
    .join('');
  main.innerHTML = `
    <h1>Minha conta</h1>
    <p class="muted">${esc(eu.email)}, no Raero desde ${fmtData(eu.desde)}.</p>
    <section aria-labelledby="t-viagens" class="secao-viagens">
      <h2 id="t-viagens">Suas viagens</h2>
      <div id="viagens"><p class="muted">Carregando as viagens…</p></div>
    </section>
    <section class="bloco" aria-labelledby="t-avisos" id="avisos-bloco" hidden>
      <h2 id="t-avisos">Avisos recentes</h2>
      <ul class="lista-avisos" id="avisos"></ul>
    </section>
    <section class="bloco" aria-labelledby="t-notif">
      <h2 id="t-notif">Avisos no celular</h2>
      <div id="notif"></div>
    </section>
    <section class="bloco" aria-labelledby="t-email">
      <h2 id="t-email">E-mails</h2>
      <label class="check"><input type="checkbox" id="novidades" ${eu.novidades ? 'checked' : ''}><span>Receber e-mails com novidades do Raero</span></label>
      <p class="small muted">E-mails de entrada e de convite sempre chegam, porque fazem parte da conta.</p>
      <p class="feito" id="ok-novidades" role="status" hidden>Preferência salva.</p>
    </section>
    <section class="bloco" aria-labelledby="t-aparelhos">
      <h2 id="t-aparelhos">Aparelhos conectados</h2>
      <ul class="lista-aparelhos">${aparelhos}</ul>
      <div class="acoes"><button class="btn" id="sair">Sair deste aparelho</button><button class="btn" id="sair-todos">Sair de todos</button></div>
    </section>
    <section class="bloco" aria-labelledby="t-dados">
      <h2 id="t-dados">Seus dados</h2>
      <p class="small muted">Pela LGPD, você pode baixar tudo o que o Raero guarda sobre você, e pode excluir a conta quando quiser.</p>
      <div class="acoes"><a class="btn" href="/api/app/meus-dados" download>Baixar meus dados</a><button class="btn perigo" id="excluir">Excluir minha conta</button></div>
      <form id="f-excluir" class="bloco" hidden novalidate>
        <p><strong>Isto apaga a sua conta para sempre</strong>, com os aparelhos conectados, os consentimentos, o convite e a sua inscrição na lista de espera. Não dá para desfazer.</p>
        <label class="campo">Para confirmar, digite o seu e-mail
          <input type="email" id="confirma-email" autocomplete="off" spellcheck="false" required>
        </label>
        <p class="erro" id="erro-excluir" role="alert"></p>
        <div class="acoes"><button class="btn perigo" type="submit">Excluir para sempre</button><button class="btn" type="button" id="cancelar-excluir">Cancelar</button></div>
      </form>
    </section>`;
  carregarViagens();
  montarNotificacoes();
  $('#novidades').addEventListener('change', async (ev) => {
    $('#ok-novidades').hidden = true;
    try {
      await api('/api/app/novidades', { method: 'POST', body: { ativo: ev.target.checked } });
      $('#ok-novidades').hidden = false;
    } catch (e) {
      ev.target.checked = !ev.target.checked;
      alert(e.message);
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
}

// ---------- viagens ----------

const brl = (v) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }).format(v);
const nomeMes = (m) => new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', month: 'long', year: 'numeric' }).format(new Date(`${m}-15T12:00:00Z`));
const diaMes = (d) => new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', day: '2-digit', month: 'short' }).format(new Date(`${d}T12:00:00Z`)).replace('.', '').replace(' de ', '/');
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

function resumoViagem(v) {
  const partes = [nomeMes(v.mes)];
  if (v.diaDe || v.diaAte) partes.push(v.diaDe && v.diaAte ? `dias ${v.diaDe} a ${v.diaAte}` : v.diaDe ? `a partir do dia ${v.diaDe}` : `até o dia ${v.diaAte}`);
  const pax = [plural(v.adultos, 'adulto', 'adultos')];
  if (v.criancas) pax.push(plural(v.criancas, 'criança', 'crianças'));
  if (v.bebes) pax.push(plural(v.bebes, 'bebê no colo', 'bebês no colo'));
  partes.push(pax.join(', '));
  partes.push(v.soDireto ? 'só voo direto' : 'com ou sem parada');
  if (v.maxPorPessoa) partes.push(`avisar abaixo de ${brl(v.maxPorPessoa)} por pessoa`);
  return partes.join('; ');
}

function cartaoViagem(v) {
  let preco;
  if (!v.melhor) {
    preco = `<p class="muted">${v.situacao === 'ativa' ? 'Ainda sem preço: a primeira consulta acontece em até 1 hora. Se a fonte não tiver dado para essa rota e mês, nada aparece aqui.' : 'Viagem pausada.'}</p>`;
  } else {
    const b = v.melhor;
    const voo = [b.companhia, b.horario ? `saída ${b.horario}` : null, b.paradas === 0 ? 'direto' : b.paradas ? plural(b.paradas, 'parada', 'paradas') : null].filter(Boolean).join(', ');
    const queda = v.inicioPorPessoa && b.porPessoa < v.inicioPorPessoa ? Math.round((1 - b.porPessoa / v.inicioPorPessoa) * 100) : 0;
    preco = `
      <p class="preco"><strong>${brl(b.porPessoa)}</strong> por pessoa em ${diaMes(b.data)}</p>
      ${v.pessoasPagantes > 1 ? `<p>${brl(b.totalEstimado)} para ${v.pessoasPagantes} pessoas (estimativa)</p>` : ''}
      ${queda >= 1 ? `<p class="caiu">↓ Caiu ${queda}% desde que você começou a acompanhar</p>` : ''}
      ${voo ? `<p class="small muted">${esc(voo)}</p>` : ''}
      <p class="small muted">Preço indicativo, visto em ${fmtDataHora(b.vistoEm)}. Pode mudar: confira no site antes de pagar.</p>
      <p><a class="btn primario" href="/api/app/ir/${v.id}?d=${b.data}" target="_blank" rel="noopener">Ver no site de compra</a></p>`;
  }
  return `
    <article class="bloco viagem" id="viagem-${v.id}">
      <h3>${esc(v.origem.nome)} → ${esc(v.destino.nome)}${v.situacao === 'pausada' ? ' <span class="selo pausada">pausada</span>' : ''}</h3>
      <p class="small muted">${esc(resumoViagem(v))}</p>
      ${preco}
      <div class="acoes">
        <button class="btn" data-acao="${v.situacao === 'ativa' ? 'pausar' : 'retomar'}" data-id="${v.id}">${v.situacao === 'ativa' ? 'Pausar' : 'Retomar'}</button>
        <button class="btn" data-acao="apagar" data-id="${v.id}">Apagar</button>
      </div>
      ${v.situacao === 'ativa' && v.convites.enviados < v.convites.limite ? `
      <form class="convidar" data-convidar="${v.id}" novalidate>
        <label class="campo">Quem mais vai nessa viagem? Convide para acompanhar o preço junto
          <input type="email" name="email" autocomplete="off" inputmode="email" spellcheck="false" placeholder="E-mail da pessoa">
        </label>
        <button class="btn" type="submit">Convidar</button>
        <p class="small muted">A pessoa recebe um e-mail com o seu endereço e um link para acompanhar esta viagem.${v.convites.enviados ? ` Você já convidou ${plural(v.convites.enviados, 'pessoa', 'pessoas')}; ${plural(v.convites.aceitos, 'aceitou', 'aceitaram')}.` : ''}</p>
        <p class="erro" role="alert"></p>
      </form>` : ''}
    </article>`;
}

function formViagem(d) {
  const opcoes = (sel) => d.cidades.map((c) => `<option value="${esc(c.code)}"${c.code === sel ? ' selected' : ''}>${esc(c.name)}</option>`).join('');
  const meses = d.meses.map((m) => `<option value="${m}">${esc(nomeMes(m))}</option>`).join('');
  const num = (id, label, min, max, val) => `<label class="campo">${label}<select id="${id}">${Array.from({ length: max - min + 1 }, (_, i) => `<option${i + min === val ? ' selected' : ''}>${i + min}</option>`).join('')}</select></label>`;
  return `
    <form class="bloco" id="f-viagem" novalidate>
      <h3>Acompanhar uma viagem</h3>
      <div class="grade2">
        <label class="campo">De onde você sai<select id="v-origem"><option value="">Escolha…</option>${opcoes('')}</select></label>
        <label class="campo">Para onde vai<select id="v-destino"><option value="">Escolha…</option>${opcoes('')}</select></label>
      </div>
      <label class="campo">Mês da ida<select id="v-mes">${meses}</select></label>
      <fieldset class="grade2"><legend>Só alguns dias do mês? (opcional)</legend>
        <label class="campo">A partir do dia<input type="text" id="v-de" inputmode="numeric" maxlength="2" autocomplete="off"></label>
        <label class="campo">Até o dia<input type="text" id="v-ate" inputmode="numeric" maxlength="2" autocomplete="off"></label>
      </fieldset>
      <div class="grade3">
        ${num('v-adultos', 'Adultos', 1, 9, 1)}
        ${num('v-criancas', 'Crianças', 0, 8, 0)}
        ${num('v-bebes', 'Bebês no colo', 0, 4, 0)}
      </div>
      <label class="check"><input type="checkbox" id="v-direto"><span>Só voo direto</span></label>
      <label class="campo">Avisar só abaixo de quanto por pessoa? (opcional, em reais)<input type="text" id="v-max" inputmode="numeric" autocomplete="off" placeholder="Ex.: 600"></label>
      <div class="erro" id="erro-viagem" role="alert"></div>
      <button class="btn primario largo" type="submit">Começar a acompanhar</button>
      <p class="small muted">O Raero consulta o preço de 1 adulto, só ida, em cache da Aviasales, mais ou menos de hora em hora. O total do grupo é uma estimativa. Bebês no colo não entram no total.</p>
    </form>`;
}

async function carregarViagens() {
  const alvo = $('#viagens');
  let d;
  try {
    d = await api('/api/app/viagens');
  } catch (e) {
    alvo.innerHTML = `<p class="aviso" role="alert">Não foi possível carregar as viagens agora (${esc(e.message)}).</p>`;
    return;
  }
  const ativas = d.viagens.filter((v) => v.situacao === 'ativa').length;
  alvo.innerHTML = `
    ${d.viagens.length ? d.viagens.map(cartaoViagem).join('') : '<p class="muted">Você ainda não acompanha nenhuma viagem.</p>'}
    ${ativas < d.limite ? formViagem(d) : `<p class="small muted">No teste, cada pessoa acompanha até ${d.limite} viagens ao mesmo tempo. Pause ou apague uma para incluir outra.</p>`}`;
  const avisos = d.avisos ?? [];
  $('#avisos-bloco').hidden = avisos.length === 0;
  $('#avisos').innerHTML = avisos.map((a) => `<li><strong>${esc(a.title)}</strong><span>${esc(a.body)}</span><span class="small muted">${fmtDataHora(a.created_at)}</span></li>`).join('');
  if (avisos.some((a) => !a.read_at)) api('/api/app/avisos/lidos', { method: 'POST' }).catch(() => {});
  alvo.querySelectorAll('[data-acao]').forEach((b) =>
    b.addEventListener('click', async () => {
      if (b.dataset.acao === 'apagar' && b.dataset.confirmar !== '1') {
        b.dataset.confirmar = '1';
        b.textContent = 'Confirmar: apagar';
        b.classList.add('perigo');
        return;
      }
      b.disabled = true;
      try {
        await api(`/api/app/viagens/${b.dataset.id}/${b.dataset.acao}`, { method: 'POST' });
        carregarViagens();
      } catch (e) {
        b.disabled = false;
        b.insertAdjacentHTML('afterend', `<span class="erro" role="alert">${esc(e.message)}</span>`);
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
  const f = $('#f-viagem');
  if (!f) return;
  f.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const btn = ev.submitter ?? f.querySelector('button[type=submit]');
    $('#erro-viagem').innerHTML = '';
    const nOuNulo = (id) => ($(id).value.trim() === '' ? null : Number($(id).value.trim().replace(/\D/g, '')));
    const corpo = {
      origin: $('#v-origem').value,
      destination: $('#v-destino').value,
      month: $('#v-mes').value,
      dayFrom: nOuNulo('#v-de'),
      dayTo: nOuNulo('#v-ate'),
      adults: Number($('#v-adultos').value),
      children: Number($('#v-criancas').value),
      infants: Number($('#v-bebes').value),
      directOnly: $('#v-direto').checked,
      maxPerPax: nOuNulo('#v-max'),
    };
    ocupado(btn, true, 'Salvando…');
    try {
      const res = await fetch('/api/app/viagens', { method: 'POST', headers: { 'content-type': 'application/json', 'x-raero': '1' }, body: JSON.stringify(corpo), credentials: 'same-origin' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const lista = (data.detalhes ?? [data.error ?? `Erro ${res.status}`]).map((x) => `<li>${esc(x)}</li>`).join('');
        $('#erro-viagem').innerHTML = `<ul>${lista}</ul>`;
        ocupado(btn, false, 'Começar a acompanhar');
        return;
      }
      carregarViagens();
    } catch (e) {
      $('#erro-viagem').textContent = e.message;
      ocupado(btn, false, 'Começar a acompanhar');
    }
  });
}

// ---------- notificações ----------

function situacaoPush() {
  const ios = /iPhone|iPad/.test(navigator.userAgent);
  const instalado = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return ios && !instalado ? 'ios-instalar' : 'sem-suporte';
  return Notification.permission === 'denied' ? 'negado' : 'ok';
}

function b64uParaBytes(s) {
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
}

async function montarNotificacoes() {
  const alvo = $('#notif');
  const st = situacaoPush();
  if (st === 'ios-instalar') {
    alvo.innerHTML = '<p>No iPhone, os avisos só chegam com o Raero na tela de início: no Safari, toque em Compartilhar e depois em "Adicionar à Tela de Início". Abra o Raero pelo ícone e volte aqui.</p>';
    return;
  }
  if (st === 'sem-suporte') {
    alvo.innerHTML = '<p>Este navegador não recebe notificações. Os avisos continuam aparecendo aqui no app.</p>';
    return;
  }
  if (st === 'negado') {
    alvo.innerHTML = '<p>As notificações do Raero estão bloqueadas neste aparelho. Libere nas configurações do navegador e volte aqui.</p>';
    return;
  }
  const reg = await navigator.serviceWorker.register('/sw.js').then(() => navigator.serviceWorker.ready).catch(() => null);
  const sub = reg ? await reg.pushManager.getSubscription() : null;
  alvo.innerHTML = sub
    ? '<p>Este aparelho recebe os avisos das suas viagens.</p><div class="acoes"><button class="btn" id="push-teste">Enviar um teste</button><button class="btn" id="push-desligar">Desligar neste aparelho</button></div><p class="erro" id="erro-push" role="alert"></p>'
    : '<p>Receba um aviso no celular quando o preço de uma viagem sua cair.</p><button class="btn primario" id="push-ligar">Ativar avisos neste aparelho</button><p class="erro" id="erro-push" role="alert"></p>';
  $('#push-ligar')?.addEventListener('click', async (ev) => {
    ocupado(ev.target, true, 'Ativando…');
    try {
      if ((await Notification.requestPermission()) !== 'granted') throw new Error('Sem permissão para notificar. Libere nas configurações do navegador.');
      const { publicKey } = await api('/api/app/push/chave');
      const s = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64uParaBytes(publicKey) });
      await api('/api/app/push/inscrever', { method: 'POST', body: { subscription: s.toJSON() } });
      montarNotificacoes();
    } catch (e) {
      $('#erro-push').textContent = e.message;
      ocupado(ev.target, false, 'Ativar avisos neste aparelho');
    }
  });
  $('#push-teste')?.addEventListener('click', async () => {
    try {
      await api('/api/app/push/teste', { method: 'POST' });
    } catch (e) {
      $('#erro-push').textContent = e.message;
    }
  });
  $('#push-desligar')?.addEventListener('click', async () => {
    await api('/api/app/push/remover', { method: 'POST', body: { endpoint: sub.endpoint } }).catch(() => {});
    await sub.unsubscribe().catch(() => {});
    montarNotificacoes();
  });
}

// ---------- roteamento ----------

async function render() {
  const path = location.pathname.replace(/\/+$/, '') || '/';
  try {
    if (path === '/convite') return telaConvite(tokenDoEndereco());
    if (path === '/junto') return telaJunto(tokenDoEndereco());
    if (path === '/entrar') {
      const token = tokenDoEndereco();
      if (token) return entrarComLink(token);
    }
    const estado = await api('/api/app/estado');
    if (estado.entrou && path !== '/conta') return ir('/conta');
    if (!estado.entrou && path !== '/entrar') return ir('/entrar');
    if (path === '/conta') return telaConta();
    return telaEntrar(estado);
  } catch (e) {
    main.innerHTML = `<p class="aviso" role="alert">Não foi possível carregar agora (${esc(e.message)}). Recarregue a página para tentar de novo.</p>`;
  } finally {
    main.focus({ preventScroll: true });
  }
}

render();
