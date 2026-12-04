-- Sala de Gestão: o cargo que pediu pode retirar o próprio pedido enquanto estiver pendente (sugestão do Chefe de Gabinete, 04/12/2026).
-- Colunas novas em vez de um status novo: o CHECK de status não muda sem recriar a tabela (migrations só aditivas).
ALTER TABLE approvals ADD COLUMN retirado_em TEXT;
ALTER TABLE approvals ADD COLUMN retirado_motivo TEXT;
