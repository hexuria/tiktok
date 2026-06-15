#!/usr/bin/env python3
import json
import os
import time
import urllib.error
import urllib.request

BASE = "http://localhost:3000"
PWD = os.environ.get("TIKTOK_TEST_PASSWORD") or open("/tmp/.tiktok_pwd").read().strip()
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


# --- VPN check ---
print("== vpn-check: empty IP ==")
code, body = req("POST", "/api/v1/anti-cheat/vpn-check", {
    "organization_id": OID,
    "employee_id": EMP,
    "ip_address": "",
}, token=token)
print(code, body)
assert code == 400


print("\n== vpn-check: loopback ==")
code, body = req("POST", "/api/v1/anti-cheat/vpn-check", {
    "organization_id": OID,
    "employee_id": EMP,
    "ip_address": "127.0.0.1",
}, token=token)
print(code, body[:200])
assert code == 200
r = json.loads(body)
assert r["result"] == "pass"
assert r["is_vpn"] is False
assert r["risk_score"] == 0


print("\n== vpn-check: private IP ==")
code, body = req("POST", "/api/v1/anti-cheat/vpn-check", {
    "organization_id": OID,
    "employee_id": EMP,
    "ip_address": "192.168.1.42",
}, token=token)
print(code, body[:200])
assert code == 200
r = json.loads(body)
assert r["result"] == "pass"
assert r["risk_score"] == 0


print("\n== vpn-check: reserved/special ==")
code, body = req("POST", "/api/v1/anti-cheat/vpn-check", {
    "organization_id": OID,
    "employee_id": EMP,
    "ip_address": "240.0.0.1",
}, token=token)
print(code, body[:200])
assert code == 200
r = json.loads(body)
assert r["is_vpn"] is True
assert r["is_hosting_provider"] is True
assert r["risk_score"] >= 70


print("\n== vpn-check: invalid IP ==")
code, body = req("POST", "/api/v1/anti-cheat/vpn-check", {
    "organization_id": OID,
    "employee_id": EMP,
    "ip_address": "not.an.ip.addr",
}, token=token)
print(code, body)
assert code == 400


print("\n== vpn-check: public IP (heuristic low risk) ==")
code, body = req("POST", "/api/v1/anti-cheat/vpn-check", {
    "organization_id": OID,
    "employee_id": EMP,
    "ip_address": "8.8.8.8",
}, token=token)
print(code, body[:200])
assert code == 200
r = json.loads(body)
assert r["result"] == "pass"


# --- Location consistency ---
print("\n== location-consistency: no IP no GPS ==")
code, body = req("POST", "/api/v1/anti-cheat/location-consistency", {}, token=token)
print(code, body)
assert code == 200
r = json.loads(body)
assert r["result"] == "unknown"


print("\n== location-consistency: only IP country ==")
code, body = req("POST", "/api/v1/anti-cheat/location-consistency", {
    "ip_country": "CN",
}, token=token)
print(code, body)
assert code == 200
r = json.loads(body)
assert r["result"] == "warning"


print("\n== location-consistency: only GPS ==")
code, body = req("POST", "/api/v1/anti-cheat/location-consistency", {
    "gps_lat": 31.2304,
    "gps_lng": 121.4737,
}, token=token)
print(code, body)
assert code == 200
r = json.loads(body)
assert r["result"] == "pass"


# --- Impossible travel ---
print("\n== impossible-travel: normal speed ==")
code, body = req("POST", "/api/v1/anti-cheat/impossible-travel", {
    "organization_id": OID,
    "employee_id": EMP,
    "previous_lat": 31.2304,
    "previous_lng": 121.4737,
    "previous_at": "2026-06-12T09:00:00+08:00",
    "current_lat": 31.2310,
    "current_lng": 121.4740,
    "current_at": "2026-06-12T09:05:00+08:00",
}, token=token)
print(code, body)
assert code == 200
r = json.loads(body)
assert r["result"] == "pass"
assert r["speed_mps"] < 10


print("\n== impossible-travel: impossible speed ==")
code, body = req("POST", "/api/v1/anti-cheat/impossible-travel", {
    "organization_id": OID,
    "employee_id": EMP,
    "previous_lat": 31.2304,
    "previous_lng": 121.4737,
    "previous_at": "2026-06-12T09:00:00+08:00",
    "current_lat": 40.7128,  # New York
    "current_lng": -74.0060,
    "current_at": "2026-06-12T09:00:30+08:00",  # 30 seconds later
}, token=token)
print(code, body)
assert code == 200
r = json.loads(body)
assert r["result"] == "fail"
assert r["speed_mps"] > 200


print("\n*** ALL ANTI-CHEAT TESTS PASSED ***")
