import { referenceTimezones } from "./reference-timezone-settings";
import { normalizeReference, type ObjectReference } from "./reference";
import { checkDirectoryWrite } from "./dictionary-modes-repository";
import { checkReview } from "./reviews";
import { assignments, canManageObjectContent } from "./object-access";
import { randomUUID } from "node:crypto";
import { dictionaryHasEmail, isStatus, REVIEW_ROLES } from "@/lib/catalog/editor-types";
import type postgres from "postgres";
import { ensureDatabase, sql } from "@/lib/db";
import type {
  CatalogColumnInput,
  ConsumerDirectoryValue,
  CatalogObjectInput,
  CatalogObjectRecord,
  DictionaryCategory,
  OwnerType,
  DictionaryValue,
} from "@/lib/catalog/editor-types";

import type { Account } from "@/lib/auth/session";

type AuditActor = Pick<Account, "issuer" | "subject" | "name">;

function actorSnapshot({ issuer, subject, name }: AuditActor) {
  return sql.json({ issuer, subject, name });
}

type Row = Record<string, unknown>;

function asJson(value: unknown): postgres.JSONValue {
  return JSON.parse(JSON.stringify(value)) as postgres.JSONValue;
}

function asDictionary(row: Row): DictionaryValue {
  return {
    id: String(row.id),
    category: String(row.category) as DictionaryCategory,
    code: String(row.code),
    label: String(row.label),
    ...(row.category === "column_type" ? { color: row.color == null ? null : String(row.color) } : {}),
    ...(row.category === "department" ? { database_name: row.database_name == null ? null : String(row.database_name) } : {}),
    ...(isStatus(row.category) ? { is_final: Boolean(row.is_final), review_roles: row.review_roles as DictionaryValue["review_roles"] } : {}),
    ...(dictionaryHasEmail(row.category) ? { email: row.email ? String(row.email) : null } : {}),
    ...(row.category === "layer" ? { registration_form: row.registration_form as DictionaryValue["registration_form"] } : {}),
    ...(row.category === "owner" ? { owner_type: row.owner_type as OwnerType } : {}),
    ...(row.category === "source_system" ? { owner_id: row.owner_id ? String(row.owner_id) : null, owner_label: row.owner_label ? String(row.owner_label) : null } : {}),
    sort_order: Number(row.sort_order),
    is_active: Boolean(row.is_active),
    is_system: Boolean(row.is_system),
  };
}

export async function listDictionaryValues(includeInactive = false) {
  await ensureDatabase();
  const rows = await sql`SELECT d.*, o.label AS owner_label FROM dictionary_values d
    LEFT JOIN dictionary_values o ON o.id = d.owner_id
    WHERE ${includeInactive} OR d.is_active ORDER BY d.category, d.sort_order, d.label`;
  return rows.map((row) => asDictionary(row as Row));
}

function finalFlag(category: unknown, value: unknown) {
  if (value === undefined) return undefined;
  if (!isStatus(category) || typeof value !== "boolean") throw new Error("Некорректный признак финишного статуса");
  return value;
}

function reviewRoles(category: unknown, roles: DictionaryValue["review_roles"]) {
  if (roles === undefined) return [];
  if (!isStatus(category) || !Array.isArray(roles) ||
    roles.some(role => typeof role !== "string" || !Object.hasOwn(REVIEW_ROLES, role))) {
    throw new Error("Недопустимые роли ревью");
  }
  return [...new Set(roles)];
}

function columnTypeColor(category: unknown, value: unknown) {
  if (value == null) return null;
  if (category !== "column_type" || typeof value !== "string" || !/^#[0-9a-f]{6}$/i.test(value))
    throw new Error("Цвет типа колонки должен иметь формат #RRGGBB");
  return value.toUpperCase();
}

function databaseName(category: unknown, value: unknown) {
  if (value == null) return null;
  if (category !== "department" || typeof value !== "string") throw new Error("Некорректное наименование БД");
  return value.trim() || null;
}

function validateContactEmail(value: unknown) {
  const email = typeof value === "string" ? value.trim() : "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("Укажите корректный адрес электронной почты");
  }
  return email;
}

