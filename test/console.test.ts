/** Item 7 (console limpo): páginas pedem "no-transform" para a Cloudflare não injetar scripts que a CSP bloqueia. */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { withHeaders } from '../src/router';

describe('console limpo', () => {
  it('HTML ganha no-transform sem perder o cache-control original', () => {
    const r = withHeaders(new Response('<p>x</p>', { headers: { 'content-type': 'text/html', 'cache-control': 'public, max-age=0, must-revalidate' } }));
    expect(r.headers.get('cache-control')).toBe('public, max-age=0, must-revalidate, no-transform');
    expect(r.headers.get('content-security-policy')).toContain("script-src 'self'");
    const sem = withHeaders(new Response('<p>x</p>', { headers: { 'content-type': 'text/html; charset=utf-8' } }));
    expect(sem.headers.get('cache-control')).toBe('no-transform');
  });
  it('JSON e arquivos não mudam', () => {
    const r = withHeaders(new Response('{}', { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } }));
    expect(r.headers.get('cache-control')).toBe('no-store');
  });
  it('app tem a meta atual (não só a da Apple) e redireciona sem empilhar histórico', () => {
    const html = readFileSync('public/app/index.html', 'utf8');
    expect(html).toContain('<meta name="mobile-web-app-capable" content="yes">');
    const js = readFileSync('public/app/conta.js', 'utf8');
    expect(js).toContain("return ir('/entrar', true)");
    expect(js).toContain("return ir('/conta', true)");
  });
});
