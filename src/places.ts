/**
 * Cidades e aeroportos que o app oferece (códigos IATA aceitos pela Data API da Travelpayouts).
 * A voz do Raero pede "cidade, não código": a interface mostra cidade e aeroporto; o código fica por baixo.
 */
export interface Place {
  code: string;
  cidade: string;
  /** Aeroporto (ou "todos os aeroportos" para códigos de cidade). */
  aeroporto: string;
  uf: string;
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
];

const BY_CODE = new Map(PLACES.map((p) => [p.code, p]));

/** Compatível com o que já existia: código → rótulo legível. */
export const CITIES: Record<string, string> = Object.fromEntries(PLACES.map((p) => [p.code, placeLabel(p)]));

export function placeLabel(p: Place): string {
  return p.aeroporto === 'todos os aeroportos' ? `${p.cidade} (todos os aeroportos)` : p.cidade === p.aeroporto ? p.cidade : `${p.cidade} (${p.aeroporto})`;
}

export const cityName = (code: string) => (BY_CODE.get(code) ? placeLabel(BY_CODE.get(code)!) : code);

/** Nome curto para notificação: "São Paulo (Guarulhos)" vira "São Paulo". */
export const shortCity = (code: string) => BY_CODE.get(code)?.cidade ?? code;