export async function createDictionaryValue(input: {
  category: DictionaryCategory;
  code: string;
  label: string;
  color?: string | null;
  database_name?: string | null;
  email?: string | null;
  owner_type?: OwnerType;
  registration_form?: DictionaryValue["registration_form"];
  is_final?: boolean;
  review_roles?: DictionaryValue["review_roles"];
  owner_id?: string | null;
}, user: Account) {
  await ensureDatabase();
  const code = input.category === "layer"
    ? input.code.trim().toLowerCase()
    : input.code.trim();
  const label = input.label.trim();
  if (!code || !label) throw new Error("code_and_label_required");
  const email = dictionaryHasEmail(input.category) ? validateContactEmail(input.email) : null;
  return sql.begin(async tx => {
    await checkDirectoryWrite(tx, input.category, user);
    if (input.category === "source_system" && !input.owner_id) throw new Error("Выберите владельца системы");
    if (input.owner_id) {
      if (input.category !== "source_system") throw new Error("Владелец назначается системе-источнику");
      await validateOwner(tx, input.owner_id, "system");
    }
    const ownerType = input.owner_type ?? (input.category === "owner" ? "object" : null);
    const [row] = await tx`
      INSERT INTO dictionary_values (id, category, code, label, color, database_name, email, registration_form, owner_id, owner_type, is_final, review_roles, sort_order)
      VALUES (
        ${randomUUID()}, ${input.category}, ${code}, ${label}, ${columnTypeColor(input.category, input.color)}, ${databaseName(input.category, input.database_name)}, ${email}, ${input.registration_form ?? null},
        ${input.owner_id ?? null}, ${ownerType}, ${finalFlag(input.category, input.is_final) ?? false}, ${tx.array(reviewRoles(input.category, input.review_roles))}::text[],
        COALESCE((SELECT max(sort_order) + 10 FROM dictionary_values WHERE category = ${input.category}), 10)
      )
      RETURNING *
    `;
    return asDictionary(row as Row);
  });
}

async function validateOwner(tx: postgres.TransactionSql, id: string, type: OwnerType, existingId?: unknown) {
  const [owner] = await tx`SELECT id FROM dictionary_values WHERE id = ${id}
    AND category = 'owner' AND owner_type = ${type} AND (is_active OR ${id === existingId}) FOR SHARE`;
  if (!owner) throw new Error(type === "system" ? "Выберите владельца системы" : "Выберите владельца объекта");
}

export async function updateDictionaryValue(
  id: string,
  input: Partial<DictionaryValue>,
  user: Account,
) {
  await ensureDatabase();
  return sql.begin(async tx => {
    const [existing] = await tx`SELECT * FROM dictionary_values WHERE id = ${id} FOR UPDATE`;
    if (!existing) throw new Error("not_found");
    await checkDirectoryWrite(tx, existing.category, user);
    const label = input.label?.trim() || String(existing.label);
    const email = dictionaryHasEmail(existing.category) && input.email !== undefined
      ? validateContactEmail(input.email) : null;
    const ownerId = input.owner_id === undefined ? existing.owner_id : input.owner_id;
    if (existing.category === "source_system" && !ownerId) throw new Error("Выберите владельца системы");
    if (input.owner_id && existing.category !== "source_system") throw new Error("Некорректный справочник владельца");
    if (input.owner_id) await validateOwner(tx, input.owner_id, "system", existing.owner_id);
    if (input.owner_type !== undefined && input.owner_type !== existing.owner_type) {
      const [used] = await tx`SELECT EXISTS (SELECT FROM dictionary_values WHERE owner_id = ${id})
        OR EXISTS (SELECT FROM catalog_objects WHERE owner_id = ${id} AND deleted_at IS NULL) AS assigned`;
      if (used.assigned) throw new Error("Для смены типа сначала переназначьте владельца");
    }
    if (input.registration_form !== undefined && input.registration_form !== existing.registration_form) {
      const [used] = await tx`SELECT id FROM catalog_objects WHERE layer_id = ${id} AND deleted_at IS NULL LIMIT 1`;
      if (used && (existing.registration_form === "raw" || input.registration_form === "raw"))
        throw new Error("Сначала перенесите объекты слоя в слой с совместимой формой");
    }
    const active = input.is_active ?? Boolean(existing.is_active);
    const order = Number.isFinite(input.sort_order)
      ? Number(input.sort_order)
      : Number(existing.sort_order);
    const [row] = await tx`
      UPDATE dictionary_values
      SET color = ${input.color === undefined ? existing.color : columnTypeColor(existing.category, input.color)},
          database_name = ${input.database_name === undefined ? existing.database_name : databaseName(existing.category, input.database_name)},
          registration_form = ${input.registration_form === undefined ? existing.registration_form : input.registration_form},
          is_final = ${finalFlag(existing.category, input.is_final) ?? existing.is_final},
          review_roles = ${input.review_roles === undefined ? tx`review_roles` : tx`${tx.array(reviewRoles(existing.category, input.review_roles))}::text[]`},
          owner_id = ${ownerId},
          owner_type = ${input.owner_type ?? existing.owner_type},
          email = COALESCE(${email}, email), label = ${label}, is_active = ${active}, sort_order = ${order}, updated_at = now()
      WHERE id = ${id}
      RETURNING *
    `;
    return asDictionary(row as Row);
  });
}

function asConsumer(row: Row): ConsumerDirectoryValue {
  return {
    id: String(row.id),
    name: String(row.name),
    type_id: String(row.type_id),
    is_active: Boolean(row.is_active),
    type: asDictionary({
      id: row.type_id,
      category: row.type_category,
      code: row.type_code,
      label: row.type_label,
      sort_order: row.type_sort_order,
      is_active: row.type_is_active,
      is_system: row.type_is_system,
    }),
  };
}

