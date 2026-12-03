# 0015 — Viagens internacionais

**Situação:** aceita (backlog do CEO, item 6, 03/12/2026).

**Contexto.** Famílias também acompanham Buenos Aires, Orlando, Lisboa. A fonte que o app usa (Data API da Travelpayouts, `prices_for_dates`) aceita qualquer par de códigos IATA, e a Aviasales vende voos internacionais; o link de compra já usa o formato `/search/ORIGDDMMDEST<pax>`, que não depende de país.

**Decisão.**
- **19 destinos fora do Brasil** em `src/places.ts` (marcados `internacional: true`, com o país por extenso): América do Sul (Buenos Aires, Bariloche, Santiago, Montevidéu, Lima, Bogotá), Caribe e Américas (Cidade do Panamá, Cancún, Punta Cana, Miami, Orlando, Nova York) e Europa (Lisboa, Porto, Madri, Barcelona, Paris, Roma, Londres). Onde há vários aeroportos, o código da cidade (BUE, ORL, NYC, PAR, ROM, LON).
- **Um lado sempre no Brasil.** O produto é para famílias saindo do Brasil (ou voltando), e a consulta usa `market=br`; exterior ↔ exterior é recusado com mensagem clara.
- **Preço em reais**, como no doméstico (`currency=brl`): nenhuma conversão feita por nós.
- **Cobertura dita com honestidade na tela:** ao escolher um destino de fora, aparece "o preço também vem das buscas recentes na Aviasales, em reais. Em rotas menos procuradas o primeiro preço pode demorar, e taxas, bagagem e documentos se confirmam no site de compra." Não afirmamos cobertura por rota: a Data API devolve preços de buscas recentes guardadas em cache (documentação da Travelpayouts, "Aviasales Data API"), então rota pouco buscada pode ficar sem preço — o cartão já diz "ainda sem preço" nesse caso.
- **Nada muda no custo:** mesma consulta compartilhada por rota e mês, mesmos limites do agendador (ADR 0012).

**Não feito (de propósito).** Ida e volta, bagagem e escolha de classe continuam fora da Alfa. SerpApi (Google Flights) não é usado pelas viagens do app; só pela pesquisa da Fase 0.

**Como conferir em produção.** Criar uma viagem São Paulo → Lisboa; em até ~1 hora o cartão mostra o menor preço por pessoa ou "ainda sem preço". Se rotas internacionais ficarem sistematicamente sem preço, reavaliar a lista.
