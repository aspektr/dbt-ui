"""Integration check; soft-deletes fixture, disables custom dictionary value."""
import copy
import importlib.util
import io
import uuid
import zipfile
import xml.etree.ElementTree as ET
from pathlib import Path

spec = importlib.util.spec_from_file_location("verify_api", Path(__file__).with_name("verify-tech-user.py"))
api = importlib.util.module_from_spec(spec)
spec.loader.exec_module(api)
request = api.request


def main():
    before = request("/catalog-api/objects")
    dictionaries = request("/catalog-api/dictionaries")
    expected = [
        ("PK", "Primary Key"), ("PK2", "Primary Key Part 2"),
        ("PK3", "Primary Key Part 3"), ("BK", "Business Key"),
        ("BK2", "Business Key Part 2"), ("BK3", "Business Key Part 3"),
        ("FK", "Foreign Key"), ("Dim", "Dimension"), ("Fct", "Fact"),
    ]
    values = dictionaries["column_type"]
    assert [(v["code"], v["label"]) for v in values[:9]] == expected
    assert len({v["code"] for v in values}) == len(values)
    name = "verify_column_type_" + uuid.uuid4().hex[:12]
    payload = {
        "name": name, "technical_name": name, "description": "Column type integration test",
        **{key + "_id": None for key in [
            "row_count_bucket", "steward", "owner", "environment",
            "department", "domain", "status",
        ]},
        "layer_id": next(v["id"] for v in dictionaries["layer"] if v["registration_form"] == "datamart"),
        "contains_pii": False, "contains_confidential_data": False,
        "entity_ids": [], "process_ids": [], "consumers": [], "model_tests": [],
        "columns": [{"name": "id", "description": "", "data_type_id": None,
                     "nullable": True, "contains_pii": False, "tests": []}],
    }
    object_id = custom_id = None
    try:
        obj = request("/catalog-api/objects", payload, "POST", 201)
        object_id = obj["id"]
        path = "/catalog-api/objects/" + object_id
        assert obj["columns"][0]["column_type_id"] is None
        raw, _ = request(path + "/yaml")
        assert "column_type:" not in raw.decode()
        for value in values[:9]:
            obj["columns"][0]["column_type_id"] = value["id"]
            obj = request(path, obj, "PATCH")
            assert obj["columns"][0]["column_type"]["code"] == value["code"]
        indicator = next(value for value in values if value["code"] == "KI")
        obj["columns"][0]["column_type_id"] = indicator["id"]
        request(path, obj, "PATCH", 400)
        obj["columns"][0]["key_indicator_name"] = "  Выручка  "
        obj = request(path, obj, "PATCH")
        assert obj["columns"][0]["key_indicator_name"] == "Выручка"
        del obj["columns"][0]["key_indicator_name"]
        obj = request(path, obj, "PATCH")
        assert obj["columns"][0]["key_indicator_name"] == "Выручка"
        obj["columns"][0]["column_type_id"] = values[0]["id"]
        obj = request(path, obj, "PATCH")
        obj = request(path)
        assert obj["columns"][0]["key_indicator_name"] is None
        assert obj["columns"][0]["column_type"]["code"] == "PK"
        raw, headers = request(path + "/yaml")
        assert headers["Content-Type"].startswith("application/yaml")
        assert headers["X-DBT-Validated"] == "true" and headers["X-DBT-Version"]
        assert "column_type: PK" in raw.decode() and "pii: false" in raw.decode()
        print("YAML validated by dbt", headers["X-DBT-Version"])
        details = request("/catalog-api/tables/manual/catalog/" + name)
        assert details["columns"][0]["column_type"] == {"code": "PK", "label": "Primary Key"}
        filters = {key: [] for key in [
            "databases", "schemas", "domains", "owners", "contains_pii", "entities",
            "processes", "data_types", "stewards", "layers", "environments", "departments",
            "statuses", "consumers",
        ]}
        filters["row_count"] = {"min": None, "max": None}
        search = {"query": name, "filters": filters, "sort": {"field": "name", "direction": "asc"},
                  "page": {"limit": 24, "offset": 0}, "include_facets": True}
        raw, _ = request("/catalog-api/export", search, "POST")
        with zipfile.ZipFile(io.BytesIO(raw)) as archive:
            ns = {"s": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
            strings = ["".join(el.itertext()) for el in ET.fromstring(archive.read("xl/sharedStrings.xml"))]
            rows = ET.fromstring(archive.read("xl/worksheets/sheet2.xml")).findall("s:sheetData/s:row", ns)
            decoded = [[strings[int(c.find("s:v", ns).text)] if c.get("t") == "s" else None for c in row] for row in rows]
            assert decoded[1][decoded[0].index("Тип колонки")] == "PK — Primary Key"

        custom = request("/catalog-api/dictionaries", {
            "category": "column_type", "code": name, "label": "Test column type",
        }, "POST", 201)
        custom_id = custom["id"]
        obj["columns"][0]["column_type_id"] = custom_id
        obj = request(path, obj, "PATCH")
        request("/catalog-api/dictionaries/" + custom_id, {"is_active": False}, "PATCH")
        assert custom_id not in {v["id"] for v in request("/catalog-api/dictionaries")["column_type"]}
        obj = request(path, obj, "PATCH")
        assert obj["columns"][0]["column_type_id"] == custom_id
        legacy = copy.deepcopy(obj)
        del legacy["columns"][0]["column_type_id"]
        obj = request(path, legacy, "PATCH")
        assert obj["columns"][0]["column_type_id"] == custom_id
        obj["columns"][0]["column_type_id"] = None
        obj = request(path, obj, "PATCH")
        assert obj["columns"][0]["column_type"] is None
        raw, _ = request(path + "/yaml")
        assert "column_type:" not in raw.decode()
        saved = request(path)
        for invalid in [custom_id, dictionaries["data_type"][0]["id"], "missing", "", 7, {}, False]:
            bad = copy.deepcopy(obj)
            bad["columns"][0]["column_type_id"] = invalid
            assert request(path, bad, "PATCH", 400)["message"] == "invalid_column_type"
            bad["technical_name"] = name + "_bad"
            assert request("/catalog-api/objects", bad, "POST", 400)["message"] == "invalid_column_type"
            assert request(path) == saved, "Failed update changed object"
        print("PASS: seeds, create/change/clear, omitted field, inactive values, validation, details, Excel")
    finally:
        if object_id:
            request("/catalog-api/objects/" + object_id, method="DELETE")
            request("/catalog-api/objects/" + object_id, expected=404)
        if custom_id:
            request("/catalog-api/dictionaries/" + custom_id, {"is_active": False}, "PATCH")
    assert before == request("/catalog-api/objects"), "Existing objects changed"
    print("PASS: existing objects unchanged; fixture soft-deleted; custom type inactive")


if __name__ == "__main__":
    main()
