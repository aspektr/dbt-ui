export type DbtValidationResult = {
  valid: true;
  dbt_version: string;
  models: string[];
};

export class DbtValidationError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = "DbtValidationError";
  }
}

export async function validateDbtYaml(yaml: string): Promise<DbtValidationResult> {
  const validatorUrl = process.env.DBT_VALIDATOR_URL;
  if (!validatorUrl) {
    throw new DbtValidationError("DBT_VALIDATOR_URL не настроен", 503);
  }

  let response: Response;
  try {
    response = await fetch(`${validatorUrl.replace(/\/$/, "")}/validate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ yaml }),
      signal: AbortSignal.timeout(65_000),
      cache: "no-store",
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Неизвестная ошибка";
    throw new DbtValidationError(`Сервис проверки dbt недоступен: ${message}`, 503);
  }

  const body = (await response.json().catch(() => null)) as
    | { valid?: boolean; error?: string; dbt_version?: string; models?: string[] }
    | null;
  if (!response.ok || body?.valid !== true) {
    throw new DbtValidationError(body?.error || `dbt parse: HTTP ${response.status}`, 422);
  }

  return body as DbtValidationResult;
}
