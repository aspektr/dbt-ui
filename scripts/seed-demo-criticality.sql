INSERT INTO dictionary_values (id, category, code, label, sort_order)
VALUES
  ('criticality-critical', 'criticality', 'critical', 'Критический', 10),
  ('criticality-high', 'criticality', 'high', 'Высокий', 20),
  ('criticality-medium', 'criticality', 'medium', 'Средний', 30),
  ('criticality-low', 'criticality', 'low', 'Низкий', 40)
ON CONFLICT DO NOTHING;
