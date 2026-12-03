/** Markdown seguro dos textos dos agentes (public/admin/markdown.js). Textos sintéticos. */
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';

const src = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'admin', 'markdown.js'), 'utf8');
const ctx: any = {};
vm.runInNewContext(src, { globalThis: ctx });
const md: (t: string) => string = ctx.raeroMd;

describe('markdown seguro', () => {
  it('títulos, listas e tabela', () => {
    const h = md('# Números do dia\n\n- cadastros: 3\n- cliques: 2\n\n| Área | Número |\n|---|---|\n| Lista | 37 |\n| Cliques | R$ 12,50 |');
    expect(h).toContain('<h3 class="md-titulo">Números do dia</h3>');
    expect(h).toContain('<ul><li>cadastros: 3</li><li>cliques: 2</li></ul>');
    expect(h).toContain('<th>Área</th><th>Número</th>');
    expect(h).toContain('<td>Lista</td><td class="n">37</td>');
    expect(h).toContain('<td class="n">R$ 12,50</td>');
  });

  it('negrito, itálico, código e links só https', () => {
    const h = md('**Prioridade** é _Brevo_ e `npm run check`. Veja [o diário](https://github.com/x) e [isto](javascript:alert(1)) e [doc](docs/arquitetura/diario.md).');
    expect(h).toContain('<strong>Prioridade</strong>');
    expect(h).toContain('<em>Brevo</em>');
    expect(h).toContain('<code>npm run check</code>');
    expect(h).toContain('<a href="https://github.com/x" target="_blank" rel="noopener noreferrer">o diário</a>');
    expect(h).not.toContain('href="javascript');
    expect(h).toContain('doc <span class="md-doc">(docs/arquitetura/diario.md)</span>');
  });

  it('HTML cru vira texto, inclusive dentro de links e tabelas', () => {
    const h = md('<img src=x onerror=alert(1)>\n\n| a | <script>x</script> |\n|---|---|\n| 1 | 2 |\n\n[clique](https://x.com/"onmouseover="alert(1))');
    expect(h).not.toMatch(/<img|<script/);
    // aspas da URL ficam escapadas: não há como sair do atributo href
    expect(h).toContain('href="https://x.com/&quot;onmouseover=&quot;alert(1"');
    expect(h).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(h).toContain('&lt;script&gt;');
  });
});

describe('quebras de linha', () => {
  it('cada linha do agente continua numa linha', () => {
    expect(md('O que mudou: X.\nO que travou: Y.')).toBe('<div class="md"><p>O que mudou: X.<br>O que travou: Y.</p></div>');
  });
});
