-- Correção urgente (03/12/2026): o clique de compra precisa abrir o bilhete daquele preço, não a página inicial.
-- Guarda, por data de cada consulta compartilhada, o link do bilhete que a Data API da Travelpayouts devolve
-- (ex.: /search/SSA0912SAO1?t=...). Só acrescenta.
ALTER TABLE target_prices ADD COLUMN link TEXT;
