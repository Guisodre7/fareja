/* Raero — página pública: lista de espera e botões de compartilhar. Sem rastreio. */
(() => {
  const $ = (s) => document.querySelector(s);
  const form = $('#form-lista');
  const msg = $('#lista-msg');
  const say = (el, text, isErr) => { el.textContent = text; el.classList.toggle('err', Boolean(isErr)); };

  if (form) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = $('#email').value.trim();
      if (!email || !$('#email').checkValidity()) { say(msg, 'Confira o e-mail: ele parece incompleto.', true); $('#email').focus(); return; }
      if (!$('#consent').checked) { say(msg, 'Marque a caixa de consentimento para entrar na lista.', true); $('#consent').focus(); return; }
      const btn = form.querySelector('button[type=submit]');
      btn.disabled = true;
      say(msg, 'Enviando…');
      try {
        const r = await fetch('/api/lista', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ email, route: $('#route').value.trim(), consent: true, site: $('#site').value }),
        });
        const data = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(data.error || 'Não deu para salvar agora. Tente de novo em alguns minutos.');
        form.classList.add('hidden');
        const ok = $('#lista-ok');
        ok.classList.remove('hidden');
        ok.focus();
      } catch (err) {
        say(msg, err instanceof TypeError ? 'Sem conexão. Confira a internet e tente de novo.' : err.message, true);
        btn.disabled = false;
      }
    });
  }

  const url = 'https://raero.com.br';
  const text = 'Preço bom é raro. O Raero fica de olho: ele vigia o preço da passagem e avisa no celular quando cai. Grátis.';
  const shareMsg = $('#share-msg');
  const native = $('#share-native');
  if (native && navigator.share) {
    native.classList.remove('hidden');
    native.addEventListener('click', () => navigator.share({ title: 'Raero', text, url }).catch(() => {}));
  }
  const copy = $('#share-copy');
  if (copy) {
    copy.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(url); say(shareMsg, 'Link copiado.'); }
      catch { say(shareMsg, 'Não deu para copiar. O link é raero.com.br', true); }
    });
  }
})();
