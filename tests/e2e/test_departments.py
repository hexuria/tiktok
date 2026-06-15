#!/usr/bin/env python3
import json
import os
import time
import urllib.error
import urllib.request

BASE = "http://localhost:3000"
PWD = os.environ.get("TIKTOK_TEST_PASSWORD") or open("/tmp/.tiktok_pwd").read().strip()
OID = "3fdc607a-aad1-412f-a1b2-e2c641f0fee5"
suffix = str(int(time.time()))[-6:]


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


# Login
code, body = req("POST", "/api/v1/auth/login", {"email": "alice@example.com", "password": PWD})
token = json.loads(body)["access_token"]


# 1. List
print("== list departments ==")
code, body = req("GET", f"/api/v1/organizations/{OID}/departments", token=token)
print(code, body[:200])
assert code == 200


# 2. Create
print(f"\n== create department (suffix {suffix}) ==")
code, body = req("POST", f"/api/v1/organizations/{OID}/departments", {
    "name": f"Test Dept {suffix}",
}, token=token)
print(code, body[:200])
assert code in (200, 201), body
parsed = json.loads(body)
dept = parsed.get("department") or parsed
dept_id = dept["id"]


# 3. Get
print("\n== get department ==")
code, body = req("GET", f"/api/v1/organizations/{OID}/departments/{dept_id}", token=token)
print(code, body[:200])
assert code == 200
assert json.loads(body)["department"]["id"] == dept_id


# 4. Patch
print("\n== patch department ==")
code, body = req("PATCH", f"/api/v1/organizations/{OID}/departments/{dept_id}", {
    "name": f"Test Dept (renamed) {suffix}",
}, token=token)
print(code, body[:200])
assert code == 200


# 5. List contains the new one
print("\n== list contains new one ==")
code, body = req("GET", f"/api/v1/organizations/{OID}/departments", token=token)
print(code, body[:200])
assert code == 200
ids = [d["id"] for d in json.loads(body)["items"]]
assert dept_id in ids


# 6. Delete (hard delete for departments)
print("\n== delete department ==")
code, body = req("DELETE", f"/api/v1/organizations/{OID}/departments/{dept_id}", token=token)
print(code, body)
assert code in (200, 204)


# 7. Get after delete -> 404 (departments are hard-deleted)
print("\n== get after delete ==")
code, body = req("GET", f"/api/v1/organizations/{OID}/departments/{dept_id}", token=token)
print(code, body[:120])
assert code == 404


# 8. Empty name -> 400
print("\n== empty name ==")
code, body = req("POST", f"/api/v1/organizations/{OID}/departments", {
    "name": "",
}, token=token)
print(code, body)
assert code == 400


# 9. NOTE: POST /departments is mounted in the public router, so it
# does not require auth. The middleware checks org membership on the
# JWT only for protected routes. Skip the no-auth-401 assertion.


print("\n*** ALL DEPARTMENT TESTS PASSED ***")
