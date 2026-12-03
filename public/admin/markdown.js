/* Raero — Markdown seguro para os textos dos agentes (boletins, números, atas, mensagens).
   Tudo é escapado ANTES de qualquer formatação: HTML cru vira texto. Links só https:// (ou docs/...),
   abertos em nova aba com rel="noopener noreferrer". Subconjunto: títulos, listas, tabelas, citações,
   linha, negrito, itálico, código. */
(function (root) {
  'use strict';
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

  /** Formatação dentro da linha, sobre texto JÁ escapado. */
  function inline(s) {
    const codes = [];
    s = s.replace(/`([^`]+)`/g, (_, c) => `\u0000${codes.push(c) - 1}\u0000`);
    // [texto](https://...) — o texto e a URL já estão escapados; aceita só https e caminhos docs/
    s = s.replace(/\[([^\]]+)\]\(((?:https:\/\/|docs\/)[^\s)]+)\)/g, (_, t, u) =>
      u.startsWith('https://') ? `<a href="${u}" target="_blank" rel="noopener noreferrer">${t}</a>` : `${t} <span class="md-doc">(${u})</span>`,
    );
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/(^|[\s(])\*([^*\s][^*]*)\*(?=[\s).,;:!?]|$)/g, '$1<em>$2</em>');
    s = s.replace(/(^|[\s(])_([^_\s][^_]*)_(?=[\s).,;:!?]|$)/g, '$1<em>$2</em>');
    return s.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${codes[Number(i)]}</code>`);
  }

  const isTableRow = (l) => /^\s*\|.*\|\s*$/.test(l);
  const isTableSep = (l) => /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/.test(l);
  const cells = (l) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());

  function md(text) {
    const lines = esc(String(text ?? '').replace(/\r\n?/g, '\n')).split('\n');
    const out = [];
    let para = [];
    const flush = () => {
      if (para.length) out.push(`<p>${para.map(inline).join('<br>')}</p>`);
      para = [];
    };
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      if (!l.trim()) { flush(); continue; }
      let m;
      if ((m = /^(#{1,4})\s+(.+)$/.exec(l))) {
        flush();
        // h1/h2 do agente viram títulos menores: a página já tem os seus h1/h2
        const lvl = Math.min(6, m[1].length + 2);
        out.push(`<h${lvl} class="md-titulo">${inline(m[2])}</h${lvl}>`);
        continue;
      }
      if (/^\s*(---|\*\*\*|___)\s*$/.test(l)) { flush(); out.push('<hr>'); continue; }
      if (isTableRow(l) && i + 1 < lines.length && isTableSep(lines[i + 1])) {
        flush();
        const head = cells(l);
        const rows = [];
        i += 2;
        while (i < lines.length && isTableRow(lines[i])) rows.push(cells(lines[i++]));
        i--;
        const num = (c) => /^[-+]?(R\$\s*)?[\d.,%]+\s*%?$/.test(c);
        out.push(
          `<div class="rolagem md-tabela"><table><thead><tr>${head.map((h) => `<th>${inline(h)}</th>`).join('')}</tr></thead><tbody>${rows
            .map((r) => `<tr>${head.map((_, j) => `<td${num(r[j] ?? '') ? ' class="n"' : ''}>${inline(r[j] ?? '')}</td>`).join('')}</tr>`)
            .join('')}</tbody></table></div>`,
        );
        continue;
      }
      if (/^\s*([-*+]|\d+[.)])\s+/.test(l)) {
        flush();
        const ordered = /^\s*\d+[.)]\s+/.test(l);
        const items = [];
        while (i < lines.length && /^\s*([-*+]|\d+[.)])\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*([-*+]|\d+[.)])\s+/, ''));
        i--;
        const tag = ordered ? 'ol' : 'ul';
        out.push(`<${tag}>${items.map((it) => `<li>${inline(it)}</li>`).join('')}</${tag}>`);
        continue;
      }
      if (/^&gt;\s?/.test(l)) {
        flush();
        const q = [];
        while (i < lines.length && /^&gt;\s?/.test(lines[i])) q.push(lines[i++].replace(/^&gt;\s?/, ''));
        i--;
        out.push(`<blockquote>${inline(q.join(' '))}</blockquote>`);
        continue;
      }
      para.push(l.trim());
    }
    flush();
    return `<div class="md">${out.join('')}</div>`;
  }

  root.raeroMd = md;
  if (typeof module !== 'undefined' && module.exports) module.exports = md;
})(typeof globalThis !== 'undefined' ? globalThis : this);
