#!/usr/bin/env python3
import json
import os
import urllib.request
import urllib.error
import time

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


def upload_multipart(path, fields, file_field, file_name, file_bytes, content_type, timeout=60):
    boundary = "----formboundary" + str(int(time.time()))
    body = b""
    for k, v in fields.items():
        body += f"--{boundary}\r\n".encode()
        body += f'Content-Disposition: form-data; name="{k}"\r\n\r\n'.encode()
        body += f"{v}\r\n".encode()
    body += f"--{boundary}\r\n".encode()
    body += f'Content-Disposition: form-data; name="{file_field}"; filename="{file_name}"\r\n'.encode()
    body += f"Content-Type: {content_type}\r\n\r\n".encode()
    body += file_bytes
    body += f"\r\n--{boundary}--\r\n".encode()

    r = urllib.request.Request(
        f"{BASE}{path}",
        data=body,
        method="POST",
        headers={"Content-Type": f"multipart/form-data; boundary={boundary}"},
    )
    try:
        with urllib.request.urlopen(r, timeout=timeout) as resp:
            return resp.status, resp.read().decode()
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode()


# Login
code, body = req("POST", "/api/v1/auth/login", {"email": "alice@example.com", "password": PWD})
token = json.loads(body)["access_token"]

# Find an employee to use
code, body = req("GET", f"/api/v1/organizations/{OID}/employees", token=token)
emps = json.loads(body)["items"]
emp = next((e for e in emps if e.get("user_id")), emps[0])
print(f"using employee: {emp['id'][:8]} {emp['display_name']}")


# 1. Health endpoint
code, body = req("POST", "/api/v1/liveness/health")
print(f"health: {code} {body}")
assert code == 200
assert json.loads(body)["status"] == "ok"


# 2. Missing fields -> 400
code, body = upload_multipart(
    "/api/v1/liveness/upload",
    {},
    "frame",
    "clip.bin",
    b"hello world",
    "video/mp4",
)
print(f"missing fields: {code} {body[:120]}")
assert code == 400


# 3. Small file + short duration -> fail
code, body = upload_multipart(
    "/api/v1/liveness/upload",
    {
        "organization_id": OID,
        "employee_id": emp["id"],
        "duration_ms": "300",
        "device_id": "test-device",
        "app_version": "0.1.0",
    },
    "frame",
    "clip.bin",
    b"x" * 100,  # way too small
    "video/mp4",
)
print(f"small file: {code} {body[:200]}")
assert code == 200
data = json.loads(body)
assert data["result"] == "fail"
assert data["risk_score"] >= 80
assert "file_too_small" in data["notes"]["flags"]
assert "duration_too_short" in data["notes"]["flags"]


# 4. Reasonable file + duration -> pass
code, body = upload_multipart(
    "/api/v1/liveness/upload",
    {
        "organization_id": OID,
        "employee_id": emp["id"],
        "duration_ms": "1500",
        "device_id": "test-device",
        "app_version": "0.1.0",
    },
    "frame",
    "clip.bin",
    b"x" * 200_000,  # ~200KB
    "video/mp4",
)
print(f"good file: {code} {body[:200]}")
assert code == 200
data = json.loads(body)
print(f"  result={data['result']}, risk={data['risk_score']}, size={data['size_bytes']}")
assert data["result"] == "pass"
assert data["risk_score"] < 40
assert len(data["sha256_hex"]) == 64


# 5. Invalid content type -> fail
code, body = upload_multipart(
    "/api/v1/liveness/upload",
    {
        "organization_id": OID,
        "employee_id": emp["id"],
        "duration_ms": "1500",
    },
    "frame",
    "clip.txt",
    b"x" * 200_000,
    "text/plain",
)
print(f"bad type: {code}")
assert code == 200
data = json.loads(body)
print(f"  result={data['result']}, risk={data['risk_score']}")
assert data["result"] == "fail"
assert any("unexpected_content_type" in f for f in data["notes"]["flags"])


# 6. Invalid org/employee -> 404
code, body = upload_multipart(
    "/api/v1/liveness/upload",
    {
        "organization_id": "00000000-0000-0000-0000-000000000000",
        "employee_id": "00000000-0000-0000-0000-000000000000",
        "duration_ms": "1500",
    },
    "frame",
    "clip.bin",
    b"x" * 200_000,
    "video/mp4",
)
print(f"bad ids: {code}")
assert code == 404


# 7. r2 bucket -> 400 (not configured)
code, body = upload_multipart(
    "/api/v1/liveness/upload",
    {
        "organization_id": OID,
        "employee_id": emp["id"],
        "duration_ms": "1500",
        "bucket": "r2",
    },
    "frame",
    "clip.bin",
    b"x" * 200_000,
    "video/mp4",
)
print(f"r2: {code} {body[:120]}")
assert code == 400


# 8. Verify a local file was actually written
import glob
local_files = glob.glob("/tmp/tiktok-liveness/local/*.bin")
print(f"local files: {len(local_files)}")
assert len(local_files) >= 2  # at least the 2 good + 1 small

# 9. Edge case: missing duration
code, body = upload_multipart(
    "/api/v1/liveness/upload",
    {
        "organization_id": OID,
        "employee_id": emp["id"],
    },
    "frame",
    "clip.bin",
    b"x" * 200_000,
    "video/mp4",
)
print(f"no duration: {code}")
assert code == 200
data = json.loads(body)
print(f"  result={data['result']}, risk={data['risk_score']}")
assert "no_duration_provided" in data["notes"]["flags"]


# 10. Edge case: very long duration
code, body = upload_multipart(
    "/api/v1/liveness/upload",
    {
        "organization_id": OID,
        "employee_id": emp["id"],
        "duration_ms": "30000",
    },
    "frame",
    "clip.bin",
    b"x" * 5_000_000,
    "video/mp4",
    timeout=120,
)
print(f"long duration: {code}")
assert code == 200
data = json.loads(body)
print(f"  result={data['result']}, risk={data['risk_score']}")
assert "duration_unusually_long" in data["notes"]["flags"]

print("\n*** ALL LIVENESS TESTS PASSED ***")
