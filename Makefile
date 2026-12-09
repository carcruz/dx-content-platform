# Knowledge Hub: developer entry points. See docs/specs/testing-strategy.md.
SHELL := /bin/bash
.DEFAULT_GOAL := help

COMPOSE := docker compose
TESTS   := tests

.PHONY: help env up down reset logs ps lint lint-repo lint-compose lint-monitoring test-unit test-stack test-integration test-e2e test-a11y a11y-report screenshots test-persistence clean-test-content smoke test

help: ## Show available targets
	@grep -E '^[a-zA-Z_-]+:.*?## ' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-18s\033[0m %s\n", $$1, $$2}'

env: ## Create .env from .env.example if missing
	@test -f .env || cp .env.example .env

up: env ## Build and start the stack, wait until healthy
	$(COMPOSE) up --build -d --wait

down: ## Stop the stack (keeps volumes)
	$(COMPOSE) down

reset: env ## Destroy volumes and start from a clean state
	$(COMPOSE) down -v --remove-orphans
	$(MAKE) up

logs: ## Follow logs of all services
	$(COMPOSE) logs -f --tail=100

ps: ## Show service status
	$(COMPOSE) ps

lint: lint-repo lint-compose lint-monitoring ## Run every static check
	@if [ -f frontend/package.json ] && grep -q '"lint"' frontend/package.json; then npm --prefix frontend run lint; fi
	npm --prefix $(TESTS) run lint

lint-repo: ## Pinned images, no committed secrets, AC traceability, workflow and Dockerfile lint
	scripts/check-pinned-images.sh
	scripts/check-no-secrets.sh
	scripts/check-traceability.sh
	docker run --rm -v "$(CURDIR):/repo" -w /repo rhysd/actionlint:1.7.7 -color=false
	docker run --rm -v "$(CURDIR):/repo" -w /repo hadolint/hadolint:v2.15.1 hadolint cms/Dockerfile frontend/Dockerfile

lint-compose: env ## Validate docker-compose.yml
	$(COMPOSE) config -q

lint-monitoring: ## promtool config check + alert rule unit tests, Grafana dashboard lint
	docker run --rm -v "$(CURDIR)/monitoring/prometheus:/etc/prometheus:ro" --entrypoint promtool prom/prometheus:v3.16.0 check config /etc/prometheus/prometheus.yml
	docker run --rm -v "$(CURDIR)/monitoring/prometheus:/etc/prometheus:ro" -w /etc/prometheus --entrypoint promtool prom/prometheus:v3.16.0 test rules tests/platform.test.yml
	scripts/check-dashboards.sh

test-unit: ## Unit and component tests
	@if [ -f frontend/package.json ] && grep -q '"test"' frontend/package.json; then npm --prefix frontend test; else echo "frontend: no unit tests yet"; fi

test-integration: ## Contract + integration tests against the running stack
	npm --prefix $(TESTS) run test:integration

PLAYWRIGHT_IMAGE := mcr.microsoft.com/playwright:v1.59.1-noble

# Runs in the pinned Playwright image so browsers and rendering match CI.
# Host networking: the browser reaches the stack at localhost, exactly like a user
# (same origin and cookies as FRONTEND_PUBLIC_URL). node_modules stays in the container.
test-e2e: ## Playwright E2E + accessibility against the running stack
	docker run --rm --network host --ipc host -e CI -e npm_config_update_notifier=false \
	  -v "$(CURDIR):/repo" -v /repo/$(TESTS)/node_modules -w /repo/$(TESTS) \
	  $(PLAYWRIGHT_IMAGE) sh -c "npm ci --no-fund --no-audit --loglevel=error && npx playwright test"

# Accessibility suite (D36): axe on every page and state, per role, at desktop and phone
# width, plus keyboard checks. Writes tests/a11y-report/report.md even when it fails.
test-a11y: ## Accessibility suite (axe + keyboard) against the running stack, with a report
	docker run --rm --network host --ipc host -e CI -e npm_config_update_notifier=false \
	  -e A11Y_COMMIT=$(shell git rev-parse --short HEAD) \
	  -v "$(CURDIR):/repo" -v /repo/$(TESTS)/node_modules -w /repo/$(TESTS) \
	  $(PLAYWRIGHT_IMAGE) sh -c "npm ci --no-fund --no-audit --loglevel=error && npx playwright test -c playwright.a11y.config.ts"

# Documentation screenshots of the frontend, taken from the running stack.
screenshots: ## Retake the frontend screenshots in docs/screenshots from the running stack
	docker run --rm --network host --ipc host -e npm_config_update_notifier=false \
	  -v "$(CURDIR):/repo" -v /repo/$(TESTS)/node_modules -w /repo/$(TESTS) \
	  $(PLAYWRIGHT_IMAGE) sh -c "npm ci --no-fund --no-audit --loglevel=error && npx playwright test -c playwright.screenshots.config.ts"

a11y-report: ## Run the accessibility suite and copy its report into the docs
	@status=0; $(MAKE) test-a11y || status=$$?; scripts/a11y-docs.sh; exit $$status

# Takes the stack down and up again (named volumes kept), so it runs last.
test-persistence: ## Data survives docker compose down && up (AC-S01-08)
	SLOW=1 npm --prefix $(TESTS) run test:integration -- platform.slow

test-stack: ## All stack suites, then delete the items they created (even when a suite fails)
	@status=0; $(MAKE) test-integration test-e2e test-a11y || status=$$?; \
	  scripts/delete-test-content.sh; exit $$status

clean-test-content: ## Delete the [test] items test suites leave behind (drafts included)
	scripts/delete-test-content.sh

smoke: ## Quick health check of a running stack
	scripts/smoke.sh

test: reset lint test-unit test-stack smoke test-persistence clean-test-content ## Full run from a clean state
