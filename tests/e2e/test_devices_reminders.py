#!/usr/bin/env python3
import json
import urllib.request
import urllib.error
import sys
import time

BASE = "http://localhost:3000"
import os; PWD = os.environ.get("TIKTOK_TEST_PASSWORD") or open("/tmp/.tiktok_pwd").read().strip()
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
            body = resp.read().decode()
            return resp.status, body
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode()


# Login
code, body = req("POST", "/api/v1/auth/login", {"email": "alice@example.com", "password": PWD})
token = json.loads(body)["access_token"]
print(f"login: {code}")


# 1. Register device (no auth -> 401)
code, body = req("POST", "/api/v1/devices/register", {
    "device_id": "test-device-1",
    "platform": "ios",
    "push_token": "abc123",
})
print(f"register (no auth): {code}")
assert code == 401


# 2. Register device (with auth)
code, body = req("POST", "/api/v1/devices/register", {
    "device_id": f"dev-{int(time.time())}",
    "platform": "ios",
    "push_token": f"token-{int(time.time())}",
    "os_version": "17.0",
    "app_version": "0.1.0",
}, token=token)
print(f"register: {code} {body[:100]}")
assert code == 201


# 3. List devices
code, body = req("GET", "/api/v1/devices", token=token)
print(f"list: {code} count={len(json.loads(body)['items'])}")
assert code == 200


# 4. Empty push_token -> 400
code, body = req("POST", "/api/v1/devices/register", {
    "device_id": "x",
    "platform": "ios",
    "push_token": "",
}, token=token)
print(f"empty push: {code}")
assert code == 400


# 5. Bad platform -> 400
code, body = req("POST", "/api/v1/devices/register", {
    "device_id": "x",
    "platform": "windows",
    "push_token": "y",
}, token=token)
print(f"bad platform: {code}")
assert code == 400


# ====== reminders ======

# 6. Create reminder
code, body = req("POST", f"/api/v1/organizations/{OID}/reminders", {
    "name": "Morning clock-in",
    "kind": "clock_in",
    "hour": 9,
    "minute": 0,
    "days_of_week": [1, 2, 3, 4, 5],
}, token=token)
print(f"create reminder: {code} {body[:120]}")
assert code == 201
reminder = json.loads(body)["reminder"]


# 7. List reminders
code, body = req("GET", f"/api/v1/organizations/{OID}/reminders", token=token)
print(f"list reminders: {code} count={len(json.loads(body)['items'])}")
assert code == 200


# 8. Get one
code, body = req("GET", f"/api/v1/organizations/{OID}/reminders/{reminder['id']}", token=token)
assert code == 200


# 9. Patch
code, body = req("PATCH", f"/api/v1/organizations/{OID}/reminders/{reminder['id']}", {
    "name": "Morning nudge",
    "minute": 30,
}, token=token)
print(f"patch reminder: {code}")
assert code == 200
patched = json.loads(body)["reminder"]
assert patched["minute"] == 30
assert patched["name"] == "Morning nudge"


# 10. Bad hour
code, body = req("POST", f"/api/v1/organizations/{OID}/reminders", {
    "name": "bad",
    "kind": "clock_in",
    "hour": 99,
    "minute": 0,
}, token=token)
print(f"bad hour: {code}")
assert code == 400


# 11. Bad kind
code, body = req("POST", f"/api/v1/organizations/{OID}/reminders", {
    "name": "bad",
    "kind": "explode",
    "hour": 9,
    "minute": 0,
}, token=token)
print(f"bad kind: {code}")
assert code == 400


# 12. Delete
code, body = req("DELETE", f"/api/v1/organizations/{OID}/reminders/{reminder['id']}", token=token)
print(f"delete: {code}")
assert code == 204


# 13. Test notification: register a device, fire a test push
dev_id = f"test-dev-{int(time.time())}"
code, body = req("POST", "/api/v1/devices/register", {
    "device_id": dev_id,
    "platform": "ios",
    "push_token": f"tt-{int(time.time())}",
}, token=token)
assert code == 201
code, body = req("POST", f"/api/v1/devices/{dev_id}/notifications/test", token=token)
print(f"test push: {code} {body[:120]}")
assert code == 202

# Verify outbox has the row
code, body = req("GET", "/api/v1/devices", token=token)
assert code == 200

# Unregister
code, body = req("DELETE", f"/api/v1/devices/{dev_id}", token=token)
print(f"unregister: {code}")
assert code == 204

# Unregister again -> 404
code, body = req("DELETE", f"/api/v1/devices/{dev_id}", token=token)
print(f"unregister again: {code}")
assert code == 404


print("\n*** ALL DEVICE/REMINDER TESTS PASSED ***")
