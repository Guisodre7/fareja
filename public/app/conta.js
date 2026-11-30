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
    <section class="bloco" aria-labelledby="t-viagens">
      <h2 id="t-viagens">Suas viagens</h2>
      <p>Em breve você vai cadastrar aqui as viagens que quer acompanhar: de onde, para onde, quando e para quantas pessoas. O Raero avisa no celular quando o preço cair.</p>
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

// ---------- roteamento ----------

async function render() {
  const path = location.pathname.replace(/\/+$/, '') || '/';
  try {
    if (path === '/convite') return telaConvite(tokenDoEndereco());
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
