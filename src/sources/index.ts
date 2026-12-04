import { research, researchNear } from './research';
import { serpapi } from './serpapi';
import { travelpayouts } from './travelpayouts';
import type { SourceAdapter } from './types';

/**
 * Fontes automatizadas. Cada adaptador é independente: a falha de um não afeta os outros.
 * Fontes NÃO automatizadas (GOL, LATAM, Azul, Skyscanner, Kayak, Decolar, Google Flights direto)
 * aparecem apenas como links de pesquisa manual — ver src/links.ts e o README.
 */
export const ADAPTERS: SourceAdapter[] = [travelpayouts, serpapi, research, researchNear];

export function getAdapter(id: string): SourceAdapter | undefined {
  return ADAPTERS.find((a) => a.id === id);
}
