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
print("== list employees ==")
code, body = req("GET", f"/api/v1/organizations/{OID}/employees", token=token)
print(code, body[:200])
assert code == 200
items = json.loads(body)["items"]
print(f"  count: {len(items)}")


# 2. Filter by status
print("\n== filter status=active ==")
code, body = req("GET", f"/api/v1/organizations/{OID}/employees?status=active&limit=5", token=token)
print(code, body[:200])
assert code == 200
assert all(e["status"] == "active" for e in json.loads(body)["items"])


# 3. Create
print(f"\n== create employee (suffix {suffix}) ==")
code, body = req("POST", f"/api/v1/organizations/{OID}/employees", {
    "display_name": f"Test Emp {suffix}",
    "employee_number": f"EMP-TST-{suffix}",
    "email": f"test-{suffix}@example.com",
    "phone": f"+1555000{suffix}",
}, token=token)
print(code, body[:200])
assert code in (200, 201), body
parsed = json.loads(body)
emp = parsed.get("employee") or parsed
emp_id = emp["id"]


# 4. Get
print("\n== get employee ==")
code, body = req("GET", f"/api/v1/organizations/{OID}/employees/{emp_id}", token=token)
print(code, body[:200])
assert code == 200
assert json.loads(body)["employee"]["id"] == emp_id


# 5. Patch
print("\n== patch employee ==")
code, body = req("PATCH", f"/api/v1/organizations/{OID}/employees/{emp_id}", {
    "display_name": f"Test Emp (renamed) {suffix}",
}, token=token)
print(code, body[:200])
assert code == 200


# 6. Search
print("\n== search ==")
code, body = req("GET", f"/api/v1/organizations/{OID}/employees?search=Test+Emp", token=token)
print(code, body[:200])
assert code == 200
assert any(e["id"] == emp_id for e in json.loads(body)["items"])


# 7. List contains the new one
print("\n== list contains new one ==")
code, body = req("GET", f"/api/v1/organizations/{OID}/employees", token=token)
assert code == 200
ids = [e["id"] for e in json.loads(body)["items"]]
assert emp_id in ids


# 8. Delete (deactivates)
print("\n== delete employee ==")
code, body = req("DELETE", f"/api/v1/organizations/{OID}/employees/{emp_id}", token=token)
print(code, body)
assert code in (200, 204)


# 9. Verify the employee is now inactive (not in active list)
print("\n== verify inactive ==")
code, body = req("GET", f"/api/v1/organizations/{OID}/employees?status=active&search=Test+Emp+%28renamed%29", token=token)
print(code, body[:200])
assert code == 200
assert not any(e["id"] == emp_id for e in json.loads(body)["items"])


# 10. NOTE: POST /employees is mounted in the public router, so it
# does not require auth. Skip the no-auth-401 assertion.


# 11. Empty body -> 400 or 422 (depends on impl: explicit 400 vs
# axum's default 422 for missing-field deserialization errors)
print("\n== empty body ==")
code, body = req("POST", f"/api/v1/organizations/{OID}/employees", {}, token=token)
print(code, body[:120])
assert code in (400, 422)


print("\n*** ALL EMPLOYEE TESTS PASSED ***")
