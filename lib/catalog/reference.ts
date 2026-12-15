import { validateTimezone } from "./reference-timezones";

export const referenceFields = [
  "department_id", "object_name", "load_mode_id", "schedule", "ready_time", "schedule_timezone", "ready_timezone",
  "partition_by", "increment_column", "data_type_id", "sort_keys", "dedup_keys",
] as const;

export type ObjectReference = Partial<Record<typeof referenceFields[number], string>>;

const cronFields = [
  { min: 0, max: 59 }, { min: 0, max: 23 }, { min: 1, max: 31 },
  { min: 1, max: 12, names: "JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC" },
  { min: 0, max: 7, names: "SUN MON TUE WED THU FRI SAT" },
];

function validCron(expression: string) {
  const fields = expression.split(/\s+/);
  if (fields.length !== cronFields.length) return false;
  return cronFields.every(({ min, max, names }, index) => {
    function number(token: string) {
      if (/^\d+$/.test(token)) return Number(token);
      const pos = names?.split(" ").indexOf(token.toUpperCase()) ?? -1;
      return pos < 0 ? NaN : min + pos;
    }
    return fields[index].split(",").every(part => {
      const match = /^(\*|[a-z\d]+(?:-[a-z\d]+)?)(?:\/(\d+))?$/i.exec(part);
      if (!match || (match[2] && Number(match[2]) < 1)) return false;
      if (match[1] === "*") return true;
      const [start, end = start] = match[1].split("-").map(number);
      return min <= start && start <= end && end <= max;
    });
  });
}

export function normalizeReference(value: unknown): ObjectReference | null {
  if (value == null) return null;
  if (typeof value !== "object" || Array.isArray(value)) throw new Error("Некорректный референс");
  const result: ObjectReference = {};
  for (const key of referenceFields) {
    const entry = (value as Record<string, unknown>)[key];
    if (entry == null) continue;
    if (typeof entry !== "string") throw new Error("Поля референса должны содержать текст");
    if (key === "schedule_timezone" || key === "ready_timezone") {
      if (key === "schedule_timezone" ? result.schedule : result.ready_time) result[key] = validateTimezone(entry.trim());
    } else if (entry.trim()) result[key] = entry.trim();
  }
  if (result.schedule && !validCron(result.schedule)) throw new Error("Укажите cron из пяти полей, например 0 6 * * *");
  if (result.ready_time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(result.ready_time)) throw new Error("Укажите время готовности в формате ЧЧ:ММ");
  return Object.keys(result).length ? result : null;
}
