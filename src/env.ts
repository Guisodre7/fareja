export interface Env {
  DB: D1Database;
  ASSETS?: Fetcher;
  /** Senha do painel (secret). Sem ela a API fica bloqueada. */
  ADMIN_PASSWORD?: string;
  /** Chave HMAC dos cookies de sessão (secret). Opcional; usa ADMIN_PASSWORD se ausente. */
  SESSION_SECRET?: string;
  /** Token da Data API da Travelpayouts/Aviasales (secret). */
  TRAVELPAYOUTS_TOKEN?: string;
  /** Marker de afiliado Travelpayouts (opcional, não é segredo). */
  TRAVELPAYOUTS_MARKER?: string;
  /** Chave da SerpApi — Google Flights API (secret). */
  SERPAPI_KEY?: string;
  /** Bot do Telegram para alertas externos (secrets, opcionais). */
  TELEGRAM_BOT_TOKEN?: string;
  TELEGRAM_CHAT_ID?: string;
  /** Chave privada VAPID (JWK) para Web Push (secret, opcional — se ausente, é gerada e guardada no D1). */
  VAPID_PRIVATE_JWK?: string;
}
