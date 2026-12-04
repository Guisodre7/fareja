-- ADR 0016, passo 2 — aprovado pelo CEO pelo botão da Sala de Gestão (pedido #9, 04/12/2026 12h18 UTC).
-- Datas próximas de hora em hora (fonte "pesquisa-perto", no código) precisam de mais consultas por rodada:
-- "Consultas por execução" de 3 para 6 na configuração ativa (o máximo que a validação aceita).
UPDATE configs SET data = json_set(data, '$.monitoring.maxTasksPerRun', 6), updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE is_active = 1;
INSERT INTO audit_log (at, actor, action, target, detail)
VALUES (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), 'sistema', 'config.consultas_por_execucao', 'config:ativa', '3 -> 6 (pedido #9 aprovado pelo CEO, migration 0019)');
