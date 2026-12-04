-- Pedido do CEO (03/12/2026): Head de Marketing e Head de Operações passam a atuar.
-- Registrado na auditoria, como as outras mudanças da Sala de Gestão.
UPDATE org_roles SET ativo = 1 WHERE id IN ('head-marketing', 'head-operacoes');
INSERT INTO audit_log (at, actor, action, target, detail)
VALUES
  (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), 'sistema', 'mesa.cargo_ativado', 'cargo:head-marketing', 'pedido do CEO em 03/12/2026 (migration 0016)'),
  (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), 'sistema', 'mesa.cargo_ativado', 'cargo:head-operacoes', 'pedido do CEO em 03/12/2026 (migration 0016)');
