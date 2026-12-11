"""Check the criticality dictionary and catalog filters on a seeded demo catalog."""

import io
import json
import os
import uuid
import xml.etree.ElementTree as ET
import zipfile
from urllib.error import HTTPError
from urllib.request import Request

from catalog_test_session import admin_session

BASE = os.environ.get("CATALOG_TEST_URL", "http://localhost:8003")


def api(path, method="GET", body=None, base=BASE):
    req = Request(base + "/catalog-api/" + path, method=method,
                  data=json.dumps(body).encode() if body is not None else None,
                  headers={"Content-Type": "application/json"})
    with admin_session(base).open(req, timeout=30) as response:
        return json.load(response) if response.headers.get_content_type() == "application/json" else response.read()


def main():
    dictionaries = api("dictionaries")
    levels = {value["code"]: value for value in dictionaries["criticality"]}
    high, low = levels["high"], levels["low"]
    prefix = "verify_criticality_" + uuid.uuid4().hex[:12]
    paths = []
    temp = []
    try:
        systems = dictionaries["source_system"]
        if not systems:
            owner = api("dictionaries", "POST", {"code": prefix, "label": prefix, "category": "owner",
                                                 "email": "owner@example.test", "owner_type": "system"})
            temp.append(owner)
            systems = [api("dictionaries", "POST", {"code": prefix, "label": prefix,
                           "category": "source_system", "owner_id": owner["id"]})]
            temp.extend(systems)
        filters = {"databases": [], "schemas": [], "contains_pii": [], "row_count": {"min": None, "max": None}}
        def search(**selection):
            return {"query": prefix, "filters": {**filters, **selection}, "page": {"offset": 0, "limit": 24},
                    "sort": {"field": "name", "direction": "asc"}, "include_facets": True}

        for form in ("datamart", "raw"):
            payload = {key + "_id": None for key in ("steward", "owner", "environment", "department", "domain", "status")}
            payload.update(technical_name=prefix + "_" + form, contains_pii=False,
                           row_count_bucket_id=dictionaries["row_count_bucket"][0]["id"],
                           layer_id=next(v["id"] for v in dictionaries["layer"] if v["registration_form"] == form))
            if form == "raw":
                payload.update(source_system_id=systems[0]["id"], source_name="test_raw", source_schema="test_raw",
                               status_id=dictionaries["raw_status"][0]["id"])
            obj = api("objects", "POST", payload)
            path = "objects/" + obj["id"]
            paths.append(path)
            assert obj["criticality_id"] is None
            assert api(path, "PATCH", {**payload, "criticality_id": high["id"]})["criticality_id"] == high["id"]
            api(path, "PATCH", payload, os.environ.get("CATALOG_PREVIOUS_URL", BASE))
            assert api(path)["dictionaries"]["criticality"]["label"] == high["label"]
            assert api(path, "PATCH", {**payload, "criticality_id": None})["criticality_id"] is None
            try:
                api(path, "PATCH", {**payload, "criticality_id": payload["layer_id"]})
            except HTTPError as error:
                assert error.code == 400 and json.load(error)["message"] == "invalid_criticality"
            else:
                raise AssertionError("Accepted a layer as criticality")
            if form == "datamart":
                api(path, "PATCH", {**payload, "criticality_id": low["id"]})
        result = api("search", "POST", search())
        facet = result["facets"]["criticalities"]
        assert result["total"] == 2 and facet["missing_count"] == 1
        assert [(v["label"], v["count"]) for v in facet["values"]] == [(low["label"], 1)]
        for selection, total in [({"missing": ["criticalities"]}, 1), ({"criticalities": [high["label"]]}, 0),
                                 ({"criticalities": [low["label"], high["label"]]}, 1),
                                 ({"criticalities": [low["label"]], "missing": ["criticalities"]}, 2)]:
            assert api("search", "POST", search(**selection))["total"] == total
        with zipfile.ZipFile(io.BytesIO(api("export", "POST", search(criticalities=[low["label"]])))) as workbook:
            sheet = ET.fromstring(workbook.read("xl/worksheets/sheet1.xml"))
            assert len(sheet.findall(".//{*}sheetData/{*}row")) == 2
            strings = workbook.read("xl/sharedStrings.xml").decode()
            assert "Критичность" in strings and low["label"] in strings
        print("PASS: RAW, datamart, old-client PATCH, null, validation, facet counts and Excel")
    finally:
        for path in paths:
            api(path, "DELETE")
        for item in reversed(temp):
            api("dictionaries/" + item["id"], "PATCH", {"is_active": False})


if __name__ == "__main__":
    main()
