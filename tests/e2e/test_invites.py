#!/usr/bin/env python3
import json
import sys
import urllib.request
import urllib.error
import time

BASE = "http://localhost:3000"
import os; PWD = os.environ.get("TIKTOK_TEST_PASSWORD") or open("/tmp/.tiktok_pwd").read().strip()
OID = "3fdc607a-aad1-412f-a1b2-e2c641f0fee5"
USER_UUID = "d0fb2f78-1c43-4731-96e7-3735cae8792e"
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
print(f"login: {code}")
token = json.loads(body)["access_token"]


# Create a fresh employee (no user_id) for testing
print("\n== create employee (no user) ==")
code, body = req("POST", f"/api/v1/organizations/{OID}/employees", {
    "display_name": f"Invitee {suffix}",
    "employee_number": f"EMP-INV-{suffix}",
}, token=token)
print(code, body[:200])
assert code == 201
emp = json.loads(body)["employee"]
emp_id = emp["id"]


# 1. Generate invite
print("\n== create invite ==")
code, body = req("POST", f"/api/v1/employees/{emp_id}/invites", {
    "expires_in_hours": 24,
}, token=token)
print(code, body[:200])
assert code == 201
inv = json.loads(body)["invite"]
invite_id = inv["id"]
token_str = inv["token"]
assert inv["employee_id"] == emp_id
assert inv["organization_id"] == OID
assert inv["accepted_at"] is None
assert inv["revoked_at"] is None


# 2. Peek at the invite (public, no auth)
print("\n== peek invite (no auth) ==")
code, body = req("GET", f"/api/v1/invites/{token_str}")
print(code, body[:200])
assert code == 200
details = json.loads(body)
assert details["organization_id"] == OID
assert details["employee_id"] == emp_id
assert details["accepted"] is False
assert details["revoked"] is False


# 3. Peek invalid token -> 404
print("\n== peek invalid token ==")
code, body = req("GET", "/api/v1/invites/notarealtoken")
print(code, body[:200])
assert code == 404


# 4. Accept with weak password -> 400
print("\n== accept: weak password ==")
code, body = req("POST", f"/api/v1/invites/{token_str}/accept", {
    "email": f"invitee-{suffix}@example.com",
    "password": "short",
    "full_name": "Invitee Person",
})
print(code, body[:200])
assert code == 400


# 5. Accept with no email/phone -> 400
print("\n== accept: no contact ==")
code, body = req("POST", f"/api/v1/invites/{token_str}/accept", {
    "password": "validpassword123",
    "full_name": "Invitee Person",
})
print(code, body[:200])
assert code == 400


# 6. Accept successfully
print("\n== accept: success ==")
code, body = req("POST", f"/api/v1/invites/{token_str}/accept", {
    "email": f"invitee-{suffix}@example.com",
    "password": "validpassword123",
    "full_name": "Invitee Person",
})
print(code, body[:200])
assert code == 200
result = json.loads(body)
assert result["employee_id"] == emp_id
new_user_id = result["user_id"]


# 7. Peek again -> accepted=true
print("\n== peek: accepted ==")
code, body = req("GET", f"/api/v1/invites/{token_str}")
details = json.loads(body)
print(f"accepted: {details['accepted']}, revoked: {details['revoked']}")
assert details["accepted"] is True


# 8. Try to accept again -> 409
print("\n== accept: already accepted ==")
code, body = req("POST", f"/api/v1/invites/{token_str}/accept", {
    "email": f"other-{suffix}@example.com",
    "password": "validpassword123",
    "full_name": "Other Person",
})
print(code, body[:200])
assert code == 409


# 9. Verify the user can now log in
print("\n== login as new user ==")
code, body = req("POST", "/api/v1/auth/login", {
    "email": f"invitee-{suffix}@example.com",
    "password": "validpassword123",
})
print(code, body[:200])
assert code == 200


# 10. Verify the employee is linked
code, body = req("GET", f"/api/v1/organizations/{OID}/employees/{emp_id}", token=token)
emp_now = json.loads(body)["employee"]
print(f"emp.user_id: {emp_now['user_id']}")
assert emp_now["user_id"] == new_user_id


# 11. Try to create another invite for the now-linked employee -> 409
print("\n== create invite: already linked ==")
code, body = req("POST", f"/api/v1/employees/{emp_id}/invites", {}, token=token)
print(code, body[:200])
assert code == 409


# 12. Create another fresh employee + invite, then revoke
print("\n== create + revoke invite ==")
code, body = req("POST", f"/api/v1/organizations/{OID}/employees", {
    "display_name": f"RevokeMe {suffix}",
    "employee_number": f"EMP-RVK-{suffix}",
}, token=token)
emp2 = json.loads(body)["employee"]
code, body = req("POST", f"/api/v1/employees/{emp2['id']}/invites", {}, token=token)
inv2 = json.loads(body)["invite"]
token_str2 = inv2["token"]
invite_id2 = inv2["id"]

code, body = req("DELETE", f"/api/v1/employees/{emp2['id']}/invites/{invite_id2}", token=token)
print(f"revoke: {code} {body[:120]}")
assert code == 204


# 13. Try to accept revoked -> 409
code, body = req("POST", f"/api/v1/invites/{token_str2}/accept", {
    "email": f"revoked-{suffix}@example.com",
    "password": "validpassword123",
    "full_name": "Revoked",
})
print(f"accept revoked: {code}")
assert code == 409


# 14. Peek revoked
code, body = req("GET", f"/api/v1/invites/{token_str2}")
details = json.loads(body)
print(f"revoked: {details['revoked']}")
assert details["revoked"] is True


# 15. Revoke already-revoked -> 404
code, body = req("DELETE", f"/api/v1/employees/{emp2['id']}/invites/{invite_id2}", token=token)
print(f"revoke already: {code}")
assert code == 404


# 16. Create invite without auth -> 401
print("\n== create invite: no auth ==")
code, body = req("POST", f"/api/v1/employees/{emp_id}/invites", {})
print(code, body[:120])
assert code == 401


print("\n*** ALL INVITE TESTS PASSED ***")
