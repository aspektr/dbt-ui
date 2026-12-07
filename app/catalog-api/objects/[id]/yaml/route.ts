import { NextResponse } from "next/server";
import { getCatalogObject } from "@/lib/catalog/repository";
import { recordToYaml } from "@/lib/catalog/manual";
import { DbtValidationError, validateDbtYaml } from "@/lib/catalog/dbt-validator";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    const object = await getCatalogObject(id);
    if (!object) return NextResponse.json({ error: "not_found" }, { status: 404 });
    const yaml = recordToYaml(object);
    const validation = await validateDbtYaml(yaml);
    return new NextResponse(yaml, {
      headers: {
        "Content-Type": "application/yaml; charset=utf-8",
        "Content-Disposition": `inline; filename="${object.technical_name}.yml"`,
        "X-DBT-Validated": "true",
        "X-DBT-Version": validation.dbt_version,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Неизвестная ошибка";
    const status = error instanceof DbtValidationError ? error.status : 500;
    return NextResponse.json(
      { error: "dbt_yaml_validation_failed", message },
      { status },
    );
  }
}
