import postgres from "postgres";

const connectionString = process.env.DATABASE_URL;

const poolOptions = { max: 10, idle_timeout: 20 };
export const sql = connectionString
  ? postgres(connectionString, poolOptions)
  : postgres(poolOptions);

let schemaPromise: Promise<void> | null = null;

const schemaSql = `
CREATE TABLE IF NOT EXISTS auth_sessions (
  token_hash text PRIMARY KEY,
  issuer text NOT NULL,
  subject text NOT NULL,
  name text NOT NULL,
  editor boolean NOT NULL,
  expires_at timestamptz NOT NULL
);
ALTER TABLE auth_sessions ADD COLUMN IF NOT EXISTS verified_email text;
CREATE TABLE IF NOT EXISTS oidc_logins (
  token_hash text PRIMARY KEY,
  verifier text NOT NULL,
  nonce text NOT NULL,
  state text NOT NULL,
  return_to text NOT NULL,
  expires_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS admin_login_limits (
  id integer PRIMARY KEY,
  attempts integer NOT NULL,
  resets_at timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS system_links (
  code text PRIMARY KEY CHECK (code IN ('dashboard', 'repo', 'dbt', 'omd')),
  url text,
  updated_at timestamptz NOT NULL DEFAULT now()
);


CREATE TABLE IF NOT EXISTS dictionary_values (
  id text PRIMARY KEY,
  category text NOT NULL,
  code text NOT NULL,
  label text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  is_system boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(category, code)
);

ALTER TABLE dictionary_values ADD COLUMN IF NOT EXISTS email text;

ALTER TABLE dictionary_values ADD COLUMN IF NOT EXISTS registration_form text
  CHECK (category = 'layer' AND registration_form IN ('raw', 'datamart') OR registration_form IS NULL);
ALTER TABLE dictionary_values ADD COLUMN IF NOT EXISTS owner_id text REFERENCES dictionary_values(id);

UPDATE dictionary_values
SET code = lower(code), updated_at = now()
WHERE category = 'layer' AND code <> lower(code);

UPDATE dictionary_values
SET code = 'dm', updated_at = now()
WHERE id = 'layer-datamarts' AND category = 'layer' AND code <> 'dm';

CREATE TABLE IF NOT EXISTS catalog_objects (
  id text PRIMARY KEY,
  name text NOT NULL,
  technical_name text,
  description text NOT NULL DEFAULT '',
  row_count_bucket_id text REFERENCES dictionary_values(id),
  steward_id text REFERENCES dictionary_values(id),
  owner_id text REFERENCES dictionary_values(id),
  layer_id text REFERENCES dictionary_values(id),
  environment_id text REFERENCES dictionary_values(id),
  department_id text REFERENCES dictionary_values(id),
  domain_id text REFERENCES dictionary_values(id),
  status_id text REFERENCES dictionary_values(id),
  contains_pii boolean NOT NULL DEFAULT false,
  contains_confidential_data boolean NOT NULL DEFAULT false,
  version integer NOT NULL DEFAULT 1,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE catalog_objects ADD COLUMN IF NOT EXISTS contains_confidential_data boolean NOT NULL DEFAULT false;
ALTER TABLE catalog_objects ADD COLUMN IF NOT EXISTS row_count_period_id text REFERENCES dictionary_values(id);
ALTER TABLE catalog_objects ADD COLUMN IF NOT EXISTS source_system_id text REFERENCES dictionary_values(id);
ALTER TABLE catalog_objects ADD COLUMN IF NOT EXISTS source_object text;
ALTER TABLE catalog_objects ADD COLUMN IF NOT EXISTS source_name text;
ALTER TABLE catalog_objects ADD COLUMN IF NOT EXISTS source_schema text;
ALTER TABLE catalog_objects ADD COLUMN IF NOT EXISTS load_mode text;
ALTER TABLE catalog_objects ADD COLUMN IF NOT EXISTS created_by jsonb,
  ADD COLUMN IF NOT EXISTS updated_by jsonb;
ALTER TABLE catalog_objects ADD COLUMN IF NOT EXISTS tech_user_id text REFERENCES dictionary_values(id);

ALTER TABLE catalog_objects
  DROP CONSTRAINT IF EXISTS catalog_objects_database_name_schema_name_name_key;
ALTER TABLE catalog_objects DROP COLUMN IF EXISTS database_name;
ALTER TABLE catalog_objects DROP COLUMN IF EXISTS schema_name;
ALTER TABLE catalog_objects ADD COLUMN IF NOT EXISTS technical_name text;
UPDATE catalog_objects
SET technical_name = 'model_' || left(replace(id, '-', ''), 8)
WHERE technical_name IS NULL OR btrim(technical_name) = '';
ALTER TABLE catalog_objects ALTER COLUMN technical_name SET NOT NULL;
ALTER TABLE catalog_objects DROP CONSTRAINT IF EXISTS catalog_objects_technical_name_format;
ALTER TABLE catalog_objects ADD CONSTRAINT catalog_objects_technical_name_format
  CHECK (technical_name ~ '^[a-z][a-z0-9_]*$');
DROP INDEX IF EXISTS catalog_objects_active_name_idx;
CREATE UNIQUE INDEX IF NOT EXISTS catalog_objects_active_technical_name_idx
  ON catalog_objects (technical_name) WHERE deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS faq_threads (
  id uuid PRIMARY KEY,
  object_id text NOT NULL REFERENCES catalog_objects(id) ON DELETE CASCADE,
  title text NOT NULL,
  question text NOT NULL,
  author_issuer text NOT NULL,
  author_subject text NOT NULL,
  author_name text NOT NULL,
  answered boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS faq_object_idx ON faq_threads (object_id);
CREATE INDEX IF NOT EXISTS faq_author_idx ON faq_threads (author_issuer, author_subject);
CREATE TABLE IF NOT EXISTS faq_messages (
  id bigserial PRIMARY KEY,
  thread_id uuid NOT NULL REFERENCES faq_threads(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('answer', 'clarification')),
  author_name text NOT NULL,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS faq_messages_thread_idx ON faq_messages (thread_id, id);

CREATE TABLE IF NOT EXISTS catalog_columns (
  id text PRIMARY KEY,
  object_id text NOT NULL REFERENCES catalog_objects(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  data_type_id text REFERENCES dictionary_values(id),
  nullable boolean NOT NULL DEFAULT true,
  contains_pii boolean NOT NULL DEFAULT false,
  ordinal_position integer NOT NULL,
  UNIQUE(object_id, name)
);

ALTER TABLE catalog_columns ADD COLUMN IF NOT EXISTS key_indicator_name text;
ALTER TABLE catalog_columns ADD COLUMN IF NOT EXISTS column_type_id text REFERENCES dictionary_values(id);

CREATE TABLE IF NOT EXISTS object_dictionary_links (
  object_id text NOT NULL REFERENCES catalog_objects(id) ON DELETE CASCADE,
  dictionary_value_id text NOT NULL REFERENCES dictionary_values(id),
  kind text NOT NULL CHECK (kind IN ('entity', 'process')),
  PRIMARY KEY(object_id, dictionary_value_id, kind)
);

CREATE TABLE IF NOT EXISTS consumers (
  id text PRIMARY KEY,
  name text NOT NULL,
  type_id text NOT NULL REFERENCES dictionary_values(id),
  is_active boolean NOT NULL DEFAULT true,
  UNIQUE(name, type_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS consumers_type_lower_name_idx
  ON consumers (type_id, lower(name));

CREATE TABLE IF NOT EXISTS object_consumers (
  object_id text NOT NULL REFERENCES catalog_objects(id) ON DELETE CASCADE,
  consumer_id text NOT NULL REFERENCES consumers(id),
  PRIMARY KEY(object_id, consumer_id)
);

CREATE TABLE IF NOT EXISTS column_tests (
  id text PRIMARY KEY,
  column_id text NOT NULL REFERENCES catalog_columns(id) ON DELETE CASCADE,
  test_code text NOT NULL,
  arguments jsonb NOT NULL DEFAULT '{}'::jsonb
);

CREATE TABLE IF NOT EXISTS model_tests (
  id text PRIMARY KEY,
  object_id text NOT NULL REFERENCES catalog_objects(id) ON DELETE CASCADE,
  test_code text NOT NULL,
  arguments jsonb NOT NULL DEFAULT '{}'::jsonb
);

CREATE TABLE IF NOT EXISTS audit_log (
  id bigserial PRIMARY KEY,
  entity_type text NOT NULL,
  entity_id text NOT NULL,
  action text NOT NULL,
  payload jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
`;