export async function listConsumers(includeInactive = false) {
  await ensureDatabase();
  const rows = await sql`
    SELECT
      c.*,
      d.category AS type_category,
      d.code AS type_code,
      d.label AS type_label,
      d.sort_order AS type_sort_order,
      d.is_active AS type_is_active,
      d.is_system AS type_is_system
    FROM consumers c
    JOIN dictionary_values d ON d.id = c.type_id AND d.category = 'consumer_type'
    WHERE ${includeInactive} OR c.is_active = true
    ORDER BY d.sort_order, c.name
  `;
  return rows.map((row) => asConsumer(row as Row));
}

export async function createConsumer(input: { name: string; type_id: string }, user: Account) {
  await ensureDatabase();
  const name = input.name?.trim();
  if (!name || !input.type_id) throw new Error("name_and_type_required");
  const id = randomUUID();
  await sql.begin(async tx => {
    await checkDirectoryWrite(tx, "consumers", user);
    const [type] = await tx`
      SELECT id FROM dictionary_values
      WHERE id = ${input.type_id} AND category = 'consumer_type' AND is_active = true
    `;
    if (!type) throw new Error("invalid_consumer_type");
    await tx`
      INSERT INTO consumers (id, name, type_id)
      VALUES (${id}, ${name}, ${input.type_id})
    `;
  });
  return (await listConsumers(true)).find((consumer) => consumer.id === id);
}

export async function updateConsumer(
  id: string,
  input: { name?: string; type_id?: string; is_active?: boolean },
  user: Account,
) {
  await ensureDatabase();
  await sql.begin(async tx => {
    await checkDirectoryWrite(tx, "consumers", user);
    const [existing] = await tx`SELECT * FROM consumers WHERE id = ${id} FOR UPDATE`;
    if (!existing) throw new Error("not_found");
    const name = input.name?.trim() || String(existing.name);
    const typeId = input.type_id || String(existing.type_id);
    const active = input.is_active ?? Boolean(existing.is_active);
    const [type] = await tx`
      SELECT id FROM dictionary_values
      WHERE id = ${typeId} AND category = 'consumer_type'
    `;
    if (!type) throw new Error("invalid_consumer_type");
    await tx`
      UPDATE consumers
      SET name = ${name}, type_id = ${typeId}, is_active = ${active}
      WHERE id = ${id}
    `;
  });
  return (await listConsumers(true)).find((consumer) => consumer.id === id);
}

function normalizeInput(input: CatalogObjectInput): CatalogObjectInput {
  if (input.row_count_period_id !== undefined && input.row_count_period_id !== null
    && (typeof input.row_count_period_id !== "string" || !input.row_count_period_id.trim())) {
    throw new Error("invalid_row_count_period");
  }
  if (input.contains_confidential_data !== undefined && typeof input.contains_confidential_data !== "boolean") {
    throw new Error("invalid_contains_confidential_data");
  }
  const technical_name = input.technical_name?.trim();
  if (!technical_name) throw new Error("technical_name_required");
  if (!/^[a-z][a-z0-9_]*$/.test(technical_name)) {
    throw new Error("invalid_technical_name");
  }
  const name = input.name?.trim() || technical_name;
  const columns = (input.columns ?? []).map((column, index) => ({
    ...column,
    name: column.name.trim(),
    description: column.description?.trim() ?? "",
    tests: (column.tests ?? []).map((test) => ({
      ...test,
      arguments:
        (test.code === "accepted_values" || test.code === "dbt_utils.not_accepted_values")
          && Array.isArray(test.arguments?.values)
          ? {
              ...test.arguments,
              values: test.arguments.values
                .map((value) => String(value).trim())
                .filter(Boolean),
            }
          : test.arguments ?? {},
    })),
    ordinal_position: index + 1,
  }));
  if (columns.some((column) => !column.name)) throw new Error("column_name_required");
  if (new Set(columns.map((column) => column.name.toLowerCase())).size !== columns.length) {
    throw new Error("duplicate_column_name");
  }
  const consumers = (input.consumers ?? []).filter(
    (consumer) => consumer.consumer_id && consumer.type_id,
  );
  if (new Set(consumers.map((consumer) => consumer.consumer_id)).size !== consumers.length) {
    throw new Error("duplicate_consumer");
  }
  const model_tests = (input.model_tests ?? []).map((test) => ({
    ...test,
    arguments: test.arguments ?? {},
  }));
  if (new Set(model_tests.map((test) => test.code)).size !== model_tests.length) {
    throw new Error("duplicate_model_test");
  }
  return {
    ...input,
    name,
    technical_name,
    description: input.description?.trim() ?? "",
    entity_ids: Array.from(new Set(input.entity_ids ?? [])),
    process_ids: Array.from(new Set(input.process_ids ?? [])),
    consumers,
    model_tests,
    columns,
  };
}

async function validateRowCountPeriod(
  tx: postgres.TransactionSql,
  periodId: string | null | undefined,
  existingId: string | null = null,
) {
  if (periodId == null) return;
  const [period] = await tx`
    SELECT id FROM dictionary_values
    WHERE id = ${periodId} AND category = 'row_count_period'
      AND (is_active = true OR id = ${existingId})
    FOR SHARE
  `;
  if (!period) throw new Error("invalid_row_count_period");
}

