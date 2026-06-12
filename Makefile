# TikTok Attendance - Top-level Makefile
#
# Convenience targets for the three apps in this monorepo:
#   backend/   - Rust + Axum + Postgres 17
#   admin/     - Next.js 15 (web admin)
#   mobile/    - React Native 0.76 (employee app)
#
# Run `make help` for the full list of targets.

.PHONY: verify
verify: ## Run the master verification harness (builds + e2e)
	./verify.sh

.PHONY: verify-e2e
verify-e2e: ## Run the e2e tests only (skip the Rust/TS build steps)
	./verify.sh --e2e-only

.PHONY: verify-build
verify-build: ## Run the build steps only (skip the e2e tests)
	./verify.sh --backend-only

# ---- Top-level layout ----
BACKEND_DIR := backend
ADMIN_DIR   := admin
MOBILE_DIR  := mobile

# ---- Ports ----
BACKEND_PORT := 3000
ADMIN_PORT   := 3001
METRO_PORT   := 8081
PG_PORT      := 5433

# ---- Tooling ----
PNPM        := pnpm
CARGO       := cargo
NPM         := npm
PG17        := /opt/homebrew/opt/postgresql@17/bin/psql
PG17_CTL    := /opt/homebrew/opt/postgresql@17/bin/pg_ctl
PG_DATA     := /opt/homebrew/var/postgresql@17

# Port-in-use check via lsof; returns the LISTEN entry line (empty if free)
port_in_use = $(shell lsof -nP -iTCP:$(1) -sTCP:LISTEN 2>/dev/null | tail -n +2 | head -1)
export port_in_use

# Guard: refuse to start if a port is already bound.
# Usage: $(call require_port_free,PORT)
define require_port_free
@if [ -n "$(call port_in_use,$(1))" ]; then \
	echo "ERROR: port $(1) is already in use." 1>&2; \
	echo "       $(call port_in_use,$(1))" 1>&2; \
	echo "       Stop the running process or use 'make kill-ports' to free it." 1>&2; \
	exit 1; \
fi
endef

.DEFAULT_GOAL := help

.PHONY: help
help: ## Show this help
	@awk 'BEGIN {FS = ":.*##"; printf "Targets:\n"} /^[a-zA-Z_-]+:.*##/ {printf "  \033[36m%-22s\033[0m %s\n", $$1, $$2}' $(MAKEFILE_LIST)

# ---- Install / setup ----

.PHONY: install
install: install-backend install-admin install-mobile ## Install all dependencies

.PHONY: install-backend
install-backend: ## Install Rust deps (cargo will fetch on first build)
	cd $(BACKEND_DIR) && $(CARGO) fetch

.PHONY: install-admin
install-admin: ## Install admin (Next.js) deps via pnpm
	cd $(ADMIN_DIR) && $(PNPM) install

.PHONY: install-mobile
install-mobile: ## Install mobile (React Native) deps via pnpm
	cd $(MOBILE_DIR) && $(PNPM) install

# ---- Run / dev ----

.PHONY: backend
backend: ## Run the backend on http://localhost:3000
	$(call require_port_free,$(BACKEND_PORT))
	cd $(BACKEND_DIR) && $(CARGO) run

.PHONY: admin
admin: ## Run the admin dashboard on http://localhost:3001
	$(call require_port_free,$(ADMIN_PORT))
	cd $(ADMIN_DIR) && $(PNPM) dev

.PHONY: web
web: ## Alias for `make admin`
	$(call require_port_free,$(ADMIN_PORT))
	$(MAKE) admin

.PHONY: ios
ios: ## Run the mobile app on the iOS simulator (Mac only)
	$(call require_port_free,$(METRO_PORT))
	cd $(MOBILE_DIR) && $(PNPM) ios

.PHONY: android
android: ## Run the mobile app on an Android emulator/device
	$(call require_port_free,$(METRO_PORT))
	cd $(MOBILE_DIR) && $(PNPM) android

.PHONY: mobile-start
mobile-start: ## Start the Metro bundler alone (no simulator)
	$(call require_port_free,$(METRO_PORT))
	cd $(MOBILE_DIR) && $(PNPM) start

# ---- Build (production) ----

.PHONY: build
build: build-backend build-admin ## Build backend + admin (production)

.PHONY: build-backend
build-backend: ## Build backend in release mode
	cd $(BACKEND_DIR) && $(CARGO) build --release

.PHONY: build-admin
build-admin: ## Build the admin dashboard for production
	cd $(ADMIN_DIR) && $(PNPM) build

.PHONY: build-mobile-ios
build-mobile-ios: ## Build a release iOS app
	cd $(MOBILE_DIR) && $(PNPM) ios --configuration Release

.PHONY: build-mobile-android
build-mobile-android: ## Build a release Android APK
	cd $(MOBILE_DIR) && cd android && ./gradlew assembleRelease

# ---- Test / lint ----

.PHONY: test
test: test-backend test-admin test-mobile ## Run all tests

