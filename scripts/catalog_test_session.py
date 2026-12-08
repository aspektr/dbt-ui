import http.cookiejar
import os
import urllib.parse
import urllib.request
from functools import lru_cache


@lru_cache
def admin_session(base):
    session = urllib.request.build_opener(
        urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    url = urllib.parse.urlsplit(base)
    session.addheaders = [("Origin", f"{url.scheme}://{url.netloc}")]
    form = urllib.parse.urlencode({"password": os.environ["LOCAL_ADMIN_PASSWORD"]})
    with session.open(base + "/auth/admin", form.encode(), timeout=30) as response:
        if urllib.parse.urlsplit(response.url).path.endswith("/login"):
            raise RuntimeError("Local admin login failed")
    return session
