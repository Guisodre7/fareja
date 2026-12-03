// Servidor FALSO para os testes de ponta a ponta (dados SINTÉTICOS): faz o papel da Brevo e da Travelpayouts.
import http from 'node:http';

export function startMock(port) {
  const emails = [];
  let preco = 1234; // preço sintético por pessoa, em reais
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, `http://127.0.0.1:${port}`);
    let body = '';
    for await (const c of req) body += c;
    const json = (d, s = 200) => (res.writeHead(s, { 'content-type': 'application/json' }), res.end(JSON.stringify(d)));
    if (url.pathname === '/brevo' && req.method === 'POST') {
      const m = JSON.parse(body);
      emails.push({ to: m.to?.[0]?.email, subject: m.subject, text: m.textContent });
      return json({ messageId: `sintetico-${emails.length}` }, 201);
    }
    if (url.pathname === '/tp') {
      const mes = url.searchParams.get('departure_at'); // AAAA-MM
      const o = url.searchParams.get('origin');
      const d = url.searchParams.get('destination');
      return json({
        success: true,
        currency: 'brl',
        data: [{ departure_at: `${mes}-15T08:40:00-03:00`, price: preco, airline: 'TP', transfers: 1, duration_to: 600, link: `/search/${o}15${mes.slice(5, 7)}${d}1?t=SINTETICO_E2E` }],
      });
    }
    res.writeHead(404).end();
  });
  return new Promise((ok) =>
    server.listen(port, '127.0.0.1', () =>
      ok({ emails, setPreco: (p) => (preco = p), close: () => new Promise((r) => server.close(r)) }),
    ),
  );
}
