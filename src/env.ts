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
  /** Projeto (trs) na Travelpayouts, para a API de links oficiais (não é segredo; ADR 0017). */
  TRAVELPAYOUTS_TRS?: string;
  /** Awin (ADR 0018): nosso ID de afiliado e, por companhia, o ID do anunciante (JSON, ex.: {"G3":"12345"}). Vazio = link direto. */
  AWIN_AFFILIATE_ID?: string;
  AWIN_MIDS?: string;
  /** Companhias cuja busca preenchida já foi conferida num navegador de verdade (ex.: "G3,AD,LA"). ADR 0018. */
  CIAS_VERIFICADAS?: string;
  /** "1" liga o aviso de preço por e-mail (pedido 13). Só depois do sim do CEO à mudança na política de privacidade. */
  AVISO_EMAIL?: string;
  /** "1" liga a coleta paralela por aeroporto nas rotas de cidade (ADR 0020, alavanca B). Não muda o app. */
  MEDICAO_AEROPORTOS?: string;
  /** "1" liga o aviso de promoção fora da janela (ADR 0021). Só depois do "validado" da Receita. */
  PROMO_FORA_JANELA?: string;
  /** Padrão da escolha "promoção fora das minhas datas" (decisão do CEO): "todos" | "janela" | "nenhum". */
  PROMO_PADRAO?: string;
  /** Chave da SerpApi — Google Flights API (secret). */
  SERPAPI_KEY?: string;
  /** Bot do Telegram para alertas externos (secrets, opcionais). */
  TELEGRAM_BOT_TOKEN?: string;
  TELEGRAM_CHAT_ID?: string;
  /** Chave privada VAPID (JWK) para Web Push (secret, opcional — se ausente, é gerada e guardada no D1). */
  VAPID_PRIVATE_JWK?: string;
  /** Cloudflare Access (não são segredos): domínio da equipe, ex. "raero.cloudflareaccess.com". */
  ACCESS_TEAM_DOMAIN?: string;
  /** AUD da aplicação do Access em admin.raero.com.br. Com ele, o Worker exige o token do Access no admin. */
  ACCESS_AUD_ADMIN?: string;
  /** AUD da aplicação do Access em app.raero.com.br. Sem ele, app.raero.com.br fica fechado. */
  ACCESS_AUD_APP?: string;
  /** E-mail do dono (não é segredo). Na primeira entrada pelo Access, vira o papel "dono" em admin_users. */
  ADMIN_OWNER_EMAIL?: string;
  /** Chave da API da Brevo (secret). Sem ela, login por e-mail e convites ficam sem envio. */
  BREVO_API_KEY?: string;
  /** Remetente dos e-mails (não é segredo). Padrão: avisos@raero.com.br (precisa ser remetente verificado na Brevo). */
  EMAIL_FROM?: string;
  /** "1" só no ambiente de staging: o workers.dev serve tudo (admin, app e painel), com dados de teste. */
  STAGING?: string;
  /** Token da API dos agentes (secret, 32+ caracteres). Sem ele, agentes.raero.com.br responde 503. */
  AGENT_API_TOKEN?: string;
  /** "1" abre o cadastro ao público (com confirmação de e-mail). Desligado por padrão: Alfa só por convite. Abrir depende do CEO. */
  CADASTRO_ABERTO?: string;
  /** SÓ nos testes de ponta a ponta (`npm run e2e`, nunca em produção): servidor falso que faz o papel da
   *  Brevo (/brevo) e da Travelpayouts (/tp), para o teste ler o e-mail e controlar o preço. */
  DEV_UPSTREAM_URL?: string;
  /** SÓ no `wrangler dev` dos testes: '1' deixa o cabeçalho x-raero-dev-host escolher o endereço
   *  (app, admin, site), porque o `wrangler dev` reescreve o Host. Ignorado em qualquer endereço real. */
  DEV_HOST_HEADER?: string;
}
