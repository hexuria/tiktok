#!/usr/bin/env python3
import json
import urllib.request
import urllib.error
import base64
import time

BASE = "http://localhost:3000"
import os; PWD = os.environ.get("TIKTOK_TEST_PASSWORD") or open("/tmp/.tiktok_pwd").read().strip()
OID = "3fdc607a-aad1-412f-a1b2-e2c641f0fee5"
EMP = "00000000-0000-0000-0000-000000000001"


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


def b64(n: int) -> str:
    return base64.b64encode(bytes([0xa0 + (n % 32)]) + b"\x00" * 31).decode()


# 1. iOS attest: valid-looking CBOR (first byte 0xa0-0xbf) -> verified (heuristic)
code, body = req("POST", "/api/v1/anti-cheat/attest", {
    "platform": "ios",
    "organization_id": OID,
    "employee_id": EMP,
    "device_id": "ios-dev-1",
    "attestation": b64(0xa0),
    "nonce": "abc123",
}, token=token)
print(f"iOS verified: {code} {body[:200]}")
assert code == 200, body
r = json.loads(body)
assert r["integrity_level"] == "verified"
assert r["risk_score"] == 0
assert r["result"] == "pass"


# 2. iOS attest: too short -> rejected
code, body = req("POST", "/api/v1/anti-cheat/attest", {
    "platform": "ios",
    "organization_id": OID,
    "employee_id": EMP,
    "device_id": "ios-dev-2",
    "attestation": base64.b64encode(b"\x00" * 4).decode(),
}, token=token)
print(f"iOS too short: {code}")
assert code == 200, body
r = json.loads(body)
assert r["integrity_level"] == "rejected"
assert r["risk_score"] == 90


# 3. iOS attest: invalid base64 -> rejected
code, body = req("POST", "/api/v1/anti-cheat/attest", {
    "platform": "ios",
    "organization_id": OID,
    "employee_id": EMP,
    "device_id": "ios-dev-3",
    "attestation": "@@@@ not base64 @@@@",
}, token=token)
print(f"iOS bad b64: {code}")
assert code == 200, body
r = json.loads(body)
assert r["integrity_level"] == "rejected"


# 4. Android attest: 80+ char "JWT" -> verified (heuristic)
fake_jwt = (
    base64.b64encode(b"header" * 10)
    + b"."
    + base64.b64encode(b"payload" * 10)
    + b"."
    + base64.b64encode(b"sig" * 30)
)
code, body = req("POST", "/api/v1/anti-cheat/attest", {
    "platform": "android",
    "organization_id": OID,
    "employee_id": EMP,
    "device_id": "android-dev-1",
    "attestation": fake_jwt.decode(),
}, token=token)
print(f"Android verified: {code}")
assert code == 200, body
r = json.loads(body)
assert r["integrity_level"] == "verified"
assert r["risk_score"] == 0


# 5. Android attest: too short -> rejected
code, body = req("POST", "/api/v1/anti-cheat/attest", {
    "platform": "android",
    "organization_id": OID,
    "employee_id": EMP,
    "device_id": "android-dev-2",
    "attestation": "short",
}, token=token)
r = json.loads(body)
print(f"Android too short: {code} {r['integrity_level']}")
assert r["integrity_level"] == "rejected"


# 6. Empty attestation -> 400
code, body = req("POST", "/api/v1/anti-cheat/attest", {
    "platform": "ios",
    "organization_id": OID,
    "employee_id": EMP,
    "device_id": "x",
    "attestation": "",
}, token=token)
print(f"empty: {code}")
assert code == 400


# 7. Bad platform -> 400
code, body = req("POST", "/api/v1/anti-cheat/attest", {
    "platform": "windows",
    "organization_id": OID,
    "employee_id": EMP,
    "device_id": "x",
    "attestation": "x",
}, token=token)
print(f"bad platform: {code}")
assert code == 400


# 8. No auth -> still allowed (attest is in the public router for
# pre-flight before the employee is logged in). The result is still
# computed and persisted; only /attendance/events requires auth.
code, body = req("POST", "/api/v1/anti-cheat/attest", {
    "platform": "ios",
    "organization_id": OID,
    "employee_id": EMP,
    "device_id": "x",
    "attestation": b64(0xa0),
})
print(f"no auth: {code}")
assert code == 200
r = json.loads(body)
assert r["integrity_level"] == "verified"


print("\n*** ALL ATTEST TESTS PASSED ***")
