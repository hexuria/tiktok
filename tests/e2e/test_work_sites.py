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


# 1. List work sites (precondition)
print("== list work sites ==")
code, body = req("GET", f"/api/v1/organizations/{OID}/work-sites", token=token)
print(code, body[:200])
assert code == 200


# 2. Create
print(f"\n== create work site (suffix {suffix}) ==")
code, body = req("POST", f"/api/v1/organizations/{OID}/work-sites", {
    "name": f"Test Office {suffix}",
    "address": f"{suffix} Test Lane",
    "center_lat": 31.2304,
    "center_lng": 121.4737,
    "radius_m": 100,
    "status": "active",
}, token=token)
print(code, body[:200])
assert code in (200, 201), body
ws = json.loads(body)["work_site"] if "work_site" in json.loads(body) else json.loads(body)
ws_id = ws["id"]


# 3. Get
print("\n== get work site ==")
code, body = req("GET", f"/api/v1/organizations/{OID}/work-sites/{ws_id}", token=token)
print(code, body[:200])
assert code == 200
assert json.loads(body)["work_site"]["id"] == ws_id


# 4. Patch
print("\n== patch work site ==")
code, body = req("PATCH", f"/api/v1/organizations/{OID}/work-sites/{ws_id}", {
    "name": f"Test Office (renamed) {suffix}",
    "radius_m": 150,
}, token=token)
print(code, body[:200])
assert code == 200
parsed = json.loads(body)
patched = parsed.get("work_site") or parsed
assert patched["radius_m"] == 150


# 5. List now contains the new one
print("\n== list contains new one ==")
code, body = req("GET", f"/api/v1/organizations/{OID}/work-sites", token=token)
print(code, body[:200])
assert code == 200
ids = [w["id"] for w in json.loads(body)["items"]]
assert ws_id in ids


# 6. Delete (soft-delete: marks status=inactive)
print("\n== delete work site ==")
code, body = req("DELETE", f"/api/v1/organizations/{OID}/work-sites/{ws_id}", token=token)
print(code, body)
assert code in (200, 204)


# 7. Get after delete -> still 200 but status=inactive (soft delete)
print("\n== get after delete (soft) ==")
code, body = req("GET", f"/api/v1/organizations/{OID}/work-sites/{ws_id}", token=token)
print(code, body[:200])
assert code == 200
assert json.loads(body)["work_site"]["status"] == "inactive"


# 8. Invalid coords -> 400
print("\n== invalid coords ==")
code, body = req("POST", f"/api/v1/organizations/{OID}/work-sites", {
    "name": "Bad Coords",
    "center_lat": 999.0,  # out of range
    "center_lng": 0.0,
    "radius_m": 100,
}, token=token)
print(code, body)
assert code == 400


# 9. Negative radius -> 400
print("\n== negative radius ==")
code, body = req("POST", f"/api/v1/organizations/{OID}/work-sites", {
    "name": "Bad Radius",
    "center_lat": 31.0,
    "center_lng": 121.0,
    "radius_m": -5,
}, token=token)
print(code, body)
assert code == 400


print("\n*** ALL WORK-SITE TESTS PASSED ***")
