-- Por qual caminho o clique saiu: 'oficial' (rastreador tp.media da Travelpayouts, com sub_id),
-- 'direto' (reserva: link com marker), 'awin' ou 'cia' (site da companhia). Para conferir a atribuição de afiliado.
ALTER TABLE offer_clicks ADD COLUMN via TEXT;
