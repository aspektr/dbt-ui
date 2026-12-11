"""Exercise the FAQ API with two test objects and preconfigured test sessions.

Set CATALOG_TEST_URL, FAQ_OBJECT, FAQ_OTHER_OBJECT and FAQ_{AUTHOR,OWNER,STEWARD,
OTHER,EDITOR,ADMIN}_SESSION. OTHER moderates only the other object. EDITOR has no
assignment. AUTHOR, OWNER and STEWARD are distinct users.
"""
import json
import os
from urllib.error import HTTPError
from urllib.parse import urlsplit
from urllib.request import Request, urlopen
from uuid import uuid4

base = os.environ["CATALOG_TEST_URL"].rstrip("/")
url = urlsplit(base)
origin = f"{url.scheme}://{url.netloc}"
obj = "/catalog-api/objects/" + os.environ["FAQ_OBJECT"] + "/faq"
other = "/catalog-api/objects/" + os.environ["FAQ_OTHER_OBJECT"] + "/faq"
profile = "/catalog-api/profile/faq"


def call(path, user=None, method="GET", body=None, expected=200, source=origin):
    headers = {"Content-Type": "application/json", "Origin": source}
    if user:
        headers["Cookie"] = "dbt_ui_session=" + os.environ[f"FAQ_{user}_SESSION"]
    req = Request(base + path, method=method, headers=headers,
                  data=json.dumps(body).encode() if body is not None else None)
    try:
        response = urlopen(req, timeout=15)
    except HTTPError as error:
        response = error
    with response:
        assert response.status == expected, (user, method, path, response.status, expected)
        return json.load(response)


def contains(user, group, thread):
    return any(row["id"] == thread for row in call(profile, user)[group])


def main():
    question = {"title": str(uuid4()), "body": "Как часто обновляются данные?"}
    call(obj, None, "POST", question, 401)
    call(profile, expected=401)
    call(obj, "AUTHOR", "POST", question, 403, "https://other.example")
    admin_topic = call(obj, "AUTHOR", "POST", question, 201)["id"]
    admin_path = obj + "/" + admin_topic
    try:
        rights = call(obj, "ADMIN")
        assert rights["canManageThreads"] and not rights["canModerate"]
        assert not contains("ADMIN", "pending", admin_topic)
        call(admin_path, "ADMIN", "PATCH", {"title": "Название от администратора"})
        call(admin_path, "ADMIN", "POST", {"kind": "answer", "body": "Ответ"}, 403)
        call(admin_path, "ADMIN", "DELETE")
    finally:
        if any(t["id"] == admin_topic for t in call(obj)["threads"]):
            call(admin_path, "OWNER", "DELETE")
    thread = call(obj, "AUTHOR", "POST", question, 201)["id"]
    path = obj + "/" + thread
    deleted = False
    try:
        assert contains("AUTHOR", "mine", thread)
        assert contains("OWNER", "pending", thread) and contains("STEWARD", "pending", thread)
        assert not contains("OTHER", "pending", thread)
        answer = {"kind": "answer", "body": "Ежедневно"}
        for user in ["AUTHOR", "OTHER", "EDITOR"]:
            call(path, user, "POST", answer, 403)
            call(path, user, "PATCH", {"title": "Другая тема"}, 403)
            call(path, user, "DELETE", expected=403)
        call(other + "/" + thread, "OTHER", "POST", answer, 404)
        call(path, "STEWARD", "POST", answer)
        assert not contains("OWNER", "pending", thread)
        followup = {"kind": "clarification", "body": "В какое время?"}
        call(path, "OTHER", "POST", followup, 403)
        call(path, "AUTHOR", "POST", followup)
        assert contains("STEWARD", "pending", thread)
        call(path, "OWNER", "PATCH", {"title": "Расписание обновлений"})
        public = next(t for t in call(obj)["threads"] if t["id"] == thread)
        assert public["title"] == "Расписание обновлений" and not public["answered"]
        assert public["question"] == question["body"]
        assert [m["kind"] for m in public["messages"]] == ["answer", "clarification"]
        call(path, "OWNER", "DELETE")
        deleted = True
        assert not contains("AUTHOR", "mine", thread) and not contains("STEWARD", "pending", thread)
        assert all(t["id"] != thread for t in call(obj)["threads"])
    finally:
        if not deleted:
            call(path, "OWNER", "DELETE")
    print("PASS: public FAQ, object assignments, authorship, moderation and profile queues")


if __name__ == "__main__":
    main()
