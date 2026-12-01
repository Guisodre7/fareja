# Contexto do Raero — leitura obrigatória de todo agente

Este é o resumo que todo agente lê antes de trabalhar. Se algo aqui contradizer outro arquivo, valem, nesta ordem: `CLAUDE.md` (regras), `DESIGN.md` (marca e voz), `docs/arquitetura/` (decisões técnicas), este arquivo.

Atualizado em 01/12/2026.

## O que é
- **Raero** (raero.com.br): vigia o preço de passagem aérea e avisa no celular quando ele cai. A pessoa compra no site oficial da companhia ou da agência. Grátis.
- **Slogan:** "Preço bom é raro. O Raero fica de olho." Assinatura: "O radar das passagens."
- **Não é:** agência, comparador de "menor preço garantido", cupom, cashback, previsão de preço.
- **Dono:** Guilherme (decide; não é programador). Empresa com CNPJ.

## Público
- **Principal:** famílias de renda média que voam pouco (1 a 2 vezes por ano), quase sempre para visitar parentes; viajam em 3 ou 4; corredor Sudeste/Centro-Oeste ↔ Nordeste. Para elas, R$ 100 a mais por pessoa são R$ 400 na conta.
- **Secundários:** quem organiza viagem de grupo (casamento, formatura, família); quem tem pouco tempo (promessa: tempo, não dinheiro); pequenas empresas.

## Como ganha dinheiro
- **Comissão de afiliado** quando a pessoa compra pelo link do Raero. O preço para ela é o mesmo.
- Programas em 01/12/2026:
  - Travelpayouts: Aviasales ativo (paga uma parte da receita da Aviasales, não um % da passagem), Kiwi.com (3%, cookie 30 dias) ativo; Trip.com (1–5,5%, cookie 7–30 dias) em análise; LATAM não disponível para a conta.
  - Awin: cadastro em análise; GOL, Azul e Decolar a pedir depois da aprovação (exigem CNPJ).
  - AirHelp/Compensair (indenização por voo atrasado/cancelado): inscritos; regras europeias, conferir se servem a voo nacional antes de usar.
- **Produto pago "Missão"** (R$ 19,90 até 2 pessoas, R$ 29,90 para 3+, devolução se a economia não chegar a 3x): **adiado** até o produto estar robusto.
- Meta de negócio do dono: alguns milhares de reais por mês, com custo baixo. Não é startup de escala a qualquer preço.

## Onde estamos
- **Fase 0 (medição):** 24 rotas medidas a cada 6 horas; "taxa de resultado" = em quantas vezes o preço caiu 5% ou 10% depois que alguém começaria a acompanhar. **Portão:** seguir forte se ficar ≥ 15%. Resultado ainda parcial.
- **Fase Alfa (no ar desde 30/11/2026):** contas por convite (link ou código por e-mail), viagens por pessoa (até 3), consultas compartilhadas, aviso por push, admin só de operação, LGPD (exportar e excluir conta). Até 50 pessoas.
- **Ainda não há usuários.** Há a lista de espera em raero.com.br.
- **Endereços:** raero.com.br (site), app.raero.com.br (app do público), admin.raero.com.br (dono, com Cloudflare Access).
- **Infra:** Cloudflare Workers + D1 + Static Assets; publicação automática a cada push na `main` (GitHub Actions); e-mail pela Brevo (contato@ e avisos@).

## Regras que nenhum agente quebra
1. **Nunca inventar** preço, disponibilidade, bagagem, número de mercado, depoimento ou urgência. Número sem fonte não vai para peça nenhuma. Em exemplo, escrever "EXEMPLO".
2. **Nada de** "menor preço", "garantimos economia", "corra", "últimos lugares", contagem regressiva, prever se o preço vai subir ou cair.
3. **Nunca usar** nome, logo ou cor de companhia aérea ou concorrente em anúncio; nunca comprar palavra-chave com nome de companhia ou concorrente.
4. **Transparência:** sempre que falar de dinheiro, dizer que o Raero ganha comissão e o preço é o mesmo.
5. **LGPD:** dado pessoal só com base legal; nada de pixel ou rastreio de terceiros sem consentimento e sem atualizar a política de privacidade.
6. **Gasto de dinheiro** (anúncio, assinatura, ferramenta paga) só com o "sim" do dono, por escrito, com valor e prazo.
7. **Produção:** código só pela `main` com `npm run check` passando; migrations só aditivas.
8. **Voz:** `DESIGN.md` → "Voz". Número primeiro, palavras da família, "você", sem jargão de aviação.

## Onde estão os dados
- **Banco D1 `radar-aereo`** (ler com `npx wrangler d1 execute radar-aereo --remote --command "..."` no ambiente "fareja"): `research_observations` (medição da Fase 0), `offer_clicks` (cliques em ofertas, com SubID), `waitlist` (lista de espera: e-mail, rota pedida), `users`, `invites`, `consents`, `trips` e `trip_alerts` (viagens e avisos por pessoa), `targets` e `target_prices` (consultas compartilhadas), `audit_log`, `source_usage`, `run_log`. Nunca copiar e-mails para fora do banco nem para o chat; usar contagens.
- **Métricas prontas:** admin.raero.com.br (Visão geral, Fase 0, Lista de espera, Cliques, Fontes, Agendador).
- **Painéis dos afiliados** (Travelpayouts, Awin): só o dono acessa; pedir a ele os números ou prints.
