UPDATE dictionary_values AS d
SET color = palette.color, updated_at = now()
FROM (VALUES
  ('PK', '#2563EB'), ('PK2', '#2563EB'), ('PK3', '#2563EB'),
  ('BK', '#7C3AED'), ('BK2', '#7C3AED'), ('BK3', '#7C3AED'),
  ('FK', '#EA580C'), ('Dim', '#16A34A'), ('Fct', '#0891B2'), ('KI', '#DB2777')
) AS palette(code, color)
WHERE d.category = 'column_type' AND d.code = palette.code AND d.color IS NULL;