async function validateDictionarySelection(
  tx: postgres.TransactionSql,
  category: "tech_user" | "criticality" | "department" | "load_mode" | "data_type",
  valueId: string | null | undefined,
  existingId: string | null = null,
) {
  if (valueId == null) return;
  if (typeof valueId !== "string" || !valueId.trim()) {
    throw new Error(`invalid_${category}`);
  }
  const [value] = await tx`
    SELECT id FROM dictionary_values
    WHERE id = ${valueId} AND category = ${category}
      AND (is_active = true OR id = ${existingId})
    FOR SHARE
  `;
  if (!value) throw new Error(`invalid_${category}`);
}

async function validatedReference(tx: postgres.TransactionSql, value: unknown, previous?: ObjectReference) {
  const reference = normalizeReference(value);
  if (!reference) return null;
  await validateDictionarySelection(tx, "department", reference.department_id, previous?.department_id);
  await validateDictionarySelection(tx, "load_mode", reference.load_mode_id, previous?.load_mode_id);
  await validateDictionarySelection(tx, "data_type", reference.data_type_id, previous?.data_type_id);
  if ((reference.schedule && !reference.schedule_timezone) || (reference.ready_time && !reference.ready_timezone)) {
    const defaults = await referenceTimezones(tx);
    if (reference.schedule) reference.schedule_timezone ??= previous?.schedule_timezone ?? defaults.schedule_timezone;
    if (reference.ready_time) reference.ready_timezone ??= previous?.ready_timezone ?? defaults.ready_timezone;
  }
  return reference;
}

async function resolveColumnTypes(
  tx: postgres.TransactionSql,
  columns: CatalogColumnInput[],
  objectId?: string,
  raw = false,
) {
  const previous = objectId
    ? await tx`SELECT id, column_type_id, key_indicator_name FROM catalog_columns WHERE object_id = ${objectId}`
    : [];
  const previousTypes = new Map(previous.map((row) => [String(row.id), row]));
  for (const column of columns) {
    const prior = column.id ? previousTypes.get(column.id) : undefined;
    const previousId = prior?.column_type_id ?? null;
    let indicatorName: string | null = null;
    const typeId = column.column_type_id === undefined ? previousId : column.column_type_id;
    if (typeId !== null) {
      if (typeof typeId !== "string" || !typeId.trim()) throw new Error("invalid_column_type");
      const [value] = await tx`
        SELECT code FROM dictionary_values
        WHERE id = ${typeId} AND category = 'column_type'
          AND (is_active = true OR id = ${previousId})
        FOR SHARE
      `;
      if (!value) throw new Error("invalid_column_type");
      if (value.code === "KI") {
        if (raw) throw new Error("У RAW-таблиц нет ключевых показателей");
        const name = column.key_indicator_name === undefined ? prior?.key_indicator_name : column.key_indicator_name;
        if (typeof name !== "string" || !name.trim()) throw new Error("Укажите название ключевого показателя");
        indicatorName = name.trim();
      }
    }
    column.key_indicator_name = indicatorName;
    column.column_type_id = typeId;
  }
}

async function writeChildren(
  tx: postgres.TransactionSql,
  objectId: string,
  input: CatalogObjectInput,
) {
  for (const [kind, ids] of [
    ["entity", input.entity_ids],
    ["process", input.process_ids],
  ] as const) {
    for (const dictionaryId of ids) {
      await tx`
        INSERT INTO object_dictionary_links (object_id, dictionary_value_id, kind)
        VALUES (${objectId}, ${dictionaryId}, ${kind})
        ON CONFLICT DO NOTHING
      `;
    }
  }

  for (const consumer of input.consumers) {
    const [existing] = await tx`
      SELECT id FROM consumers
      WHERE id = ${consumer.consumer_id} AND type_id = ${consumer.type_id}
    `;
    if (!existing) throw new Error("invalid_consumer");
    await tx`
      INSERT INTO object_consumers (object_id, consumer_id)
      VALUES (${objectId}, ${consumer.consumer_id}) ON CONFLICT DO NOTHING
    `;
  }

  for (const test of input.model_tests) {
    await tx`
      INSERT INTO model_tests (id, object_id, test_code, arguments)
      VALUES (${randomUUID()}, ${objectId}, ${test.code}, ${sql.json(asJson(test.arguments ?? {}))})
    `;
  }

  for (let index = 0; index < input.columns.length; index += 1) {
    const column = input.columns[index] as CatalogColumnInput;
    const columnId = column.id || randomUUID();
    await tx`
      INSERT INTO catalog_columns
        (id, object_id, name, description, data_type_id, column_type_id, key_indicator_name, nullable, contains_pii, ordinal_position)
      VALUES
        (${columnId}, ${objectId}, ${column.name}, ${column.description}, ${column.data_type_id}, ${column.column_type_id ?? null}, ${column.key_indicator_name ?? null},
         ${column.nullable}, ${column.contains_pii}, ${index + 1})
    `;
    for (const test of column.tests) {
      await tx`
        INSERT INTO column_tests (id, column_id, test_code, arguments)
        VALUES (${randomUUID()}, ${columnId}, ${test.code}, ${sql.json(asJson(test.arguments ?? {}))})
      `;
    }
  }
}

