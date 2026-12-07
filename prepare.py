import json
import os
import sys
import time
import urllib.parse

import requests


BASE_URL = "http://onyx-duckdb-profiler-mcp:8000/api/v1/catalog"
OUT_PATH = os.path.join(os.path.dirname(__file__), "data", "catalog-snapshot.json")


def _req(method: str, path: str, *, json_body=None):
    url = f"{BASE_URL}{path}"
    r = requests.request(
        method,
        url,
        json=json_body,
        timeout=60,
    )
    r.raise_for_status()
    return r.json()


def fetch_all_hits():
    hits = []
    offset = 0
    # API rejects very large limits; 100 is accepted.
    limit = 100

    while True:
        body = {
            "query": "",
            "filters": {
                "databases": [],
                "schemas": [],
                "domains": [],
                "owners": [],
                "table_types": [],
                "profile_statuses": [],
                "contains_pii": [],
                "pii_classifications": [],
                "entities": [],
                "processes": [],
                "semantic_types": [],
                "data_types": [],
                "row_count": {"min": None, "max": None},
            },
            "sort": {"field": "name", "direction": "asc"},
            "page": {"limit": limit, "offset": offset},
            "include_facets": False,
        }
        res = _req("POST", "/search", json_body=body)
        items = res.get("items") or []
        total = int(res.get("total") or 0)

        hits.extend(items)
        offset += len(items)

        if offset >= total or not items:
            break

    return hits


def fetch_table_details(hit):
    db = hit["database"]
    schema = hit["schema"]
    name = hit["name"]
    encoded = "/".join(
        urllib.parse.quote(seg, safe="") for seg in [db, schema, name]
    )
    return _req("GET", f"/tables/{encoded}")


def main():
    started = time.time()
    os.makedirs(os.path.dirname(OUT_PATH), exist_ok=True)

    summary = _req("GET", "/summary")
    hits = fetch_all_hits()

    tables = {}
    for i, hit in enumerate(hits, start=1):
        qn = hit.get("qualified_name") or f"{hit['database']}.{hit['schema']}.{hit['name']}"
        tables[qn] = fetch_table_details(hit)
        if i % 10 == 0 or i == len(hits):
            print(f"Fetched {i}/{len(hits)} tables", file=sys.stderr)

    snapshot = {
        "generated_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "summary": summary,
        "hits": hits,
        "tables": tables,
    }

    with open(OUT_PATH, "w", encoding="utf-8") as f:
        json.dump(snapshot, f, ensure_ascii=False)

    print(
        f"Wrote snapshot: {OUT_PATH} ({len(hits)} tables) in {time.time() - started:.1f}s",
        file=sys.stderr,
    )


if __name__ == "__main__":
    main()
