/**
 * Cidades e aeroportos que o app oferece (códigos IATA aceitos pela Data API da Travelpayouts).
 * A voz do Raero pede "cidade, não código": a interface mostra cidade e aeroporto; o código fica por baixo.
 */
export interface Place {
  code: string;
  cidade: string;
  /** Aeroporto (ou "todos os aeroportos" para códigos de cidade). */
  aeroporto: string;
  /** Estado (no Brasil) ou país (fora). */
  uf: string;
  /** Fora do Brasil (ADR 0015): a viagem precisa ter o outro lado no Brasil. */
  internacional?: boolean;
  /** Outros nomes que a pessoa pode digitar na busca. */
  apelidos?: string;
}

export const PLACES: Place[] = [
  { code: 'SAO', cidade: 'São Paulo', aeroporto: 'todos os aeroportos', uf: 'SP', apelidos: 'sampa guarulhos congonhas viracopos' },
  { code: 'GRU', cidade: 'São Paulo', aeroporto: 'Guarulhos', uf: 'SP', apelidos: 'cumbica' },
  { code: 'CGH', cidade: 'São Paulo', aeroporto: 'Congonhas', uf: 'SP' },
  { code: 'VCP', cidade: 'Campinas', aeroporto: 'Viracopos', uf: 'SP' },
  { code: 'RIO', cidade: 'Rio de Janeiro', aeroporto: 'todos os aeroportos', uf: 'RJ', apelidos: 'galeão santos dumont' },
  { code: 'GIG', cidade: 'Rio de Janeiro', aeroporto: 'Galeão', uf: 'RJ', apelidos: 'tom jobim' },
  { code: 'SDU', cidade: 'Rio de Janeiro', aeroporto: 'Santos Dumont', uf: 'RJ' },
  { code: 'BHZ', cidade: 'Belo Horizonte', aeroporto: 'todos os aeroportos', uf: 'MG', apelidos: 'bh confins pampulha' },
  { code: 'CNF', cidade: 'Belo Horizonte', aeroporto: 'Confins', uf: 'MG' },
  { code: 'BSB', cidade: 'Brasília', aeroporto: 'Juscelino Kubitschek', uf: 'DF' },
  { code: 'GYN', cidade: 'Goiânia', aeroporto: 'Santa Genoveva', uf: 'GO' },
  { code: 'VIX', cidade: 'Vitória', aeroporto: 'Eurico de Aguiar Salles', uf: 'ES' },
  { code: 'CWB', cidade: 'Curitiba', aeroporto: 'Afonso Pena', uf: 'PR' },
  { code: 'FLN', cidade: 'Florianópolis', aeroporto: 'Hercílio Luz', uf: 'SC', apelidos: 'floripa' },
  { code: 'POA', cidade: 'Porto Alegre', aeroporto: 'Salgado Filho', uf: 'RS' },
  { code: 'CGB', cidade: 'Cuiabá', aeroporto: 'Marechal Rondon', uf: 'MT' },
  { code: 'CGR', cidade: 'Campo Grande', aeroporto: 'Campo Grande', uf: 'MS' },
  { code: 'SSA', cidade: 'Salvador', aeroporto: 'Luís Eduardo Magalhães', uf: 'BA' },
  { code: 'REC', cidade: 'Recife', aeroporto: 'Guararapes', uf: 'PE' },
  { code: 'FOR', cidade: 'Fortaleza', aeroporto: 'Pinto Martins', uf: 'CE' },
  { code: 'NAT', cidade: 'Natal', aeroporto: 'São Gonçalo do Amarante', uf: 'RN' },
  { code: 'MCZ', cidade: 'Maceió', aeroporto: 'Zumbi dos Palmares', uf: 'AL' },
  { code: 'JPA', cidade: 'João Pessoa', aeroporto: 'Castro Pinto', uf: 'PB' },
  { code: 'AJU', cidade: 'Aracaju', aeroporto: 'Santa Maria', uf: 'SE' },
  { code: 'SLZ', cidade: 'São Luís', aeroporto: 'Marechal Cunha Machado', uf: 'MA' },
  { code: 'THE', cidade: 'Teresina', aeroporto: 'Senador Petrônio Portella', uf: 'PI' },
  { code: 'IOS', cidade: 'Ilhéus', aeroporto: 'Jorge Amado', uf: 'BA' },
  { code: 'BPS', cidade: 'Porto Seguro', aeroporto: 'Porto Seguro', uf: 'BA' },
  { code: 'JDO', cidade: 'Juazeiro do Norte', aeroporto: 'Orlando Bezerra', uf: 'CE' },
  { code: 'PNZ', cidade: 'Petrolina', aeroporto: 'Senador Nilo Coelho', uf: 'PE' },
  { code: 'BEL', cidade: 'Belém', aeroporto: 'Val-de-Cans', uf: 'PA' },
  { code: 'MAO', cidade: 'Manaus', aeroporto: 'Eduardo Gomes', uf: 'AM' },
  { code: 'PMW', cidade: 'Palmas', aeroporto: 'Palmas', uf: 'TO' },
  { code: 'UDI', cidade: 'Uberlândia', aeroporto: 'Uberlândia', uf: 'MG' },
  { code: 'LDB', cidade: 'Londrina', aeroporto: 'Londrina', uf: 'PR' },
  { code: 'IGU', cidade: 'Foz do Iguaçu', aeroporto: 'Cataratas', uf: 'PR' },
  { code: 'NVT', cidade: 'Navegantes', aeroporto: 'Navegantes', uf: 'SC', apelidos: 'balneário camboriú itajaí' },
  // ---- fora do Brasil (ADR 0015): destinos procurados por famílias saindo do Brasil; preço em reais, mesmo cache da Aviasales ----
  { code: 'BUE', cidade: 'Buenos Aires', aeroporto: 'todos os aeroportos', uf: 'Argentina', internacional: true, apelidos: 'ezeiza aeroparque' },
  { code: 'BRC', cidade: 'Bariloche', aeroporto: 'Bariloche', uf: 'Argentina', internacional: true },
  { code: 'SCL', cidade: 'Santiago', aeroporto: 'Arturo Merino Benítez', uf: 'Chile', internacional: true },
  { code: 'MVD', cidade: 'Montevidéu', aeroporto: 'Carrasco', uf: 'Uruguai', internacional: true },
  { code: 'LIM', cidade: 'Lima', aeroporto: 'Jorge Chávez', uf: 'Peru', internacional: true },
  { code: 'BOG', cidade: 'Bogotá', aeroporto: 'El Dorado', uf: 'Colômbia', internacional: true },
  { code: 'PTY', cidade: 'Cidade do Panamá', aeroporto: 'Tocumen', uf: 'Panamá', internacional: true },
  { code: 'CUN', cidade: 'Cancún', aeroporto: 'Cancún', uf: 'México', internacional: true },
  { code: 'PUJ', cidade: 'Punta Cana', aeroporto: 'Punta Cana', uf: 'República Dominicana', internacional: true },
  { code: 'MIA', cidade: 'Miami', aeroporto: 'Miami', uf: 'Estados Unidos', internacional: true },
  { code: 'ORL', cidade: 'Orlando', aeroporto: 'todos os aeroportos', uf: 'Estados Unidos', internacional: true, apelidos: 'disney mco' },
  { code: 'NYC', cidade: 'Nova York', aeroporto: 'todos os aeroportos', uf: 'Estados Unidos', internacional: true, apelidos: 'new york jfk newark' },
  { code: 'LIS', cidade: 'Lisboa', aeroporto: 'Humberto Delgado', uf: 'Portugal', internacional: true },
  { code: 'OPO', cidade: 'Porto', aeroporto: 'Francisco Sá Carneiro', uf: 'Portugal', internacional: true },
  { code: 'MAD', cidade: 'Madri', aeroporto: 'Barajas', uf: 'Espanha', internacional: true, apelidos: 'madrid' },
  { code: 'BCN', cidade: 'Barcelona', aeroporto: 'El Prat', uf: 'Espanha', internacional: true },
  { code: 'PAR', cidade: 'Paris', aeroporto: 'todos os aeroportos', uf: 'França', internacional: true, apelidos: 'charles de gaulle orly' },
  { code: 'ROM', cidade: 'Roma', aeroporto: 'todos os aeroportos', uf: 'Itália', internacional: true, apelidos: 'fiumicino' },
  { code: 'LON', cidade: 'Londres', aeroporto: 'todos os aeroportos', uf: 'Reino Unido', internacional: true, apelidos: 'london heathrow gatwick' },
];

