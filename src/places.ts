/**
 * Cidades que o app oferece (códigos IATA de cidade ou aeroporto aceitos pela Data API da Travelpayouts).
 * A voz do Raero pede "cidade, não código": a interface mostra o nome; o código fica por baixo.
 */
export const CITIES: Record<string, string> = {
  SAO: 'São Paulo (todos os aeroportos)',
  GRU: 'São Paulo (Guarulhos)',
  CGH: 'São Paulo (Congonhas)',
  VCP: 'Campinas (Viracopos)',
  RIO: 'Rio de Janeiro (todos os aeroportos)',
  BHZ: 'Belo Horizonte (todos os aeroportos)',
  BSB: 'Brasília',
  GYN: 'Goiânia',
  VIX: 'Vitória',
  CWB: 'Curitiba',
  FLN: 'Florianópolis',
  POA: 'Porto Alegre',
  CGB: 'Cuiabá',
  CGR: 'Campo Grande',
  SSA: 'Salvador',
  REC: 'Recife',
  FOR: 'Fortaleza',
  NAT: 'Natal',
  MCZ: 'Maceió',
  JPA: 'João Pessoa',
  AJU: 'Aracaju',
  SLZ: 'São Luís',
  THE: 'Teresina',
  IOS: 'Ilhéus',
  BPS: 'Porto Seguro',
  BEL: 'Belém',
  MAO: 'Manaus',
  PMW: 'Palmas',
};

export const cityName = (code: string) => CITIES[code] ?? code;

/** Nome curto para notificação: "São Paulo (Guarulhos)" vira "São Paulo". */
export const shortCity = (code: string) => cityName(code).replace(/\s*\(.*\)$/, '');