const seeds: Array<[string, string, string, string, number, boolean]> = [
  ["row-lt-10k", "row_count_bucket", "lt_10k", "до 10 тыс.", 10, true],
  ["load-mode-snapshot", "load_mode", "snapshot", "Полный снимок", 10, true],
  ["load-mode-incremental", "load_mode", "incremental", "Инкрементальная выборка", 20, true],
  ["load-mode-cdc", "load_mode", "cdc", "Поток изменений (CDC)", 30, true],
  ["row-period-day", "row_count_period", "day", "Сутки", 10, true],
  ["row-period-week", "row_count_period", "week", "Неделя", 20, true],
  ["row-period-month", "row_count_period", "month", "Месяц", 30, true],
  ["row-period-quarter", "row_count_period", "quarter", "Квартал", 40, true],
  ["row-period-year", "row_count_period", "year", "Год", 50, true],
  ["row-10k-100k", "row_count_bucket", "10k_100k", "10–100 тыс.", 20, true],
  ["row-100k-1m", "row_count_bucket", "100k_1m", "100 тыс.–1 млн", 30, true],
  ["row-1m-10m", "row_count_bucket", "1m_10m", "1–10 млн", 40, true],
  ["row-10m-50m", "row_count_bucket", "10m_50m", "10–50 млн", 50, true],
  ["row-50m-100m", "row_count_bucket", "50m_100m", "50–100 млн", 60, true],
  ["row-gt-100m", "row_count_bucket", "gt_100m", "более 100 млн", 70, true],
  ["layer-ods", "layer", "ods", "ODS", 10, true],
  ["layer-dds", "layer", "dds", "DDS", 20, true],
  ["layer-core", "layer", "core", "CORE", 30, true],
  ["layer-src", "layer", "src", "SRC", 50, true],
  ["raw-status-registered", "raw_status", "registered", "Зарегистрирован", 10, true],
  ["layer-datamarts", "layer", "dm", "DATAMARTS", 40, true],
  ["env-prod", "environment", "prod", "prod", 10, true],
  ["env-test", "environment", "test", "test", 20, true],
  ["env-uat", "environment", "uat", "uat", 30, true],
  ["dept-bigdata-cvm", "department", "bigdata-cvm", "bigdata-cvm", 10, true],
  ["dept-bigdata-internal", "department", "bigdata-internal", "bigdata-internal", 20, true],
  ["dept-bigdata-external", "department", "bigdata-external", "bigdata-external", 30, true],
  ["dept-bigdata-core", "department", "bigdata-core", "bigdata-core", 40, true],
  ["dept-bigdata-ods", "department", "bigdata-ods", "bigdata-ods", 50, true],
  ["dept-biis", "department", "biis", "biis", 60, true],
  ["dept-bi", "department", "bi", "bi", 70, true],
  ["dept-operational-reporting", "department", "operational_reporting", "operational reporting", 80, true],
  ["status-planned", "status", "planned", "запланировано", 10, true],
  ["status-reviewed", "status", "reviewed", "проверено", 20, true],
  ["status-used", "status", "used", "используется", 30, true],
  ["status-retired", "status", "retired", "выведено из эксплуатации", 40, true],
  ["consumer-user", "consumer_type", "user", "пользователь", 10, true],
  ["consumer-group", "consumer_type", "user_group", "группа пользователей", 20, true],
  ["consumer-bi", "consumer_type", "bi_tool", "BI-инструмент", 30, true],
  ["consumer-system", "consumer_type", "it_system", "IT-система", 40, true],
  ["column-type-pk", "column_type", "PK", "Primary Key", 10, true],
  ["column-type-pk2", "column_type", "PK2", "Primary Key Part 2", 20, true],
  ["column-type-pk3", "column_type", "PK3", "Primary Key Part 3", 30, true],
  ["column-type-bk", "column_type", "BK", "Business Key", 40, true],
  ["column-type-bk2", "column_type", "BK2", "Business Key Part 2", 50, true],
  ["column-type-bk3", "column_type", "BK3", "Business Key Part 3", 60, true],
  ["column-type-fk", "column_type", "FK", "Foreign Key", 70, true],
  ["column-type-dim", "column_type", "Dim", "Dimension", 80, true],
  ["column-type-fct", "column_type", "Fct", "Fact", 90, true],
  ["column-type-ki", "column_type", "KI", "Key Indicator", 100, true],
  ["type-varchar", "data_type", "varchar", "varchar", 10, true],
  ["type-text", "data_type", "text", "text", 20, true],
  ["type-int", "data_type", "integer", "integer", 30, true],
  ["type-bigint", "data_type", "bigint", "bigint", 40, true],
  ["type-decimal", "data_type", "decimal", "decimal", 50, true],
  ["type-boolean", "data_type", "boolean", "boolean", 60, true],
  ["type-date", "data_type", "date", "date", 70, true],
  ["type-timestamp", "data_type", "timestamp", "timestamp", 80, true],
  ["type-json", "data_type", "json", "json", 90, true]
];

