"""API integration check: soft-deletes the fixture and disables test accounts."""

from catalog_test_session import admin_session

import io
import json
import os
import urllib.error
import urllib.request
import uuid
import xml.etree.ElementTree as ET
import zipfile


BASE = os.environ.get("CATALOG_TEST_URL", "http://localhost:8003")


def request(path, body=None, method=None, expected=200):
    req = urllib.request.Request(
        BASE + path,
        data=json.dumps(body).encode() if body is not None else None,
        headers={"Content-Type": "application/json"},
        method=method,
    )
    try:
        response = admin_session(BASE).open(req, timeout=120)
    except urllib.error.HTTPError as error:
        response = error
    with response:
        raw = response.read()
        assert response.status == expected, (path, response.status, raw.decode()[:500])
        if "application/json" in response.headers.get("Content-Type", ""):
            return json.loads(raw)
        return raw, response.headers


def main():
    before = request("/catalog-api/objects")
    dictionaries = request("/catalog-api/dictionaries")
    assert "tech_user" in dictionaries
    name = "verify_tech_user_" + uuid.uuid4().hex[:12]
    payload = {
        "name": name, "technical_name": name, "description": "Tech user integration test",
        **{key + "_id": None for key in [
            "row_count_bucket", "steward", "owner", "environment",
            "department", "domain", "status",
        ]},
        "layer_id": next(v["id"] for v in dictionaries["layer"] if v["registration_form"] == "datamart"),
        "contains_pii": False, "contains_confidential_data": False,
        "entity_ids": [], "process_ids": [], "consumers": [], "model_tests": [], "columns": [],
    }
    payload["row_count_bucket_id"] = dictionaries["row_count_bucket"][0]["id"]
    object_id = custom_id = replacement_id = None
    try:
        obj = request("/catalog-api/objects", payload, "POST", 201)
        object_id = obj["id"]
        path = "/catalog-api/objects/" + object_id
        assert obj["tech_user_id"] is None
        raw, headers = request(path + "/yaml")
        assert headers["Content-Type"].startswith("application/yaml")
        assert headers["X-DBT-Validated"] == "true" and headers["X-DBT-Version"]
        assert b"tech_user: null" in raw
        assert b"tech_user:" not in raw.split(b"meta:")[0]

        custom = request("/catalog-api/dictionaries", {
            "category": "tech_user", "code": name, "label": "Проверочная учетная запись",
        }, "POST", 201)
        custom_id = custom["id"]
        chosen = {**payload, "tech_user_id": custom_id}
        request(path, chosen, "PATCH")
        assert request(path)["tech_user_id"] == custom_id
        request("/catalog-api/dictionaries/" + custom_id, {"label": "Проверочная учетная запись 2", "sort_order": 70}, "PATCH")
        details = request("/catalog-api/tables/manual/catalog/" + name)
        assert details["tech_user"] == "Проверочная учетная запись 2"
        filters = {key: [] for key in [
            "databases", "schemas", "domains", "owners", "contains_pii", "entities",
            "processes", "data_types", "stewards", "layers", "environments", "departments",
            "statuses", "consumers",
        ]}
        filters["row_count"] = {"min": None, "max": None}
        search = {"query": name, "filters": filters, "sort": {"field": "name", "direction": "asc"},
                  "page": {"limit": 24, "offset": 0}, "include_facets": True}
        hit = request("/catalog-api/search", search, "POST")["items"][0]
        assert hit["tech_user"] == details["tech_user"]
        raw, headers = request(path + "/yaml")
        yaml = raw.decode()
        assert headers["Content-Type"].startswith("application/yaml")
        assert headers["X-DBT-Validated"] == "true" and headers["X-DBT-Version"]
        assert "tech_user:" + name in yaml and "Проверочная учетная запись 2" in yaml
        print("YAML validated by dbt", headers["X-DBT-Version"])
        raw, _ = request("/catalog-api/export", search, "POST")
        with zipfile.ZipFile(io.BytesIO(raw)) as archive:
            ns = {"s": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
            strings = ["".join(el.itertext()) for el in ET.fromstring(archive.read("xl/sharedStrings.xml"))]
            rows = ET.fromstring(archive.read("xl/worksheets/sheet1.xml")).findall("s:sheetData/s:row", ns)
            decoded = [[strings[int(c.find("s:v", ns).text)] if c.get("t") == "s" else None for c in row] for row in rows]
            column = decoded[0].index("Учетная запись airflow (tech_user)")
            assert decoded[1][column] == "Проверочная учетная запись 2"
        assert request(path, payload, "PATCH")["tech_user_id"] == custom_id
        replacement = request("/catalog-api/dictionaries", {
            "category": "tech_user", "code": name + "_other", "label": "Другая учетная запись",
        }, "POST", 201)
        replacement_id = replacement["id"]
        assert request(path, {**payload, "tech_user_id": replacement_id}, "PATCH")["tech_user_id"] == replacement_id
        request(path, chosen, "PATCH")

        request("/catalog-api/dictionaries/" + custom_id, {"is_active": False}, "PATCH")
        assert custom_id not in {p["id"] for p in request("/catalog-api/dictionaries")["tech_user"]}
        assert request(path, chosen, "PATCH")["tech_user_id"] == custom_id
        assert request(path, payload, "PATCH")["tech_user_id"] == custom_id
        assert request(path, {**payload, "tech_user_id": None}, "PATCH")["tech_user_id"] is None
        raw, _ = request("/catalog-api/export", search, "POST")
        with zipfile.ZipFile(io.BytesIO(raw)) as archive:
            strings = ["".join(el.itertext()) for el in ET.fromstring(archive.read("xl/sharedStrings.xml"))]
            rows = ET.fromstring(archive.read("xl/worksheets/sheet1.xml")).findall("s:sheetData/s:row", ns)
            header = next(c for c in rows[0] if c.get("t") == "s" and strings[int(c.find("s:v", ns).text)] == "Учетная запись airflow (tech_user)")
            address = header.get("r").rstrip("1") + "2"
            cell = next((c for c in rows[1] if c.get("r") == address), None)
            assert cell is None or cell.find("s:v", ns) is None or (cell.get("t") == "s" and strings[int(cell.find("s:v", ns).text)] == "")
        for invalid in [custom_id, payload["row_count_bucket_id"], "missing-period", "", 7, {}, False]:
            body = {**payload, "tech_user_id": invalid}
            assert request(path, body, "PATCH", 400)["message"] == "invalid_tech_user"
            assert request("/catalog-api/objects", body, "POST", 400)["message"] == "invalid_tech_user"
        print("PASS: tech_user, null/omitted compatibility, custom/inactive values, validation, details, search, Excel")
    finally:
        if object_id:
            request("/catalog-api/objects/" + object_id, method="DELETE")
            request("/catalog-api/objects/" + object_id, expected=404)
        if replacement_id:
            request("/catalog-api/dictionaries/" + replacement_id, {"is_active": False}, "PATCH")
        if custom_id:
            request("/catalog-api/dictionaries/" + custom_id, {"is_active": False}, "PATCH")
    assert before == request("/catalog-api/objects"), "Existing objects changed"
    print("PASS: existing objects unchanged; fixture soft-deleted; test accounts inactive")


if __name__ == "__main__":
    main()