async function prepareRegistration(tx: postgres.TransactionSql, input: CatalogObjectInput, existing?: Row) {
  const [layer] = await tx`SELECT registration_form, is_active FROM dictionary_values
    WHERE id = ${input.layer_id ?? null} AND category = 'layer' FOR SHARE`;
  if ((!layer?.registration_form || !layer.is_active) && (!existing || existing.layer_id !== input.layer_id))
    throw new Error("Выберите слой с назначенной формой");
  const raw = layer?.registration_form === "raw";
  if (input.status_id) {
    const [status] = await tx`SELECT id FROM dictionary_values WHERE id = ${input.status_id}
      AND category = ${raw ? "raw_status" : "status"} AND (is_active OR id = ${existing?.status_id as string ?? null})`;
    if (!status) throw new Error("Выберите статус для формы выбранного слоя");
  }
  if (raw) {
    const [system] = await tx`SELECT id FROM dictionary_values WHERE category = 'source_system'
      AND id = ${input.source_system_id ?? null} AND (is_active OR id = ${existing?.source_system_id as string ?? null})`;
    if (!system || !input.source_name?.trim() || !input.source_schema?.trim())
      throw new Error("Укажите систему, имя dbt source и физическую схему");
    if (input.load_mode != null) {
      const [mode] = await tx`SELECT id FROM dictionary_values
        WHERE category = 'load_mode' AND code = ${input.load_mode}
          AND (is_active OR code = ${existing?.load_mode as string ?? null}) FOR SHARE`;
      if (!mode) throw new Error("Неизвестный или неактивный режим загрузки");
    }
    input.owner_id = null;
    input.domain_id = null;
  } else {
    if (input.owner_id) await validateOwner(tx, input.owner_id, "object", existing?.owner_id);
    input.source_system_id = null;
    input.source_name = input.source_schema = input.source_object = input.load_mode = null;
  }
}

export async function createCatalogObject(rawInput: CatalogObjectInput, actor: AuditActor) {
  await ensureDatabase();
  const input = normalizeInput(rawInput);
  const id = randomUUID();
  await sql.begin(async (tx) => {
    const reference = await validatedReference(tx, input.reference);
    await prepareRegistration(tx, input);
    await validateRowCountPeriod(tx, input.row_count_period_id);
    await validateDictionarySelection(tx, "tech_user", input.tech_user_id);
    await validateDictionarySelection(tx, "criticality", input.criticality_id);
    await resolveColumnTypes(tx, input.columns, undefined, Boolean(input.source_system_id));
    await tx`
      INSERT INTO catalog_objects (
        id, name, technical_name, description, row_count_bucket_id, row_count_period_id,
        steward_id, owner_id, layer_id, environment_id, department_id, domain_id,
        source_system_id, source_name, source_schema, source_object, load_mode,
        status_id, contains_pii, contains_confidential_data, tech_user_id, criticality_id, reference, created_by, updated_by
      ) VALUES (
        ${id}, ${input.name}, ${input.technical_name}, ${input.description},
        ${input.row_count_bucket_id}, ${input.row_count_period_id ?? null}, ${input.steward_id}, ${input.owner_id}, ${input.layer_id},
        ${input.environment_id}, ${input.department_id}, ${input.domain_id},
        ${input.source_system_id ?? null}, ${input.source_name?.trim() ?? null}, ${input.source_schema?.trim() ?? null}, ${input.source_object?.trim() ?? null}, ${input.load_mode ?? null},
        ${input.status_id},
        ${input.contains_pii}, ${input.contains_confidential_data ?? false}, ${input.tech_user_id ?? null}, ${input.criticality_id ?? null},
        ${reference ? tx.json(reference) : null}, ${actorSnapshot(actor)}, ${actorSnapshot(actor)}
      )
    `;
    await writeChildren(tx, id, input);
    await tx`
      INSERT INTO audit_log (entity_type, entity_id, action, payload)
      VALUES ('catalog_object', ${id}, 'create', ${sql.json(asJson({ name: input.name, technical_name: input.technical_name }))})
    `;
  });
  return getCatalogObject(id);
}