async function initializeLegacySchema(tx: postgres.TransactionSql) {
  await tx.unsafe(schemaSql);
  await tx`
    INSERT INTO system_links (code, url) VALUES
      ('dashboard', ${process.env.DASHBOARD_URL?.trim() || null}),
      ('repo', NULL), ('dbt', NULL), ('omd', NULL)
    ON CONFLICT (code) DO NOTHING
  `;
  for (const [id, category, code, label, sortOrder, system] of seeds) {
    await tx`
      INSERT INTO dictionary_values
        (id, category, code, label, sort_order, is_system)
      VALUES
        (${id}, ${category}, ${code}, ${label}, ${sortOrder}, ${system})
      ON CONFLICT (category, code) DO NOTHING
    `;
  }
  await tx.savepoint(async tx => {
    const applied = await tx`INSERT INTO catalog_migrations VALUES ('raw_registration_v1')
      ON CONFLICT DO NOTHING RETURNING name`;
    if (!applied.length) return;
    await tx`UPDATE dictionary_values SET registration_form = CASE code WHEN 'src' THEN 'raw' ELSE 'datamart' END
      WHERE category = 'layer' AND code IN ('src', 'dm')`;
  });
  await tx.savepoint(async tx => {
    const applied = await tx`INSERT INTO catalog_migrations VALUES ('ai_platform_link_v1')
      ON CONFLICT DO NOTHING RETURNING name`;
    if (!applied.length) return;
    await tx`ALTER TABLE system_links
      DROP CONSTRAINT system_links_code_check,
      ADD CONSTRAINT system_links_code_check CHECK (code IN ('dashboard', 'repo', 'dbt', 'omd', 'ai_platform'))`;
    await tx`INSERT INTO system_links (code) VALUES ('ai_platform') ON CONFLICT DO NOTHING`;
  });
  await tx.savepoint(async tx => {
    const applied = await tx`INSERT INTO catalog_migrations VALUES ('owner_types_v1')
      ON CONFLICT DO NOTHING RETURNING name`;
    if (!applied.length) return;
    await tx`ALTER TABLE dictionary_values ADD COLUMN owner_type text`;
    const [shared] = await tx`SELECT s.owner_id FROM dictionary_values s
      JOIN catalog_objects o ON o.owner_id = s.owner_id
      WHERE s.category = 'source_system' AND o.deleted_at IS NULL LIMIT 1`;
    if (shared) throw new Error(`Разделите назначения владельца ${shared.owner_id} для системы и объекта перед миграцией`);
    await tx`UPDATE dictionary_values o SET owner_type = CASE WHEN EXISTS (
      SELECT FROM dictionary_values s WHERE s.category = 'source_system' AND s.owner_id = o.id
    ) THEN 'system' ELSE 'object' END WHERE o.category = 'owner'`;
    await tx`ALTER TABLE dictionary_values ADD CONSTRAINT dictionary_owner_type CHECK (
      CASE WHEN category = 'owner' THEN owner_type IS NOT NULL AND owner_type IN ('object','system')
      ELSE owner_type IS NULL END)`;
  });
  await tx.savepoint(async tx => {
    const applied = await tx`INSERT INTO catalog_migrations VALUES ('required_source_owner_v1')
      ON CONFLICT DO NOTHING RETURNING name`;
    if (!applied.length) return;
    // Existing unassigned systems remain readable until an editor chooses their owner.
    await tx`ALTER TABLE dictionary_values ADD CONSTRAINT source_system_requires_owner
      CHECK (category <> 'source_system' OR owner_id IS NOT NULL) NOT VALID`;
  });
}

