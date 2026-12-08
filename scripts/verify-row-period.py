"""API integration check: creates one fixture, soft-deletes it, disables its test period."""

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
    periods = dictionaries["row_count_period"]
    assert {"day", "week", "month", "quarter", "year"} <= {p["code"] for p in periods}
    name = "verify_row_period_" + uuid.uuid4().hex[:12]
    payload = {
        "name": name, "technical_name": name, "description": "Period integration test",
        **{key + "_id": None for key in [
            "row_count_bucket", "steward", "owner", "environment",
            "department", "domain", "status",
        ]},
        "layer_id": next(v["id"] for v in dictionaries["layer"] if v["registration_form"] == "datamart"),
        "contains_pii": False, "contains_confidential_data": False,
        "entity_ids": [], "process_ids": [], "consumers": [], "model_tests": [], "columns": [],
    }
    payload["row_count_bucket_id"] = dictionaries["row_count_bucket"][0]["id"]
    object_id = custom_id = None
    try:
        obj = request("/catalog-api/objects", payload, "POST", 201)
        object_id = obj["id"]
        path = "/catalog-api/objects/" + object_id
        assert obj["row_count_period_id"] is None
        for period in periods:
            if period["code"] not in {"day", "week", "month", "quarter", "year"}:
                continue
            obj = request(path, {**payload, "row_count_period_id": period["id"]}, "PATCH")
            assert obj["dictionaries"]["row_count_period"]["code"] == period["code"]
            assert request(path)["row_count_period_id"] == period["id"]
        saved = obj["row_count_period_id"]
        assert request(path, payload, "PATCH")["row_count_period_id"] == saved
        assert request(path, {**payload, "row_count_period_id": None}, "PATCH")["row_count_period_id"] is None
        raw, _ = request(path + "/yaml")
        assert b"row_count_period: null" in raw
        assert b"row_count_period:" not in raw.split(b"meta:")[0]

        custom = request("/catalog-api/dictionaries", {
            "category": "row_count_period", "code": name, "label": "Проверочный период",
        }, "POST", 201)
        custom_id = custom["id"]
        chosen = {**payload, "row_count_period_id": custom_id}
        request(path, chosen, "PATCH")
        request("/catalog-api/dictionaries/" + custom_id, {"label": "Проверочный период 2", "sort_order": 70}, "PATCH")
        details = request("/catalog-api/tables/manual/catalog/" + name)
        assert details["row_count_period"] == "Проверочный период 2"
        filters = {key: [] for key in [
            "databases", "schemas", "domains", "owners", "contains_pii", "entities",
            "processes", "data_types", "stewards", "layers", "environments", "departments",
            "statuses", "consumers",
        ]}
        filters["row_count"] = {"min": None, "max": None}
        search = {"query": name, "filters": filters, "sort": {"field": "name", "direction": "asc"},
                  "page": {"limit": 24, "offset": 0}, "include_facets": True}
        hit = request("/catalog-api/search", search, "POST")["items"][0]
        assert hit["row_count_period"] == details["row_count_period"]
        raw, headers = request(path + "/yaml")
        yaml = raw.decode()
        assert headers["Content-Type"].startswith("application/yaml")
        assert headers["X-DBT-Validated"] == "true" and headers["X-DBT-Version"]
        assert "row_count_period:" + name in yaml and "Проверочный период 2" in yaml
        print("YAML validated by dbt", headers["X-DBT-Version"])
        raw, _ = request("/catalog-api/export", search, "POST")
        with zipfile.ZipFile(io.BytesIO(raw)) as archive:
            ns = {"s": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
            strings = ["".join(el.itertext()) for el in ET.fromstring(archive.read("xl/sharedStrings.xml"))]
            rows = ET.fromstring(archive.read("xl/worksheets/sheet1.xml")).findall("s:sheetData/s:row", ns)
            decoded = [[strings[int(c.find("s:v", ns).text)] if c.get("t") == "s" else None for c in row] for row in rows]
            column = decoded[0].index("Период поступления")
            assert decoded[1][column] == "Проверочный период 2"

        request("/catalog-api/dictionaries/" + custom_id, {"is_active": False}, "PATCH")
        assert custom_id not in {p["id"] for p in request("/catalog-api/dictionaries")["row_count_period"]}
        assert request(path, chosen, "PATCH")["row_count_period_id"] == custom_id
        assert request(path, payload, "PATCH")["row_count_period_id"] == custom_id
        request(path, {**payload, "row_count_period_id": None}, "PATCH")
        for invalid in [custom_id, payload["row_count_bucket_id"], "missing-period", "", 7, {}, False]:
            body = {**payload, "row_count_period_id": invalid}
            assert request(path, body, "PATCH", 400)["message"] == "invalid_row_count_period"
            assert request("/catalog-api/objects", body, "POST", 400)["message"] == "invalid_row_count_period"
        print("PASS: periods, null/omitted compatibility, custom/inactive values, validation, details, search, Excel")
    finally:
        if object_id:
            request("/catalog-api/objects/" + object_id, method="DELETE")
            request("/catalog-api/objects/" + object_id, expected=404)
        if custom_id:
            request("/catalog-api/dictionaries/" + custom_id, {"is_active": False}, "PATCH")
    assert before == request("/catalog-api/objects"), "Existing objects changed"
    print("PASS: existing objects unchanged; fixture soft-deleted; test period inactive")


if __name__ == "__main__":
    main()
