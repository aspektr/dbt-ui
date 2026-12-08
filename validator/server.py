import importlib.metadata
import json
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import re
import shutil
import subprocess
import tempfile

import yaml


MAX_BODY_BYTES = 2 * 1024 * 1024
MODEL_NAME = re.compile(r"^[a-z][a-z0-9_]*$")
DBT_VERSION = importlib.metadata.version("dbt-core")


def validate_dbt_yaml(content: str) -> dict[str, object]:
    document = yaml.safe_load(content)
    if not isinstance(document, dict) or document.get("version") != 2:
        raise ValueError("YAML должен содержать version: 2")

    models = document.get("models", [])
    sources = document.get("sources", [])
    if not isinstance(models, list) or not isinstance(sources, list) or not (models or sources):
        raise ValueError("YAML должен содержать хотя бы одну модель или источник")

    for source in sources:
        if not isinstance(source, dict) or not source.get("name") or not source.get("tables"):
            raise ValueError("Укажите имя источника и список tables")

    names: list[str] = []
    for model in models:
        name = model.get("name") if isinstance(model, dict) else None
        if not isinstance(name, str) or not MODEL_NAME.fullmatch(name):
            raise ValueError(f"Некорректное техническое имя модели: {name!r}")
        names.append(name)

    if len(names) != len(set(names)):
        raise ValueError("Технические имена моделей должны быть уникальными")

    with tempfile.TemporaryDirectory(prefix="dbt-ui-validation-") as directory:
        root = Path(directory)
        models_dir = root / "models"
        models_dir.mkdir()

        (root / "dbt_project.yml").write_text(
            "\n".join(
                [
                    "name: dbt_ui_validation",
                    "version: 1.0.0",
                    "config-version: 2",
                    "profile: dbt_ui_validation",
                    'model-paths: ["models"]',
                    'target-path: "target"',
                    'clean-targets: ["target"]',
                    "",
                ]
            ),
            encoding="utf-8",
        )
        (root / "profiles.yml").write_text(
            "\n".join(
                [
                    "dbt_ui_validation:",
                    "  target: validation",
                    "  outputs:",
                    "    validation:",
                    "      type: duckdb",
                    f'      path: "{root / "validation.duckdb"}"',
                    "      threads: 1",
                    "",
                ]
            ),
            encoding="utf-8",
        )
        (models_dir / "generated.yml").write_text(content, encoding="utf-8")
        shutil.copytree(
            "/opt/dbt-validator-dependencies/dbt_packages",
            root / "dbt_packages",
        )
        shutil.copy(
            "/opt/dbt-validator-dependencies/packages.yml",
            root / "packages.yml",
        )
        shutil.copy(
            "/opt/dbt-validator-dependencies/package-lock.yml",
            root / "package-lock.yml",
        )
        for name in names:
            (models_dir / f"{name}.sql").write_text(
                "select 1 as dbt_ui_validation\n", encoding="utf-8"
            )

        result = subprocess.run(
            [
                "dbt",
                "parse",
                "--project-dir",
                str(root),
                "--profiles-dir",
                str(root),
                "--target",
                "validation",
                "--no-partial-parse",
            ],
            capture_output=True,
            text=True,
            timeout=60,
            env={**os.environ, "DBT_SEND_ANONYMOUS_USAGE_STATS": "false"},
        )
        output = "\n".join(part.strip() for part in (result.stdout, result.stderr) if part.strip())
        if result.returncode != 0:
            raise ValueError(output[-16000:] or "dbt parse завершился с ошибкой")

    return {"valid": True, "dbt_version": DBT_VERSION, "models": names}


class Handler(BaseHTTPRequestHandler):
    def send_json(self, status: int, payload: dict[str, object]) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self) -> None:
        if self.path != "/health":
            self.send_json(404, {"error": "not_found"})
            return
        self.send_json(200, {"status": "ok", "dbt_version": DBT_VERSION})

    def do_POST(self) -> None:
        if self.path != "/validate":
            self.send_json(404, {"error": "not_found"})
            return

        try:
            length = int(self.headers.get("Content-Length", "0"))
            if length <= 0 or length > MAX_BODY_BYTES:
                raise ValueError("Некорректный размер запроса")
            payload = json.loads(self.rfile.read(length))
            content = payload.get("yaml") if isinstance(payload, dict) else None
            if not isinstance(content, str) or not content.strip():
                raise ValueError("Поле yaml обязательно")
            self.send_json(200, validate_dbt_yaml(content))
        except subprocess.TimeoutExpired:
            self.send_json(504, {"valid": False, "error": "dbt parse превысил лимит 60 секунд"})
        except (ValueError, yaml.YAMLError, json.JSONDecodeError) as error:
            self.send_json(422, {"valid": False, "error": str(error)})
        except Exception as error:
            self.send_json(500, {"valid": False, "error": str(error)})

    def log_message(self, format: str, *args: object) -> None:
        print(f"{self.address_string()} - {format % args}", flush=True)


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "8080"))
    print(f"dbt-validator {DBT_VERSION} listening on {port}", flush=True)
    ThreadingHTTPServer(("0.0.0.0", port), Handler).serve_forever()