async function migrateDatabase() {
  await sql.begin(async tx => {
    await tx`SET LOCAL lock_timeout = '2s'`;
    await tx`SELECT pg_advisory_xact_lock(132984, 1)`;
    const [schema] = await tx`SELECT to_regclass('catalog_migrations') AS journal,
      to_regclass('faq_messages') AS faq`;
    if (!schema.journal) {
      await tx`CREATE TABLE catalog_migrations (name text PRIMARY KEY)`;
    }
    const rows = await tx`SELECT name FROM catalog_migrations`;
    const applied = new Set(rows.map(row => row.name));
    if (!applied.has("baseline_rc2")) {
      // rc.2 created FAQ tables after the last journaled legacy migration.
      const initialized = schema.faq && ["raw_registration_v1", "ai_platform_link_v1",
        "owner_types_v1", "required_source_owner_v1"].every(name => applied.has(name));
      if (!initialized) await initializeLegacySchema(tx);
      await tx`INSERT INTO catalog_migrations (name) VALUES ('baseline_rc2')`;
    }
    if (!applied.has("object_criticality_v1")) {
      await tx`ALTER TABLE catalog_objects ADD COLUMN criticality_id text REFERENCES dictionary_values(id)`;
      await tx`INSERT INTO catalog_migrations (name) VALUES ('object_criticality_v1')`;
    }
    if (!applied.has("status_review_roles_v1")) {
      await tx`ALTER TABLE dictionary_values ADD COLUMN review_roles text[] NOT NULL DEFAULT '{}'
        CHECK (review_roles <@ ARRAY['owner','steward'] AND
          (category IN ('status','raw_status') OR cardinality(review_roles) = 0))`;
      await tx`INSERT INTO catalog_migrations (name) VALUES ('status_review_roles_v1')`;
    }
    if (!applied.has("final_status_v1")) {
      await tx`ALTER TABLE dictionary_values ADD COLUMN is_final boolean NOT NULL DEFAULT false
        CHECK (NOT is_final OR category IN ('status', 'raw_status'))`;
      await tx`INSERT INTO catalog_migrations (name) VALUES ('final_status_v1')`;
    }
    if (!applied.has("status_entered_at_v1")) {
      await tx`ALTER TABLE catalog_objects ADD COLUMN status_entered_at timestamptz`;
      await tx`UPDATE catalog_objects SET status_entered_at = created_at WHERE version = 1`;
      // Previous full-form edits did not record status. Only the latest audited
      // object update can prove when the object entered its current status.
      await tx`WITH latest AS (
        SELECT DISTINCT ON (entity_id) entity_id, payload, created_at
        FROM audit_log WHERE entity_type = 'catalog_object' AND action = 'update'
        ORDER BY entity_id, created_at DESC, id DESC
      ) UPDATE catalog_objects o SET status_entered_at = latest.created_at
        FROM latest WHERE o.id = latest.entity_id AND latest.payload ? 'previous_status_id'
          AND latest.payload->>'status_id' = o.status_id`;
      await tx`CREATE FUNCTION track_object_status_entry() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
          IF TG_OP = 'INSERT' THEN
            NEW.status_entered_at := NEW.created_at;
          ELSIF NEW.status_id IS DISTINCT FROM OLD.status_id THEN
            NEW.status_entered_at := clock_timestamp();
          END IF;
          RETURN NEW;
        END $$`;
      await tx`CREATE TRIGGER catalog_object_status_entry BEFORE INSERT OR UPDATE OF status_id
        ON catalog_objects FOR EACH ROW EXECUTE FUNCTION track_object_status_entry()`;
      await tx`INSERT INTO catalog_migrations (name) VALUES ('status_entered_at_v1')`;
    }
    if (!applied.has("object_additional_markdown_v1")) {
      await tx`ALTER TABLE catalog_objects ADD COLUMN additional_markdown text NOT NULL DEFAULT ''`;
      await tx`INSERT INTO catalog_migrations (name) VALUES ('object_additional_markdown_v1')`;
    }
    if (!applied.has("object_sql_v1")) {
      await tx`CREATE TABLE sql_connectors (
        id uuid PRIMARY KEY, issuer text NOT NULL, subject text NOT NULL,
        name text NOT NULL, kind text NOT NULL, endpoint text NOT NULL,
        username text NOT NULL, secret text NOT NULL
      )`;
      await tx`CREATE INDEX ON sql_connectors (issuer, subject)`;
      await tx`CREATE TABLE object_queries (
        id uuid PRIMARY KEY, object_id text NOT NULL REFERENCES catalog_objects(id) ON DELETE CASCADE,
        connector uuid NOT NULL REFERENCES sql_connectors(id), name text NOT NULL,
        statement text NOT NULL, comment text NOT NULL, result jsonb, updated_at timestamptz NOT NULL DEFAULT now()
      )`;
      await tx`CREATE INDEX ON object_queries (object_id, updated_at DESC)`;
      await tx`INSERT INTO catalog_migrations (name) VALUES ('object_sql_v1')`;
    }
    if (!applied.has("object_query_owners_v1")) {
      await tx`ALTER TABLE object_queries ADD COLUMN issuer text, ADD COLUMN subject text`;
      await tx`UPDATE object_queries q SET issuer=c.issuer, subject=c.subject
        FROM sql_connectors c WHERE c.id=q.connector`;
      await tx`ALTER TABLE object_queries ALTER COLUMN issuer SET NOT NULL, ALTER COLUMN subject SET NOT NULL,
        ALTER COLUMN connector DROP NOT NULL, DROP CONSTRAINT object_queries_connector_fkey,
        ADD FOREIGN KEY (connector) REFERENCES sql_connectors(id) ON DELETE SET NULL`;
      await tx`INSERT INTO catalog_migrations (name) VALUES ('object_query_owners_v1')`;
    }
    if (!applied.has("sql_row_limit_v1")) {
      await tx`CREATE TABLE sql_settings (
        singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
        row_limit integer NOT NULL DEFAULT 100 CHECK (row_limit > 0)
      )`;
      await tx`INSERT INTO sql_settings DEFAULT VALUES`;
      await tx`INSERT INTO catalog_migrations (name) VALUES ('sql_row_limit_v1')`;
    }
    if (!applied.has("keycloak_user_logins_v1")) {
      await tx`CREATE TABLE keycloak_user_logins (
        issuer text NOT NULL, subject text NOT NULL, last_login timestamptz NOT NULL, PRIMARY KEY (issuer, subject)
      )`;
      await tx`INSERT INTO catalog_migrations (name) VALUES ('keycloak_user_logins_v1')`;
    }
    if (!applied.has("dictionary_modes_v1")) {
      await tx`CREATE TABLE dictionary_modes (
        directory text PRIMARY KEY, frozen boolean NOT NULL DEFAULT false
      )`;
      await tx`INSERT INTO catalog_migrations (name) VALUES ('dictionary_modes_v1')`;
    }
    if (!applied.has("object_reference_v1")) {
      await tx`ALTER TABLE dictionary_values ADD COLUMN database_name text
        CHECK (database_name IS NULL OR category = 'department')`;
      await tx`ALTER TABLE catalog_objects ADD COLUMN reference jsonb`;
      await tx`INSERT INTO catalog_migrations (name) VALUES ('object_reference_v1')`;
    }
    if (!applied.has("reference_timezones_v1")) {
      const upgradingReferences = applied.has("object_reference_v1");
      await tx`CREATE TABLE reference_timezone_settings (
        singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
        schedule_timezone text NOT NULL, ready_timezone text NOT NULL
      )`;
      await tx`INSERT INTO reference_timezone_settings (schedule_timezone, ready_timezone)
        VALUES (${upgradingReferences ? "Europe/Moscow" : "UTC"}, ${upgradingReferences ? "Asia/Almaty" : "UTC"})`;
      await tx`UPDATE catalog_objects SET reference = reference
        || CASE WHEN reference ? 'schedule' THEN '{"schedule_timezone":"Europe/Moscow"}'::jsonb ELSE '{}'::jsonb END
        || CASE WHEN reference ? 'ready_time' THEN '{"ready_timezone":"Asia/Almaty"}'::jsonb ELSE '{}'::jsonb END
        WHERE reference ? 'schedule' OR reference ? 'ready_time'`;
      await tx`INSERT INTO catalog_migrations (name) VALUES ('reference_timezones_v1')`;
    }
    if (!applied.has("column_type_color_v1")) {
      await tx`ALTER TABLE dictionary_values ADD COLUMN color text
        CHECK (color IS NULL OR (category = 'column_type' AND color ~ '^#[0-9A-F]{6}$'))`;
      await tx`INSERT INTO catalog_migrations (name) VALUES ('column_type_color_v1')`;
    }
    if (!applied.has("object_field_mapping_v1")) {
      await tx`CREATE TABLE object_field_mappings (
        object_id text PRIMARY KEY REFERENCES catalog_objects(id) ON DELETE CASCADE,
        version uuid NOT NULL, mapping jsonb
      )`;
      await tx`INSERT INTO catalog_migrations (name) VALUES ('object_field_mapping_v1')`;
    }
    if (!applied.has("object_favorites_v1")) {
      await tx`CREATE TABLE object_favorites (
        issuer text NOT NULL, subject text NOT NULL,
        object_id text NOT NULL REFERENCES catalog_objects(id) ON DELETE CASCADE,
        PRIMARY KEY (issuer, subject, object_id)
      )`;
      await tx`INSERT INTO catalog_migrations (name) VALUES ('object_favorites_v1')`;
    }
  });
}

export function ensureDatabase() {
  schemaPromise ??= migrateDatabase().catch(error => {
    schemaPromise = null;
    throw error;
  });
  return schemaPromise;
}