export async function copyCatalogObject(sourceId: string, name: string, technicalName: string, actor: AuditActor) {
  await ensureDatabase();
  return sql.begin(async tx => {
    // Existing catalogs allow duplicate display names. Serialize this check with catalog writes.
    await tx`LOCK TABLE catalog_objects IN SHARE ROW EXCLUSIVE MODE`;
    const [conflicts] = await tx`SELECT
      EXISTS (SELECT FROM catalog_objects WHERE deleted_at IS NULL AND lower(trim(name)) = lower(${name})) AS name,
      EXISTS (SELECT FROM catalog_objects WHERE deleted_at IS NULL AND technical_name = ${technicalName}) AS technical`;
    if (conflicts.name || conflicts.technical) {
      return { status: 409, body: { message: conflicts.name ? "Это название уже используется" : "Это техническое имя dbt уже используется" } };
    }

    const id = randomUUID();
    const [copy] = await tx`INSERT INTO catalog_objects (
      id, name, technical_name, description, row_count_bucket_id, row_count_period_id, steward_id, owner_id,
      layer_id, environment_id, department_id, domain_id, source_system_id, source_name, source_schema,
      source_object, load_mode, status_id, contains_pii, contains_confidential_data, tech_user_id, criticality_id,
      reference, created_by, updated_by)
      SELECT ${id}, ${name}, ${technicalName}, description, row_count_bucket_id, row_count_period_id, steward_id, owner_id,
        layer_id, environment_id, department_id, domain_id, source_system_id, source_name, source_schema,
        source_object, load_mode, status_id, contains_pii, contains_confidential_data, tech_user_id, criticality_id,
        reference, ${actorSnapshot(actor)}, ${actorSnapshot(actor)}
      FROM catalog_objects WHERE id = ${sourceId} AND deleted_at IS NULL RETURNING id`;
    if (!copy) return { status: 404, body: { message: "Исходный объект не найден" } };

    await tx`INSERT INTO object_dictionary_links (object_id, dictionary_value_id, kind)
      SELECT ${id}, dictionary_value_id, kind FROM object_dictionary_links WHERE object_id = ${sourceId}`;
    await tx`INSERT INTO object_consumers (object_id, consumer_id)
      SELECT ${id}, consumer_id FROM object_consumers WHERE object_id = ${sourceId}`;
    await tx`INSERT INTO model_tests (id, object_id, test_code, arguments)
      SELECT gen_random_uuid(), ${id}, test_code, arguments FROM model_tests WHERE object_id = ${sourceId}`;
    await tx`INSERT INTO catalog_columns (id, object_id, name, description, data_type_id, column_type_id,
      key_indicator_name, nullable, contains_pii, ordinal_position)
      SELECT gen_random_uuid(), ${id}, name, description, data_type_id, column_type_id,
        key_indicator_name, nullable, contains_pii, ordinal_position FROM catalog_columns WHERE object_id = ${sourceId}`;
    await tx`INSERT INTO column_tests (id, column_id, test_code, arguments)
      SELECT gen_random_uuid(), target.id, test.test_code, test.arguments
      FROM catalog_columns source JOIN column_tests test ON test.column_id = source.id
      JOIN catalog_columns target ON target.object_id = ${id} AND target.name = source.name
      WHERE source.object_id = ${sourceId}`;
    await tx`INSERT INTO audit_log (entity_type, entity_id, action, payload)
      VALUES ('catalog_object', ${id}, 'create', ${sql.json({ name, technical_name: technicalName, source_id: sourceId })})`;
    return { status: 201, body: { id } };
  });
}

export async function updateCatalogObject(id: string, rawInput: CatalogObjectInput, actor: Account, reviewVersion?: number) {
  await ensureDatabase();
  const input = normalizeInput(rawInput);
  await sql.begin(async (tx) => {
    const [existing] = await tx`
      SELECT row_count_period_id, tech_user_id, criticality_id, layer_id, source_system_id, status_id, owner_id, load_mode, reference FROM catalog_objects
      WHERE id = ${id} AND deleted_at IS NULL FOR UPDATE
    `;
    if (!existing) throw new Error("not_found");
    if (reviewVersion !== undefined) await checkReview(tx, id, actor, reviewVersion);
    const reference = await validatedReference(tx, input.reference, existing.reference);
    const storedReference = reference ? tx.json(reference) : null;
    await prepareRegistration(tx, input, existing);
    await validateRowCountPeriod(tx, input.row_count_period_id, existing.row_count_period_id);
    await validateDictionarySelection(tx, "tech_user", input.tech_user_id, existing.tech_user_id);
    await validateDictionarySelection(tx, "criticality", input.criticality_id, existing.criticality_id);
    await resolveColumnTypes(tx, input.columns, id, Boolean(input.source_system_id));
    const result = await tx`
      UPDATE catalog_objects SET
        reference = ${input.reference === undefined ? tx`reference` : storedReference},
        source_system_id = ${input.source_system_id ?? null},
        source_name = ${input.source_name?.trim() ?? null},
        source_schema = ${input.source_schema?.trim() ?? null},
        source_object = ${input.source_object?.trim() ?? null},
        load_mode = ${input.load_mode ?? null},
        name = ${input.name}, technical_name = ${input.technical_name}, description = ${input.description},
        row_count_bucket_id = ${input.row_count_bucket_id},
        row_count_period_id = CASE WHEN ${input.row_count_period_id !== undefined}
          THEN ${input.row_count_period_id ?? null}::text ELSE row_count_period_id END,
        criticality_id = CASE WHEN ${input.criticality_id !== undefined}
          THEN ${input.criticality_id ?? null}::text ELSE criticality_id END,
        tech_user_id = CASE WHEN ${input.tech_user_id !== undefined}
          THEN ${input.tech_user_id ?? null}::text ELSE tech_user_id END,
        steward_id = ${input.steward_id}, owner_id = ${input.owner_id}, layer_id = ${input.layer_id},
        environment_id = ${input.environment_id}, department_id = ${input.department_id},
        domain_id = ${input.domain_id}, status_id = ${input.status_id},
        contains_confidential_data = COALESCE(${input.contains_confidential_data ?? null}::boolean, contains_confidential_data),
        updated_by = ${actorSnapshot(actor)}, contains_pii = ${input.contains_pii}, version = version + 1, updated_at = now()
      WHERE id = ${id} AND deleted_at IS NULL
      RETURNING id
    `;
    if (!result.length) throw new Error("not_found");
    await tx`DELETE FROM object_dictionary_links WHERE object_id = ${id}`;
    await tx`DELETE FROM object_consumers WHERE object_id = ${id}`;
    await tx`DELETE FROM model_tests WHERE object_id = ${id}`;
    await tx`DELETE FROM catalog_columns WHERE object_id = ${id}`;
    await writeChildren(tx, id, input);
    await tx`
      INSERT INTO audit_log (entity_type, entity_id, action, payload)
      VALUES ('catalog_object', ${id}, 'update', ${sql.json(asJson({ name: input.name, technical_name: input.technical_name }))})
    `;
  });
  return getCatalogObject(id);
}