const BY_CODE = new Map(PLACES.map((p) => [p.code, p]));

/** Compatível com o que já existia: código → rótulo legível. */
export const CITIES: Record<string, string> = Object.fromEntries(PLACES.map((p) => [p.code, placeLabel(p)]));

export function placeLabel(p: Place): string {
  return p.aeroporto === 'todos os aeroportos' ? `${p.cidade} (todos os aeroportos)` : p.cidade === p.aeroporto ? p.cidade : `${p.cidade} (${p.aeroporto})`;
}

export const cityName = (code: string) => (BY_CODE.get(code) ? placeLabel(BY_CODE.get(code)!) : code);

/** Código de cidade ("todos os aeroportos"), não de um aeroporto. */
export const isCityCode = (code: string) => BY_CODE.get(code)?.aeroporto === 'todos os aeroportos';

export const isInternational = (code: string) => Boolean(BY_CODE.get(code)?.internacional);

/** Nome curto para notificação: "São Paulo (Guarulhos)" vira "São Paulo". */
export const shortCity = (code: string) => BY_CODE.get(code)?.cidade ?? code;

/** Aeroportos de cada código de cidade (a Travelpayouts e a medição usam o código da cidade; o Google Flights, não). */
export const AEROPORTOS_DA_CIDADE: Record<string, string[]> = {
  SAO: ['GRU', 'CGH', 'VCP'],
  RIO: ['GIG', 'SDU'],
  BHZ: ['CNF', 'PLU'],
  BUE: ['EZE', 'AEP'],
  ORL: ['MCO'],
  NYC: ['JFK', 'EWR', 'LGA'],
  PAR: ['CDG', 'ORY'],
  ROM: ['FCO', 'CIA'],
  LON: ['LHR', 'LGW', 'STN', 'LCY'],
};