.PHONY: test-backend
test-backend: ## Run Rust tests
	cd $(BACKEND_DIR) && $(CARGO) test

.PHONY: test-admin
test-admin: ## Typecheck the admin dashboard
	cd $(ADMIN_DIR) && $(PNPM) exec tsc --noEmit

.PHONY: test-mobile
test-mobile: ## Typecheck the mobile app
	cd $(MOBILE_DIR) && $(PNPM) exec tsc --noEmit

.PHONY: lint
lint: lint-backend lint-admin ## Lint everything

.PHONY: lint-backend
lint-backend: ## Run clippy with -D warnings
	cd $(BACKEND_DIR) && $(CARGO) clippy --all-targets --locked -- -D warnings

.PHONY: lint-admin
lint-admin: ## Typecheck the admin dashboard (no eslint config yet)
	cd $(ADMIN_DIR) && $(PNPM) exec tsc --noEmit

.PHONY: fmt
fmt: ## Format Rust code
	cd $(BACKEND_DIR) && $(CARGO) fmt

# ---- Postgres / database ----

.PHONY: db-start
db-start: ## Start Postgres 17 on port 5433
	$(PG17_CTL) -D $(PG_DATA) -l /tmp/pg17.log -o "-p $(PG_PORT)" start || true

.PHONY: db-stop
db-stop: ## Stop Postgres 17
	$(PG17_CTL) -D $(PG_DATA) stop || true

.PHONY: db-status
db-status: ## Show Postgres 17 status
	$(PG17_CTL) -D $(PG_DATA) status || true

.PHONY: status
status: ## Show which tiktok ports are in use
	@echo "Backend  (port $(BACKEND_PORT)):"; lsof -nP -iTCP:$(BACKEND_PORT) -sTCP:LISTEN 2>/dev/null | tail -n +2 || echo "  free"
	@echo "Admin    (port $(ADMIN_PORT)):"; lsof -nP -iTCP:$(ADMIN_PORT) -sTCP:LISTEN 2>/dev/null | tail -n +2 || echo "  free"
	@echo "Metro    (port $(METRO_PORT)):"; lsof -nP -iTCP:$(METRO_PORT) -sTCP:LISTEN 2>/dev/null | tail -n +2 || echo "  free"
	@echo "Postgres (port $(PG_PORT)):"; lsof -nP -iTCP:$(PG_PORT) -sTCP:LISTEN 2>/dev/null | tail -n +2 || echo "  free"

.PHONY: kill-ports
kill-ports: ## Kill any process holding backend/admin/metro ports (DESTRUCTIVE)
	@echo "Killing listeners on $(BACKEND_PORT), $(ADMIN_PORT), $(METRO_PORT)..."
	-@lsof -nP -iTCP:$(BACKEND_PORT) -sTCP:LISTEN -t 2>/dev/null | xargs -r kill -9
	-@lsof -nP -iTCP:$(ADMIN_PORT)   -sTCP:LISTEN -t 2>/dev/null | xargs -r kill -9
	-@lsof -nP -iTCP:$(METRO_PORT)    -sTCP:LISTEN -t 2>/dev/null | xargs -r kill -9
	@echo "Done."

.PHONY: db-shell
db-shell: ## Open a psql shell to the tiktok database
	PGPASSWORD=*** $(PG17) -U uriah -h localhost -p $(PG_PORT) -d tiktok

.PHONY: db-migrate
db-migrate: ## Apply sqlx migrations manually
	cd $(BACKEND_DIR) && sqlx migrate run

.PHONY: db-reset
db-reset: ## DROP and recreate the tiktok database (DESTRUCTIVE)
	@echo "This will DROP the tiktok database on port $(PG_PORT). Press Ctrl-C to abort."
	@read -p "Continue? [y/N] " ans && [ "$$ans" = "y" ] || exit 1
	PGPASSWORD=*** $(PG17) -U uriah -h localhost -p $(PG_PORT) -d postgres -c "drop database if exists tiktok;"
	PGPASSWORD=*** $(PG17) -U uriah -h localhost -p $(PG_PORT) -d postgres -c "create database tiktok owner tiktok;"
	cd $(BACKEND_DIR) && sqlx migrate run

# ---- Cleanup ----

.PHONY: clean
clean: clean-backend clean-admin clean-mobile ## Remove build artifacts

.PHONY: clean-backend
clean-backend: ## cargo clean
	cd $(BACKEND_DIR) && $(CARGO) clean

.PHONY: clean-admin
clean-admin: ## Remove .next + node_modules in admin
	cd $(ADMIN_DIR) && rm -rf .next node_modules

.PHONY: clean-mobile
clean-mobile: ## Remove node_modules in mobile
	cd $(MOBILE_DIR) && rm -rf node_modules

.PHONY: clean-local-photos
clean-local-photos: ## Remove local-mode selfie store (/tmp/tiktok-selfies)
	rm -rf /tmp/tiktok-selfies

.PHONY: nuke
nuke: clean clean-local-photos ## cargo clean + remove all node_modules + local photos
	rm -rf $(BACKEND_DIR)/target
