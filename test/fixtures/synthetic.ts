/**
 * ⚠️ DADOS SINTÉTICOS — USO EXCLUSIVO EM TESTES AUTOMATIZADOS.
 * Estes preços, voos e horários são INVENTADOS para exercitar o código.
 * Eles nunca são carregados em produção e não representam ofertas reais.
 */
export const SYNTHETIC_MARK = 'SYNTHETIC-TEST-DATA';

export function tpResponse(destination = 'GRU') {
  return {
    success: true,
    currency: 'brl',
    _note: SYNTHETIC_MARK,
    data: [
      { origin: 'SSA', destination: 'SAO', origin_airport: 'SSA', destination_airport: destination, price: 489, airline: 'G3', flight_number: 1601, departure_at: '2026-11-09T06:40:00-03:00', transfers: 0, duration: 140, duration_to: 140, link: '/search/SSA0911GRU1?t=SYN' },
      { origin: 'SSA', destination: 'SAO', origin_airport: 'SSA', destination_airport: destination, price: 560, airline: 'LA', flight_number: 3300, departure_at: '2026-11-10T13:05:00-03:00', transfers: 0, duration: 145, duration_to: 145, link: '/search/SSA1011GRU1?t=SYN' },
      { origin: 'SSA', destination: 'SAO', origin_airport: 'SSA', destination_airport: destination, price: 455, airline: 'AD', flight_number: 4100, departure_at: '2026-11-11T05:10:00-03:00', transfers: 1, duration: 330, duration_to: 330, link: '/search/SSA1111GRU1?t=SYN' },
      { origin: 'SSA', destination: 'SAO', origin_airport: 'SSA', destination_airport: destination, price: 300, airline: 'G3', flight_number: 1999, departure_at: '2026-11-20T10:00:00-03:00', transfers: 0, duration: 140, duration_to: 140, link: '/search/SSA2011GRU1?t=SYN' },
    ],
  };
}

function itin(date: string, fn: string, dep: string, arr: string, dest: string, price: number, airline = 'LATAM') {
  return {
    flights: [
      {
        departure_airport: { name: 'Salvador', id: 'SSA', time: `${date} ${dep}` },
        arrival_airport: { name: 'São Paulo', id: dest, time: `${date} ${arr}` },
        duration: 140,
        airline,
        flight_number: fn,
        travel_class: 'Economy',
        extensions: ['Carry-on bag included', 'Checked bags not included'],
      },
    ],
    layovers: [],
    total_duration: 140,
    price,
    type: 'One way',
  };
}

/** Resposta sintética para 4 adultos. `scale` = 4 simula preço total do grupo; 1 simula preço por pessoa. */
export function serpResponse(date: string, scale: number) {
  return {
    _note: SYNTHETIC_MARK,
    search_metadata: { status: 'Success', google_flights_url: `https://www.google.com/travel/flights?synthetic=${date}` },
    best_flights: [itin(date, 'LA 3300', '13:05', '15:30', 'GRU', 520 * scale), itin(date, 'G3 1601', '06:40', '09:00', 'CGH', 610 * scale, 'GOL')],
    other_flights: [itin(date, 'AD 4100', '22:10', '00:30', 'VCP', 700 * scale, 'Azul')],
  };
}

export function serpSingleAdult(date: string) {
  return serpResponse(date, 1);
}

type Handler = (url: URL, init?: RequestInit) => Response | Promise<Response>;

/** fetch falso que registra chamadas e nunca acessa a rede. */
export function fakeFetch(handler: Handler) {
  const calls: { url: string; headers: Record<string, string> }[] = [];
  const fn = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
    calls.push({ url: url.href, headers: Object.fromEntries(new Headers(init?.headers).entries()) });
    return handler(url, init);
  }) as typeof fetch;
  return { fn, calls };
}

export const jsonRes = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
