#!/usr/bin/env bash
# Master verification harness for the TikTok Attendance monorepo.
#
# Runs all 12 e2e test scripts against the live backend, plus a few
# non-Python sanity checks (Rust build, TS build, pnpm typecheck).
# Prints a clean pass/fail summary at the end and exits non-zero
# if anything fails.
#
# Usage:
#   ./verify.sh                # run everything
#   ./verify.sh --backend-only # skip the e2e scripts (fast: build only)
#   ./verify.sh --e2e-only     # skip the build steps
#
# Requires:
#   - backend running on http://localhost:3000
#   - admin running on http://localhost:3001
#   - /tmp/.tiktok_pwd contains Alice's password
#   - Postgres on :5433 with the tiktok db migrated
#   - python3 (stdlib only, no pip packages)
#   - rustup + cargo
#   - pnpm

set -uo pipefail

E2E_ONLY=false
BACKEND_ONLY=false
for arg in "$@"; do
  case "$arg" in
    --e2e-only) E2E_ONLY=true ;;
    --backend-only) BACKEND_ONLY=true ;;
  esac
done

ROOT="$(cd "$(dirname "$0")" && pwd)"
PASS=()
FAIL=()
SKIP=()

# Some test scripts read the password from an env var rather than a file.
# Export it from /tmp/.tiktok_pwd so they all work the same way.
if [ -f /tmp/.tiktok_pwd ]; then
  export TIKTOK_TEST_PASSWORD="$(cat /tmp/.tiktok_pwd)"
fi

run() {
  local label="$1"
  shift
  echo
  echo "============================================================"
  echo "  $label"
  echo "============================================================"
  if "$@"; then
    PASS+=("$label")
    echo "  RESULT: PASS"
  else
    FAIL+=("$label")
    echo "  RESULT: FAIL"
  fi
}

# ----------------- preflight -----------------
echo "Preflight..."
PWD_FILE="/tmp/.tiktok_pwd"
if [ ! -f "$PWD_FILE" ]; then
  echo "FATAL: $PWD_FILE not found. Run:  echo -n 'your-password' > $PWD_FILE"
  exit 2
fi
HEALTH=$(curl -sS -o /dev/null -w '%{http_code}' http://localhost:3000/healthz 2>&1 || echo "000")
if [ "$HEALTH" != "200" ]; then
  echo "FATAL: backend not reachable on :3000 (got HTTP $HEALTH)"
  echo "       run:  cd ~/Code/tiktok/backend && make backend"
  exit 2
fi
echo "  backend OK on :3000"

ADMIN=$(curl -sS -o /dev/null -w '%{http_code}' http://localhost:3001 2>&1 || echo "000")
echo "  admin  :$ADMIN on :3001"

# ----------------- builds -----------------
if [ "$E2E_ONLY" = false ]; then
  run "[rust] cargo build"           bash -c "cd $ROOT/backend && cargo build --quiet 2>&1 | tail -3"
  run "[rust] cargo clippy -D warnings" bash -c "cd $ROOT/backend && cargo clippy --all-targets --locked -- -D warnings 2>&1 | tail -3"
  run "[rust] cargo test"            bash -c "cd $ROOT/backend && cargo test --quiet 2>&1 | tail -5"
  run "[admin] pnpm build"           bash -c "cd $ROOT/admin && pnpm build 2>&1 | tail -5"
  run "[mobile] pnpm tsc --noEmit"   bash -c "cd $ROOT/mobile && pnpm exec tsc --noEmit"
fi

# ----------------- e2e -----------------
if [ "$BACKEND_ONLY" = false ]; then
  run "[e2e] api.py (smoke tests)"          python3 "$ROOT/tests/e2e/test_api.py"
  run "[e2e] anti_cheat.py (VPN + location)" python3 "$ROOT/tests/e2e/test_anti_cheat.py"
  run "[e2e] work_sites.py"                 python3 "$ROOT/tests/e2e/test_work_sites.py"
  run "[e2e] departments.py"                python3 "$ROOT/tests/e2e/test_departments.py"
  run "[e2e] employees.py"                  python3 "$ROOT/tests/e2e/test_employees.py"
  run "[e2e] photos.py"                     python3 "$ROOT/tests/e2e/test_photos.py"
  run "[e2e] attendance.py"                 python3 "$ROOT/tests/e2e/test_attendance.py"
  run "[e2e] attest.py (device attestation)" python3 "$ROOT/tests/e2e/test_attest.py"
  run "[e2e] devices_reminders.py"          python3 "$ROOT/tests/e2e/test_devices_reminders.py"
  run "[e2e] invites.py (invite flow)"      python3 "$ROOT/tests/e2e/test_invites.py"
  run "[e2e] liveness.py (selfie video)"    python3 "$ROOT/tests/e2e/test_liveness.py"
  run "[e2e] reports.py (CSV export)"       python3 "$ROOT/tests/e2e/test_reports.py"
fi

# ----------------- summary -----------------
echo
echo "============================================================"
echo "  SUMMARY"
echo "============================================================"
printf "  PASS: %d\n" "${#PASS[@]}"
printf "  FAIL: %d\n" "${#FAIL[@]}"
echo
if [ "${#PASS[@]}" -gt 0 ]; then
  echo "  Passed:"
  for x in "${PASS[@]}"; do echo "    + $x"; done
fi
if [ "${#FAIL[@]}" -gt 0 ]; then
  echo
  echo "  Failed:"
  for x in "${FAIL[@]}"; do echo "    - $x"; done
  exit 1
fi
echo
echo "  ALL GREEN"
