"""Check public reads, protected writes, and the local administrator session."""
import json
import os
import urllib.error
import urllib.parse
import urllib.request

from catalog_test_session import admin_session

BASE = os.environ.get("CATALOG_TEST_URL", "http://localhost:8003").rstrip("/")
ORIGIN = urllib.parse.urlsplit(BASE)
ORIGIN = f"{ORIGIN.scheme}://{ORIGIN.netloc}"


def check(session, method, path, status, body=None, origin=ORIGIN):
    req = urllib.request.Request(BASE + path, method=method,
                                 headers={"Origin": origin, "Content-Type": "application/json"},
                                 data=json.dumps(body).encode() if body is not None else None)
    try:
        response = session.open(req, timeout=60)
    except urllib.error.HTTPError as error:
        response = error
    with response:
        assert response.status == status, (method, path, response.status, status)
        return response.read()


def main():
    guest = urllib.request.build_opener()
    check(guest, "GET", "/catalog-api/summary", 200)
    check(guest, "POST", "/catalog-api/export", 401, {})
    for method, path in [
        ("POST", "objects"), ("PATCH", "objects/missing"), ("DELETE", "objects/missing"),
        ("POST", "dictionaries"), ("PATCH", "dictionaries/missing"),
        ("POST", "consumers"), ("PATCH", "consumers/missing"), ("PATCH", "links/dashboard"),
    ]:
        check(guest, method, "/catalog-api/" + path, 401, {})

    admin = admin_session(BASE)
    check(admin, "PATCH", "/catalog-api/objects/missing", 403, {}, "https://other.example")
    # An authenticated request reaches export validation even with an empty body.
    check(admin, "POST", "/catalog-api/export", 400, {})
    check(admin, "POST", "/auth/logout", 200)
    check(admin, "POST", "/catalog-api/export", 401, {})
    print("PASS: public browsing, protected export and writes, CSRF, local login and logout")


if __name__ == "__main__":
    main()
