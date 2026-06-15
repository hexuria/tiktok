#!/usr/bin/env python3
import json
import os
import time
import urllib.error
import urllib.request

BASE = "http://localhost:3000"
PWD = os.environ.get("TIKTOK_TEST_PASSWORD") or open("/tmp/.tiktok_pwd").read().strip()
OID = "3fdc607a-aad1-412f-a1b2-e2c641f0fee5"


def req(method, path, body=None, token=None):
    url = f"{BASE}{path}"
    headers = {"content-type": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    data = json.dumps(body).encode() if body is not None else None
    r = urllib.request.Request(url, data=data, method=method, headers=headers)
    try:
        with urllib.request.urlopen(r) as resp:
            return resp.status, resp.read().decode()
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode()


# 1. login
print("== login ==")
code, body = req("POST", "/api/v1/auth/login", {"email": "alice@example.com", "password": PWD})
print(code, body[:160])
assert code == 200, body
token = json.loads(body)["access_token"]


# 2. /me with token
print("\n== /me (with token) ==")
code, body = req("GET", "/api/v1/me", token=token)
print(code, body[:160])
assert code == 200
me = json.loads(body)
assert me["user"]["email"] == "alice@example.com"


# 2b. /me/organizations (memberships are on a separate endpoint)
print("\n== /me/organizations ==")
code, body = req("GET", "/api/v1/me/organizations", token=token)
print(code, body[:160])
assert code == 200
me_orgs = json.loads(body)["items"]
# Acme Ltd should be in there (or not, depending on membership state — just
# assert the endpoint works)
assert isinstance(me_orgs, list)


# 3. /me without token -> 401
print("\n== /me (no token) ==")
code, body = req("GET", "/api/v1/me")
print(code, body)
assert code == 401


# 4. list orgs
print("\n== list orgs ==")
code, body = req("GET", "/api/v1/organizations", token=token)
print(code, body[:160])
assert code == 200
orgs = json.loads(body)["items"]
assert any(o["id"] == OID for o in orgs), f"Acme Ltd not in {orgs}"


# 5. get the org
print("\n== get org ==")
code, body = req("GET", f"/api/v1/organizations/{OID}", token=token)
print(code, body[:160])
assert code == 200
org = json.loads(body)["organization"]
assert org["id"] == OID


# 6. patch org
print("\n== patch org ==")
code, body = req("PATCH", f"/api/v1/organizations/{OID}", {"name": org["name"]}, token=token)
print(code, body[:160])
assert code == 200


# 7. create org with duplicate slug -> 409
print("\n== duplicate slug ==")
code, body = req("POST", "/api/v1/organizations", {
    "name": "Acme Duplicate",
    "slug": org["slug"],
    "timezone": "UTC",
}, token=token)
print(code, body)
assert code == 409


# 8. create org with bad slug chars -> 400
print("\n== bad slug chars ==")
code, body = req("POST", "/api/v1/organizations", {
    "name": "Bad Slug",
    "slug": "has spaces and !",
    "timezone": "UTC",
}, token=token)
print(code, body)
assert code == 400


# 9. create then PATCH (org DELETE isn't implemented; soft delete is via status)
suffix = str(int(time.time()))[-6:]
print(f"\n== create + patch fresh org (suffix {suffix}) ==")
code, body = req("POST", "/api/v1/organizations", {
    "name": f"Temp Org {suffix}",
    "slug": f"temp-org-{suffix}",
    "timezone": "UTC",
}, token=token)
print(f"create: {code} {body[:120]}")
assert code in (200, 201), body
new_oid = json.loads(body)["organization"]["id"]
code, body = req("PATCH", f"/api/v1/organizations/{new_oid}", {
    "name": f"Temp Org (renamed) {suffix}",
}, token=token)
print(f"patch: {code} {body[:120]}")
assert code == 200


# 10. DELETE on org -> 405 (no handler) or similar
print("\n== delete org (no handler) ==")
code, body = req("DELETE", f"/api/v1/organizations/{new_oid}", token=token)
print(code, body[:120])
assert code in (405, 404)  # not implemented

# Verify the org still exists
code, body = req("GET", f"/api/v1/organizations/{new_oid}", token=token)
assert code == 200


print("\n*** ALL API TESTS PASSED ***")
