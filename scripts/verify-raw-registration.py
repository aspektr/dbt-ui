"""Check the RAW registration flow against an initialized test catalog."""

from uuid import uuid4

from catalog_test_session import admin_session
import json
import os
from urllib.error import HTTPError
from urllib.request import Request

base = os.environ.get("CATALOG_TEST_URL", "http://localhost:8003")


def request(path, method="GET", body=None):
    payload = json.dumps(body).encode() if body is not None else None
    req = Request(base + "/catalog-api/" + path, method=method, data=payload,
                  headers={"Content-Type": "application/json"})
    with admin_session(base).open(req, timeout=70) as response:
        if response.headers.get_content_type() == "application/yaml":
            assert response.headers["X-DBT-Validated"] == "true"
            return response.read().decode()
        return json.load(response)


def main():
    dictionaries = request("dictionaries")
    suffix = uuid4().hex[:12]
    owner = system = obj = None
    try:
        owner = request("dictionaries", "POST", {
            "category": "owner", "owner_type": "system", "code": suffix, "label": suffix, "email": "owner@example.test"})
        source = {"category": "source_system", "code": "crm_" + suffix, "label": suffix}
        try:
            request("dictionaries", "POST", source)
        except HTTPError as error:
            assert error.code == 400
        else:
            raise AssertionError("Source system accepted without an owner")
        system = request("dictionaries", "POST", {
            "category": "source_system", "code": "crm_" + suffix, "label": suffix, "owner_id": owner["id"]})
        data = {key + "_id": None for key in (
            "steward", "owner", "domain", "environment", "department", "row_count_bucket")}
        data.update(technical_name="orders_" + suffix, contains_pii=False,
                    layer_id=next(v["id"] for v in dictionaries["layer"] if v["registration_form"] == "raw"),
                    status_id=dictionaries["raw_status"][0]["id"], source_system_id=system["id"],
                    source_name=system["code"], source_schema="raw_crm",
                    source_object="public.orders", load_mode="incremental")
        obj = request("objects", "POST", data)
        path = "objects/" + obj["id"]
        assert obj["dictionaries"]["owner"]["id"] == owner["id"]
        yaml = request(path + "/yaml")
        assert "\nsources:" in yaml and "\nmodels:" not in yaml and "schema: raw_crm" in yaml
        try:
            request(path, "PATCH", {**data, "status_id": dictionaries["status"][0]["id"]})
        except HTTPError as error:
            assert error.code == 400
        else:
            raise AssertionError("RAW accepted a datamart status")
        try:
            request("dictionaries/" + system["id"], "PATCH", {"owner_id": None})
        except HTTPError as error:
            assert error.code == 400
        else:
            raise AssertionError("Source system owner could be cleared")
        saved = request(path)
        assert saved["status_id"] == data["status_id"] and saved["dictionaries"]["owner"]["id"] == owner["id"]
    finally:
        if obj:
            request("objects/" + obj["id"], "DELETE")
        for item in (system, owner):
            if item:
                request("dictionaries/" + item["id"], "PATCH", {"is_active": False})
    print("PASS: RAW registration, inherited owner, separate statuses, validated source YAML")


if __name__ == "__main__":
    main()
