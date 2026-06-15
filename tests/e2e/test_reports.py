#!/usr/bin/env python3
import json
import urllib.request
import urllib.error
import csv
import io
from datetime import date, timedelta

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
            return resp.status, resp.read().decode(), dict(resp.headers)
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode(), dict(e.headers)


# Login
code, body, _ = req("POST", "/api/v1/auth/login", {"email": "alice@example.com", "password": PWD})
print(f"login: {code}")
token = json.loads(body)["access_token"]


# 1. Without auth -> 401
code, _, _ = req("GET", f"/api/v1/organizations/{OID}/reports/attendance?from=2026-06-01&to=2026-06-30")
print(f"no auth: {code}")
assert code == 401


# 2. Invalid range (to before from) -> 400
code, body, _ = req(
    "GET",
    f"/api/v1/organizations/{OID}/reports/attendance?from=2026-06-30&to=2026-06-01",
    token=token,
)
print(f"bad range: {code}")
assert code == 400


# 3. Too long range -> 400
code, body, _ = req(
    "GET",
    f"/api/v1/organizations/{OID}/reports/attendance?from=2025-01-01&to=2026-12-31",
    token=token,
)
print(f"too long: {code}")
assert code == 400


# 4. Valid range, JSON
today = date.today()
start = (today - timedelta(days=7)).isoformat()
end = today.isoformat()
code, body, _ = req(
    "GET",
    f"/api/v1/organizations/{OID}/reports/attendance?from={start}&to={end}",
    token=token,
)
print(f"json: {code} {body[:200]}")
assert code == 200
data = json.loads(body)
assert "rows" in data
assert "totals" in data
assert data["from"] == start
assert data["to"] == end
print(f"  rows: {len(data['rows'])}")
print(f"  totals: {data['totals']}")


# 5. Valid range, CSV
code, body, headers = req(
    "GET",
    f"/api/v1/organizations/{OID}/reports/attendance?from={start}&to={end}&format=csv",
    token=token,
)
print(f"csv: {code}")
assert code == 200
print(f"  content-type: {headers.get('content-type', '')}")
print(f"  content-disposition: {headers.get('content-disposition', '')}")
lines = body.splitlines()
print(f"  csv lines: {len(lines)}")
print(f"  first line: {lines[0]}")
assert lines[0] == "employee_id,display_name,department,date,first_clock_in,last_clock_out,worked_seconds,break_seconds,event_count,verdict"
# parse the CSV
reader = csv.DictReader(io.StringIO(body))
rows = list(reader)
print(f"  parsed rows: {len(rows)}")
if len(rows) > 0:
    print(f"  first row: {rows[0]}")


# 6. Filter by department
code, body, _ = req(
    "GET",
    f"/api/v1/organizations/{OID}/reports/attendance?from={start}&to={end}&department_id=00000000-0000-0000-0000-000000000000",
    token=token,
)
print(f"dept filter: {code}")
assert code == 200


# 7. Filter by employee
code, body, _ = req(
    "GET",
    f"/api/v1/organizations/{OID}/reports/attendance?from={start}&to={end}&employee_id=00000000-0000-0000-0000-000000000001",
    token=token,
)
print(f"emp filter: {code} {body[:200]}")
assert code == 200
data = json.loads(body)
print(f"  rows: {len(data['rows'])}")
# all rows should be the same employee
emp_ids = set(r["employee_id"] for r in data["rows"])
if emp_ids:
    assert emp_ids == {"00000000-0000-0000-0000-000000000001"}


print("\n*** ALL REPORT TESTS PASSED ***")
