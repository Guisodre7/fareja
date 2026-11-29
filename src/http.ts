import { SourceError } from './sources/types';

/** fetch com timeout e classificação de erros HTTP. Nunca inclui a URL (que pode ter chave) na mensagem. */
export async function fetchJson(
  doFetch: typeof fetch,
  url: string,
  init: RequestInit & { timeoutMs?: number } = {},
): Promise<any> {
  const { timeoutMs = 20_000, ...rest } = init;
  let res: Response;
  try {
    res = await doFetch(url, { ...rest, signal: AbortSignal.timeout(timeoutMs) });
  } catch (e) {
    const name = (e as Error)?.name;
    throw new SourceError(name === 'TimeoutError' || name === 'AbortError' ? 'tempo esgotado' : 'falha de rede', 'temporary');
  }
  if (res.status === 401 || res.status === 403) throw new SourceError(`acesso negado (HTTP ${res.status}) — verifique a credencial`, 'auth', res.status);
  if (res.status === 429) throw new SourceError('limite de requisições da fonte atingido (HTTP 429)', 'rate_limit', 429);
  if (res.status >= 500) throw new SourceError(`erro no servidor da fonte (HTTP ${res.status})`, 'temporary', res.status);
  if (!res.ok) throw new SourceError(`resposta inesperada (HTTP ${res.status})`, 'bad_response', res.status);
  try {
    return await res.json();
  } catch {
    throw new SourceError('resposta não é JSON válido', 'bad_response', res.status);
  }
}