export async function deleteCatalogObject(id: string) {
  await ensureDatabase();
  return sql.begin(async (tx) => {
    const [object] = await tx`
      UPDATE catalog_objects
      SET deleted_at = now(), updated_at = now(), version = version + 1
      WHERE id = ${id} AND deleted_at IS NULL
      RETURNING id, name, technical_name, deleted_at
    `;
    if (!object) throw new Error("not_found");

    const result = {
      id: String(object.id),
      name: String(object.name),
      technical_name: String(object.technical_name),
      deleted_at: new Date(String(object.deleted_at)).toISOString(),
    };
    await tx`
      INSERT INTO audit_log (entity_type, entity_id, action, payload)
      VALUES ('catalog_object', ${id}, 'delete', ${sql.json(asJson(result))})
    `;
    return result;
  });
}

export async function listCatalogObjects(): Promise<CatalogObjectRecord[]> {
  await ensureDatabase();
  const [objects, dictionaries, columns, tests, modelTests, links, consumerRows] = await Promise.all([
    sql`SELECT * FROM catalog_objects WHERE deleted_at IS NULL ORDER BY updated_at DESC`,
    sql`SELECT * FROM dictionary_values`,
    sql`SELECT * FROM catalog_columns ORDER BY object_id, ordinal_position`,
    sql`SELECT * FROM column_tests ORDER BY column_id, id`,
    sql`SELECT * FROM model_tests ORDER BY object_id, id`,
    sql`SELECT * FROM object_dictionary_links ORDER BY object_id, kind`,
    sql`
      SELECT oc.object_id, c.id, c.name, c.type_id
      FROM object_consumers oc JOIN consumers c ON c.id = oc.consumer_id
      ORDER BY c.name
    `,
  ]);
  const dictionaryMap = new Map(
    dictionaries.map((row) => [String(row.id), asDictionary(row as Row)]),
  );

  const loadModes = new Map(Array.from(dictionaryMap.values())
    .filter(value => value.category === "load_mode")
    .map(value => [value.code, value]));

  return objects.map((object) => {
    const objectId = String(object.id);
    const objectColumns = columns
      .filter((column) => String(column.object_id) === objectId)
      .map((column) => ({
        id: String(column.id),
        name: String(column.name),
        description: String(column.description ?? ""),
        data_type_id: column.data_type_id ? String(column.data_type_id) : null,
        data_type: column.data_type_id
          ? dictionaryMap.get(String(column.data_type_id)) ?? null
          : null,
        nullable: Boolean(column.nullable),
        column_type_id: column.column_type_id ? String(column.column_type_id) : null,
        key_indicator_name: column.key_indicator_name ?? null,
        column_type: column.column_type_id ? dictionaryMap.get(String(column.column_type_id)) ?? null : null,
        contains_pii: Boolean(column.contains_pii),
        tests: tests
          .filter((test) => String(test.column_id) === String(column.id))
          .map((test) => ({
            code: String(test.test_code) as CatalogColumnInput["tests"][number]["code"],
            arguments: (test.arguments ?? {}) as Record<string, unknown>,
          })),
      }));
    const objectLinks = links.filter((link) => String(link.object_id) === objectId);
    const entities = objectLinks
      .filter((link) => link.kind === "entity")
      .map((link) => dictionaryMap.get(String(link.dictionary_value_id)))
      .filter((value): value is DictionaryValue => Boolean(value));
    const processes = objectLinks
      .filter((link) => link.kind === "process")
      .map((link) => dictionaryMap.get(String(link.dictionary_value_id)))
      .filter((value): value is DictionaryValue => Boolean(value));
    const objectConsumers = consumerRows
      .filter((consumer) => String(consumer.object_id) === objectId)
      .map((consumer) => ({
        id: String(consumer.id),
        consumer_id: String(consumer.id),
        name: String(consumer.name),
        type_id: String(consumer.type_id),
        type: dictionaryMap.get(String(consumer.type_id)) as DictionaryValue,
      }));
    const dictionaryIds: Array<[DictionaryCategory, unknown]> = [
      ["row_count_bucket", object.row_count_bucket_id],
      ["row_count_period", object.row_count_period_id],
      ["steward", object.steward_id],
      ["source_system", object.source_system_id],
      ["owner", object.source_system_id ? dictionaryMap.get(String(object.source_system_id))?.owner_id : object.owner_id],
      ["criticality", object.criticality_id],
      ["tech_user", object.tech_user_id],
      ["layer", object.layer_id],
      ["environment", object.environment_id],
      ["department", object.department_id],
      ["domain", object.domain_id],
      ["status", object.status_id],
    ];
    const resolved: CatalogObjectRecord["dictionaries"] = {};
    if (object.load_mode) resolved.load_mode = loadModes.get(object.load_mode);
    for (const [category, value] of dictionaryIds) {
      if (value) resolved[category] = dictionaryMap.get(String(value));
    }
    return {
      id: objectId,
      reference: object.reference ?? null,
      reference_values: [object.reference?.department_id, object.reference?.load_mode_id, object.reference?.data_type_id]
        .map(id => dictionaryMap.get(id)).filter((value): value is DictionaryValue => !!value),
      source_system_id: object.source_system_id ?? null,
      source_name: object.source_name ?? null,
      source_schema: object.source_schema ?? null,
      source_object: object.source_object ?? null,
      load_mode: object.load_mode ?? null,

      name: String(object.name),
      technical_name: String(object.technical_name),
      description: String(object.description ?? ""),
      row_count_bucket_id: object.row_count_bucket_id ? String(object.row_count_bucket_id) : null,
      row_count_period_id: object.row_count_period_id ? String(object.row_count_period_id) : null,
      steward_id: object.steward_id ? String(object.steward_id) : null,
      owner_id: object.owner_id ? String(object.owner_id) : null,
      criticality_id: object.criticality_id ? String(object.criticality_id) : null,
      tech_user_id: object.tech_user_id ? String(object.tech_user_id) : null,
      layer_id: object.layer_id ? String(object.layer_id) : null,
      environment_id: object.environment_id ? String(object.environment_id) : null,
      department_id: object.department_id ? String(object.department_id) : null,
      domain_id: object.domain_id ? String(object.domain_id) : null,
      status_id: object.status_id ? String(object.status_id) : null,
      contains_pii: Boolean(object.contains_pii),
      contains_confidential_data: Boolean(object.contains_confidential_data),
      entity_ids: entities.map((value) => value.id),
      process_ids: processes.map((value) => value.id),
      consumers: objectConsumers.map(({ consumer_id, name, type_id }) => ({ consumer_id, name, type_id })),
      model_tests: modelTests
        .filter((test) => String(test.object_id) === objectId)
        .map((test) => ({
          code: String(test.test_code) as CatalogObjectInput["model_tests"][number]["code"],
          arguments: (test.arguments ?? {}) as Record<string, unknown>,
        })),
      columns: objectColumns,
      version: Number(object.version),
      created_by: object.created_by?.name ?? null,
      updated_by: object.updated_by?.name ?? null,
      created_at: new Date(object.created_at).toISOString(),
      updated_at: new Date(object.updated_at).toISOString(),
      dictionaries: resolved,
      entities,
      processes,
      consumer_records: objectConsumers,
    };
  });
}

