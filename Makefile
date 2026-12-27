# Shortcuts for the npm scripts in package.json, which stay the source of truth.
# `make` or `make help` lists the targets. Everything here also works as `npm run <script>`.

.DEFAULT_GOAL := help
.NOTPARALLEL:
.PHONY: help setup dev build services services-stop docker-up docker-down docker-logs \
	migrate generate deploy seed db-reset lint lint-fix types test e2e format format-check check

help: ## List the targets
	@echo 'Usage: make <target>   (each one runs the npm script of the same purpose)'
	@awk 'BEGIN { FS = ":.*## " } \
		/^##@ / { printf "\n\033[1m%s\033[0m\n", substr($$0, 5) } \
		/^[a-z0-9-]+:.*## / { printf "  \033[36m%-14s\033[0m %s\n", $$1, $$2 }' $(MAKEFILE_LIST)

##@ Getting started
setup: ## First run, or after pulling changes to deps or the database (safe to re-run)
	npm run setup
dev: ## Run web :3000 and api :3001 with hot reload
	npm run dev
build: ## Build every app and package
	npm run build

##@ Docker
services: ## Start Postgres, Redis, Meilisearch, Mailpit and storage
	npm run services:init
services-stop: ## Stop them, keeping your data
	npm run services:stop
docker-up: ## Run the whole stack, api and web included, in Docker
	npm run docker:up
docker-down: ## Stop the whole Docker stack
	npm run docker:down
docker-logs: ## Follow the api and web logs in Docker
	npm run docker:logs

##@ Database
migrate: ## Create and apply a migration: make migrate name=add_clubs
	@test -n "$(name)" || { echo "Usage: make migrate name=<change>"; exit 1; }
	npm run db:migrate -- --name "$(name)"
generate: ## Regenerate the Prisma client
	npm run db:generate
deploy: ## Apply pending migrations
	npm run db:deploy
seed: ## Seed sample data
	npm run db:seed
db-reset: ## Drop the local database, migrate and seed again (deletes your local data)
	npm run db:reset

##@ Quality
lint: ## Lint every workspace
	npm run lint
lint-fix: ## Auto-fix API lint issues
	npm run lint:fix
types: ## Type-check every workspace
	npm run check-types
test: ## Unit tests
	npm test
e2e: ## API e2e tests (needs `make services`)
	npm run test:e2e
format: ## Format code
	npm run format
format-check: ## Check formatting
	npm run format:check
check: lint types test format-check build e2e ## Run what CI runs, in CI's order (also under make -j)
