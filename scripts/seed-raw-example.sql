-- Run on the test database after catalog initialization.
BEGIN;
INSERT INTO dictionary_values (id, category, code, label, email, owner_type)
VALUES ('demo-crm-owner', 'owner', 'demo_crm_owner', 'Владелец CRM', 'crm@example.test', 'system')
ON CONFLICT (category, code) DO NOTHING;
INSERT INTO dictionary_values (id, category, code, label, owner_id)
SELECT 'demo-crm', 'source_system', 'crm', 'CRM', id FROM dictionary_values
WHERE category = 'owner' AND code = 'demo_crm_owner'
ON CONFLICT (category, code) DO NOTHING;
INSERT INTO catalog_objects (id, name, technical_name, layer_id, source_system_id, source_name,
  source_schema, source_object, load_mode, status_id, environment_id)
SELECT 'demo-raw-orders', 'Заказы CRM', 'orders', layer.id, system.id, 'crm',
  'raw_crm', 'public.orders', 'incremental', status.id, environment.id
FROM dictionary_values layer, dictionary_values system, dictionary_values status, dictionary_values environment
WHERE layer.category = 'layer' AND layer.code = 'src' AND layer.registration_form = 'raw'
  AND system.category = 'source_system' AND system.code = 'crm'
  AND status.category = 'raw_status' AND status.code = 'registered'
  AND environment.category = 'environment' AND environment.code = 'test'
ON CONFLICT (id) DO NOTHING;
COMMIT;