export async function getCatalogObject(id: string) {
  return (await listCatalogObjects()).find((object) => object.id === id) ?? null;
}

export async function findCatalogObject(name: string) {
  return (await listCatalogObjects()).find((object) => object.name === name) ?? null;
}

export async function getObjectAdditional(id: string, user: Account | null) {
  await ensureDatabase();
  const [result] = await sql`SELECT o.additional_markdown AS markdown, ${canManageObjectContent(user)} AS "canEdit"
    FROM catalog_objects o ${assignments} WHERE o.id = ${id} AND o.deleted_at IS NULL`;
  return result;
}

export async function saveObjectAdditional(id: string, markdown: string, actor: Account) {
  await ensureDatabase();
  return sql.begin(async tx => {
    const [object] = await tx`SELECT ${canManageObjectContent(actor)} AS allowed
      FROM catalog_objects o ${assignments} WHERE o.id = ${id} AND o.deleted_at IS NULL FOR UPDATE OF o`;
    if (!object) return { status: 404, body: { message: "Объект не найден" } };
    if (!object.allowed) return { status: 403, body: { message: "Доступ запрещён" } };

    const [result] = await tx`UPDATE catalog_objects SET additional_markdown = ${markdown},
      updated_by = ${actorSnapshot(actor)}, updated_at = now(), version = version + 1
      WHERE id = ${id} RETURNING additional_markdown AS markdown, updated_at, updated_by->>'name' AS updated_by`;
    return { status: 200, body: result };
  });
}
