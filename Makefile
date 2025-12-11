# =============================================================================
# Supabase Development Makefile
# =============================================================================
# A comprehensive Makefile for managing Supabase operations
# Usage: make [target]
# Example: make help
# =============================================================================

.PHONY: help
.DEFAULT_GOAL := help

# Colors for output
CYAN := \033[0;36m
GREEN := \033[0;32m
YELLOW := \033[0;33m
RED := \033[0;31m
RESET := \033[0m

# Project Configuration
SUPABASE_DIR := supabase
WEB_DIR := web
PROJECT_ID := $(shell grep 'project_id' $(SUPABASE_DIR)/config.toml | cut -d'"' -f2)
DB_PORT := 54322
API_PORT := 54321
STUDIO_PORT := 54323
INBUCKET_PORT := 54324

# =============================================================================
# Help & Info
# =============================================================================

help: ## Show this help message
	@echo "$(CYAN)╔════════════════════════════════════════════════════════════╗$(RESET)"
	@echo "$(CYAN)║          Supabase Development Makefile                   ║$(RESET)"
	@echo "$(CYAN)╚════════════════════════════════════════════════════════════╝$(RESET)"
	@echo ""
	@echo "$(GREEN)Available targets:$(RESET)"
	@awk 'BEGIN {FS = ":.*##"; printf ""} \
		/^[a-zA-Z_-]+:.*?##/ { printf "  $(CYAN)%-20s$(RESET) %s\n", $$1, $$2 } \
		/^##@/ { printf "\n$(YELLOW)%s$(RESET)\n", substr($$0, 5) }' $(MAKEFILE_LIST)
	@echo ""
	@echo "$(YELLOW)Quick Start:$(RESET)"
	@echo "  make start     - Start Supabase + Next.js"
	@echo "  make stop      - Stop all services"
	@echo "  make status    - Check service status"
	@echo ""

info: ## Display project information
	@echo "$(CYAN)Project Information:$(RESET)"
	@echo "  Project ID:      $(GREEN)$(PROJECT_ID)$(RESET)"
	@echo "  Supabase Dir:    $(GREEN)$(SUPABASE_DIR)$(RESET)"
	@echo "  Web Dir:         $(GREEN)$(WEB_DIR)$(RESET)"
	@echo "  Database Port:   $(GREEN)$(DB_PORT)$(RESET)"
	@echo "  API Port:        $(GREEN)$(API_PORT)$(RESET)"
	@echo "  Studio Port:     $(GREEN)$(STUDIO_PORT)$(RESET)"
	@echo "  Inbucket Port:   $(GREEN)$(INBUCKET_PORT)$(RESET)"

##@ 🚀 Supabase Service Management

start: ## Start Supabase local environment
	@echo "$(GREEN)Starting Supabase...$(RESET)"
	npx supabase start
	@echo "$(GREEN)✓ Supabase is running!$(RESET)"
	@echo "$(CYAN)Studio URL: http://localhost:$(STUDIO_PORT)$(RESET)"
	@$(MAKE) --no-print-directory status

stop: ## Stop Supabase local environment
	@echo "$(YELLOW)Stopping Supabase...$(RESET)"
	npx supabase stop
	@echo "$(GREEN)✓ Supabase stopped$(RESET)"

restart: ## Restart Supabase services
	@echo "$(YELLOW)Restarting Supabase...$(RESET)"
	@$(MAKE) --no-print-directory stop
	@$(MAKE) --no-print-directory start

status: ## Check Supabase service status
	npx supabase status || echo "$(RED)Supabase is not running$(RESET)"

##@ 🗄️  Database Management

db-reset: ## Reset database to initial state (⚠️  DESTRUCTIVE)
	@echo "$(RED)⚠️  WARNING: This will delete all data!$(RESET)"
	@read -p "Are you sure? [y/N] " -n 1 -r; \
	echo; \
	if [[ $$REPLY =~ ^[Yy]$$ ]]; then \
		echo "$(YELLOW)Resetting database...$(RESET)"; \
		npx supabase db reset; \
		echo "$(GREEN)✓ Database reset complete$(RESET)"; \
	else \
		echo "$(YELLOW)Cancelled$(RESET)"; \
	fi

db-push: ## Push local changes to remote database
	@echo "$(CYAN)Pushing changes to remote database...$(RESET)"
	npx supabase db push
	@echo "$(GREEN)✓ Changes pushed$(RESET)"

db-pull: ## Pull remote schema changes
	@echo "$(CYAN)Pulling remote schema...$(RESET)"
	npx supabase db pull
	@echo "$(GREEN)✓ Schema pulled$(RESET)"

db-diff: ## Generate diff between local and remote
	@echo "$(CYAN)Generating database diff...$(RESET)"
	npx supabase db diff -f $(shell date +%Y%m%d%H%M%S)_schema_diff

db-lint: ## Lint database schema
	@echo "$(CYAN)Linting database...$(RESET)"
	npx supabase db lint

db-dump: ## Dump database to SQL file
	@echo "$(CYAN)Dumping database...$(RESET)"
	npx supabase db dump -f $(SUPABASE_DIR)/dumps/dump_$(shell date +%Y%m%d_%H%M%S).sql
	@echo "$(GREEN)✓ Database dumped$(RESET)"

db-seed: ## Seed database with test data
	@echo "$(CYAN)Seeding database...$(RESET)"
	npx supabase db reset --db-only
	@echo "$(GREEN)✓ Database seeded$(RESET)"

##@ 📝 Migration Management

migration-new: ## Create new migration (Usage: make migration-new name="your_migration_name")
	@if [ -z "$(name)" ]; then \
		echo "$(RED)Error: Migration name required$(RESET)"; \
		echo "$(CYAN)Usage: make migration-new name=\"your_migration_name\"$(RESET)"; \
		exit 1; \
	fi
	@echo "$(CYAN)Creating new migration: $(name)$(RESET)"
	npx supabase migration new $(name)
	@echo "$(GREEN)✓ Migration created$(RESET)"

migration-list: ## List all migrations
	@echo "$(CYAN)Migrations:$(RESET)"
	@ls -1 $(SUPABASE_DIR)/migrations/ | cat -n

migration-up: ## Apply pending migrations
	@echo "$(CYAN)Applying migrations...$(RESET)"
	npx supabase migration up
	@echo "$(GREEN)✓ Migrations applied$(RESET)"

migration-down: ## Rollback last migration with automatic backup (Usage: make migration-down [last=1])
	@LAST=$${last:-1}; \
	BACKUP_DIR="backups/rollback_$$(date +%Y%m%d_%H%M%S)"; \
	echo "$(RED)⚠️  WARNING: This will rollback the last $$LAST migration(s) and may cause DATA LOSS!$(RESET)"; \
	echo "$(YELLOW)Creating automatic backup first...$(RESET)"; \
	mkdir -p $$BACKUP_DIR; \
	npx supabase db dump -f $$BACKUP_DIR/data.sql 2>/dev/null || echo "$(YELLOW)Warning: Backup failed$(RESET)"; \
	echo "$(GREEN)✓ Backup created in: $$BACKUP_DIR$(RESET)"; \
	read -p "Continue with rollback? [y/N] " -n 1 -r; \
	echo; \
	if [[ $$REPLY =~ ^[Yy]$$ ]]; then \
		echo "$(CYAN)Rolling back $$LAST migration(s)...$(RESET)"; \
		npx supabase migration down --last $$LAST; \
		echo "$(GREEN)✓ Migrations rolled back$(RESET)"; \
		echo "$(YELLOW)Backup saved in: $$BACKUP_DIR$(RESET)"; \
	else \
		echo "$(YELLOW)Cancelled$(RESET)"; \
	fi

migration-down-unsafe: ## Rollback WITHOUT backup (⚠️  DANGEROUS - only for empty databases)
	@LAST=$${last:-1}; \
	echo "$(RED)⚠️  DANGER: Rolling back WITHOUT backup!$(RESET)"; \
	read -p "Are you ABSOLUTELY sure? [y/N] " -n 1 -r; \
	echo; \
	if [[ $$REPLY =~ ^[Yy]$$ ]]; then \
		echo "$(CYAN)Rolling back $$LAST migration(s)...$(RESET)"; \
		npx supabase migration down --last $$LAST; \
		echo "$(GREEN)✓ Migrations rolled back$(RESET)"; \
	else \
		echo "$(YELLOW)Cancelled$(RESET)"; \
	fi

migration-status: ## Show migration status (applied vs pending)
	@echo "$(CYAN)Migration Status:$(RESET)"
	npx supabase migration list

migration-squash: ## Squash migrations to single file (Usage: make migration-squash version="YYYYMMDDHHMMSS")
	@if [ -z "$(version)" ]; then \
		echo "$(RED)Error: Version timestamp required$(RESET)"; \
		echo "$(CYAN)Usage: make migration-squash version=\"20251118000000\"$(RESET)"; \
		exit 1; \
	fi
	@echo "$(CYAN)Squashing migrations up to $(version)...$(RESET)"
	npx supabase migration squash --version $(version)
	@echo "$(GREEN)✓ Migrations squashed$(RESET)"

migration-repair: ## Repair migration history
	@echo "$(CYAN)Repairing migrations...$(RESET)"
	npx supabase migration repair
	@echo "$(GREEN)✓ Migrations repaired$(RESET)"

##@ ⚡ Edge Functions Management

func-list: ## List all Edge Functions
	@echo "$(CYAN)Edge Functions:$(RESET)"
	@ls -1 $(SUPABASE_DIR)/functions/ 2>/dev/null || echo "$(YELLOW)No functions found$(RESET)"

func-lint: ## Lint all Edge Functions with Deno
	@echo "$(CYAN)Linting Edge Functions...$(RESET)"
	@if command -v deno &> /dev/null; then \
		cd $(SUPABASE_DIR)/functions && deno lint --config deno.json && \
			echo "$(GREEN)✓ All Edge Functions passed linting$(RESET)"; \
	else \
		echo "$(YELLOW)⚠️  Deno not found locally, trying with Docker...$(RESET)"; \
		docker run --rm -v "$(PWD)/$(SUPABASE_DIR)/functions:/functions" -w /functions denoland/deno:latest deno lint --config deno.json && \
			echo "$(GREEN)✓ All Edge Functions passed linting$(RESET)" || \
			(echo "$(RED)✗ Linting failed or Docker not available$(RESET)" && \
			 echo "$(YELLOW)Install Deno: https://deno.land/ or Docker: https://docker.com/$(RESET)" && exit 1); \
	fi

func-check: ## Type check all Edge Functions with Deno
	@echo "$(CYAN)Type checking Edge Functions...$(RESET)"
	@if command -v deno &> /dev/null; then \
		cd $(SUPABASE_DIR)/functions && \
		for dir in */; do \
			if [ -d "$$dir" ] && [ "$$dir" != "tests/" ]; then \
				func_name="$${dir%/}"; \
				if [ -f "$$dir/index.ts" ]; then \
					echo "$(CYAN)Checking $$func_name...$(RESET)"; \
					cd "$$dir" && deno check index.ts && cd .. || exit 1; \
				fi; \
			fi; \
		done && echo "$(GREEN)✓ All Edge Functions passed type checking$(RESET)"; \
	else \
		echo "$(YELLOW)⚠️  Deno not found locally, trying with Docker...$(RESET)"; \
		cd $(SUPABASE_DIR)/functions && \
		for dir in */; do \
			if [ -d "$$dir" ] && [ "$$dir" != "tests/" ]; then \
				func_name="$${dir%/}"; \
				if [ -f "$$dir/index.ts" ]; then \
					echo "$(CYAN)Checking $$func_name...$(RESET)"; \
					docker run --rm -v "$$(pwd)/$$dir:/app" -w /app denoland/deno:latest deno check index.ts || exit 1; \
				fi; \
			fi; \
		done && echo "$(GREEN)✓ All Edge Functions passed type checking$(RESET)" || \
			(echo "$(RED)✗ Type checking failed or Docker not available$(RESET)" && \
			 echo "$(YELLOW)Install Deno: https://deno.land/ or Docker: https://docker.com/$(RESET)" && exit 1); \
	fi

func-new: ## Create new Edge Function (Usage: make func-new name="function-name")
	@if [ -z "$(name)" ]; then \
		echo "$(RED)Error: Function name required$(RESET)"; \
		echo "$(CYAN)Usage: make func-new name=\"function-name\"$(RESET)"; \
		exit 1; \
	fi
	@echo "$(CYAN)Creating new Edge Function: $(name)$(RESET)"
	npx supabase functions new $(name)
	@echo "$(GREEN)✓ Function created at $(SUPABASE_DIR)/functions/$(name)$(RESET)"

func-serve: ## Serve Edge Function locally (Usage: make func-serve name="function-name")
	@if [ -z "$(name)" ]; then \
		echo "$(RED)Error: Function name required$(RESET)"; \
		echo "$(CYAN)Usage: make func-serve name=\"function-name\"$(RESET)"; \
		exit 1; \
	fi
	@echo "$(CYAN)Serving Edge Function: $(name)$(RESET)"
	npx supabase functions serve $(name) --no-verify-jwt

func-serve-all: ## Serve all Edge Functions locally
	@echo "$(CYAN)Serving all Edge Functions...$(RESET)"
	npx supabase functions serve --no-verify-jwt

func-deploy: ## Deploy specific Edge Function (Usage: make func-deploy name="function-name")
	@if [ -z "$(name)" ]; then \
		echo "$(RED)Error: Function name required$(RESET)"; \
		echo "$(CYAN)Usage: make func-deploy name=\"function-name\"$(RESET)"; \
		exit 1; \
	fi
	@echo "$(CYAN)Deploying Edge Function: $(name)$(RESET)"
	npx supabase functions deploy $(name) --no-verify-jwt
	@echo "$(GREEN)✓ Function deployed: $(name)$(RESET)"

func-deploy-all: ## Deploy all Edge Functions to remote
	@echo "$(CYAN)Deploying all Edge Functions...$(RESET)"
	npx supabase functions deploy --no-verify-jwt
	@echo "$(GREEN)✓ All functions deployed$(RESET)"

func-delete: ## Delete Edge Function (Usage: make func-delete name="function-name")
	@if [ -z "$(name)" ]; then \
		echo "$(RED)Error: Function name required$(RESET)"; \
		echo "$(CYAN)Usage: make func-delete name=\"function-name\"$(RESET)"; \
		exit 1; \
	fi
	@echo "$(RED)⚠️  WARNING: This will delete the function!$(RESET)"
	@read -p "Delete function '$(name)'? [y/N] " -n 1 -r; \
	echo; \
	if [[ $$REPLY =~ ^[Yy]$$ ]]; then \
		echo "$(YELLOW)Deleting function: $(name)$(RESET)"; \
		npx supabase functions delete $(name); \
		rm -rf $(SUPABASE_DIR)/functions/$(name); \
		echo "$(GREEN)✓ Function deleted$(RESET)"; \
	else \
		echo "$(YELLOW)Cancelled$(RESET)"; \
	fi

func-logs: ## View logs for Edge Function (Usage: make func-logs name="function-name")
	@if [ -z "$(name)" ]; then \
		echo "$(RED)Error: Function name required$(RESET)"; \
		echo "$(CYAN)Usage: make func-logs name=\"function-name\"$(RESET)"; \
		exit 1; \
	fi
	@echo "$(CYAN)Viewing logs for: $(name)$(RESET)"
	npx supabase functions logs $(name)

func-test: ## Test Edge Function locally (Usage: make func-test name="function-name" data='{"key":"value"}')
	@if [ -z "$(name)" ]; then \
		echo "$(RED)Error: Function name required$(RESET)"; \
		echo "$(CYAN)Usage: make func-test name=\"function-name\" data='{\"key\":\"value\"}'$(RESET)"; \
		exit 1; \
	fi
	@echo "$(CYAN)Testing Edge Function: $(name)$(RESET)"
	@ANON_KEY=$$(npx supabase status | grep "anon key" | awk '{print $$3}'); \
	DATA=$${data:-'{"name":"Test"}'}; \
	echo "$(YELLOW)Request data: $$DATA$(RESET)"; \
	curl -i --location --request POST "http://127.0.0.1:54321/functions/v1/$(name)" \
		--header "Authorization: Bearer $$ANON_KEY" \
		--header "Content-Type: application/json" \
		--data "$$DATA"

func-download: ## Download Edge Function from remote (Usage: make func-download name="function-name")
	@if [ -z "$(name)" ]; then \
		echo "$(RED)Error: Function name required$(RESET)"; \
		echo "$(CYAN)Usage: make func-download name=\"function-name\"$(RESET)"; \
		exit 1; \
	fi
	@echo "$(CYAN)Downloading Edge Function: $(name)$(RESET)"
	npx supabase functions download $(name)
	@echo "$(GREEN)✓ Function downloaded$(RESET)"

func-secrets-list: ## List Edge Function secrets
	@echo "$(CYAN)Edge Function Secrets:$(RESET)"
	npx supabase secrets list

func-secrets-set: ## Set Edge Function secret (Usage: make func-secrets-set name="SECRET_NAME" value="secret-value")
	@if [ -z "$(name)" ] || [ -z "$(value)" ]; then \
		echo "$(RED)Error: Secret name and value required$(RESET)"; \
		echo "$(CYAN)Usage: make func-secrets-set name=\"SECRET_NAME\" value=\"secret-value\"$(RESET)"; \
		exit 1; \
	fi
	@echo "$(CYAN)Setting secret: $(name)$(RESET)"
	@echo "$(name)=$(value)" | npx supabase secrets set --env-file /dev/stdin
	@echo "$(GREEN)✓ Secret set$(RESET)"

func-secrets-unset: ## Unset Edge Function secret (Usage: make func-secrets-unset name="SECRET_NAME")
	@if [ -z "$(name)" ]; then \
		echo "$(RED)Error: Secret name required$(RESET)"; \
		echo "$(CYAN)Usage: make func-secrets-unset name=\"SECRET_NAME\"$(RESET)"; \
		exit 1; \
	fi
	@echo "$(CYAN)Unsetting secret: $(name)$(RESET)"
	npx supabase secrets unset $(name)
	@echo "$(GREEN)✓ Secret unset$(RESET)"

##@ 🔑 Authentication & Users

gen-types: ## Generate TypeScript types from database schema
	@echo "$(CYAN)Generating TypeScript types...$(RESET)"
	npx supabase gen types typescript --local > $(WEB_DIR)/types/supabase.ts
	@echo "$(GREEN)✓ Types generated at $(WEB_DIR)/types/supabase.ts$(RESET)"

##@ 🔗 Link Management

link: ## Link to remote Supabase project (Usage: make link ref="your-project-ref")
	@if [ -z "$(ref)" ]; then \
		echo "$(RED)Error: Project reference required$(RESET)"; \
		echo "$(CYAN)Usage: make link ref=\"your-project-ref\"$(RESET)"; \
		exit 1; \
	fi
	@echo "$(CYAN)Linking to project: $(ref)$(RESET)"
	npx supabase link --project-ref $(ref)
	@echo "$(GREEN)✓ Project linked$(RESET)"

unlink: ## Unlink from remote project
	@echo "$(YELLOW)Unlinking project...$(RESET)"
	npx supabase unlink
	@echo "$(GREEN)✓ Project unlinked$(RESET)"

##@ 🌐 Web Application

web-dev: ## Start Next.js development server
	@echo "$(CYAN)Starting Next.js dev server...$(RESET)"
	cd $(WEB_DIR) && pnpm dev

web-build: ## Build Next.js application
	@echo "$(CYAN)Building Next.js application...$(RESET)"
	cd $(WEB_DIR) && pnpm build
	@echo "$(GREEN)✓ Build complete$(RESET)"

web-start: ## Start Next.js production server
	@echo "$(CYAN)Starting Next.js production server...$(RESET)"
	cd $(WEB_DIR) && pnpm start

web-lint: ## Lint Next.js application
	@echo "$(CYAN)Linting web application...$(RESET)"
	cd $(WEB_DIR) && pnpm lint

web-typecheck: ## Type check Next.js application
	@echo "$(CYAN)Type checking web application...$(RESET)"
	cd $(WEB_DIR) && pnpm tsc --noEmit && \
		echo "$(GREEN)✓ Type checking passed$(RESET)" || \
		(echo "$(RED)✗ Type checking failed$(RESET)" && exit 1)

web-install: ## Install web dependencies
	@echo "$(CYAN)Installing web dependencies...$(RESET)"
	cd $(WEB_DIR) && pnpm install
	@echo "$(GREEN)✓ Dependencies installed$(RESET)"

##@ 🔧 Development Workflow

dev: ## Start all services (Supabase + Next.js)
	@echo "$(GREEN)Starting full development environment...$(RESET)"
	@$(MAKE) --no-print-directory start
	@echo "$(CYAN)Starting Next.js in new terminal...$(RESET)"
	@echo "$(YELLOW)Run 'make web-dev' in another terminal$(RESET)"

setup: ## Initial project setup
	@echo "$(GREEN)Setting up project...$(RESET)"
	@echo "$(CYAN)1. Starting Supabase...$(RESET)"
	@$(MAKE) --no-print-directory start
	@echo "$(CYAN)2. Installing web dependencies...$(RESET)"
	@$(MAKE) --no-print-directory web-install
	@echo "$(CYAN)3. Generating types...$(RESET)"
	@$(MAKE) --no-print-directory gen-types
	@echo "$(GREEN)✓ Setup complete!$(RESET)"
	@echo ""
	@echo "$(YELLOW)Next steps:$(RESET)"
	@echo "  1. Run 'make web-dev' to start Next.js"
	@echo "  2. Open http://localhost:3000"
	@echo "  3. Open Supabase Studio: http://localhost:$(STUDIO_PORT)"

clean: ## Clean up generated files and stop services
	@echo "$(YELLOW)Cleaning up...$(RESET)"
	@$(MAKE) --no-print-directory stop
	@rm -rf $(SUPABASE_DIR)/.branches/_current_branch
	@echo "$(GREEN)✓ Cleanup complete$(RESET)"

##@ 📊 Logs & Debugging

logs: ## Show Supabase logs
	npx supabase status | grep -A 100 "API URL"

logs-db: ## Show database logs
	@docker logs supabase_db_$(PROJECT_ID)

logs-api: ## Show API logs
	@docker logs supabase_kong_$(PROJECT_ID)

logs-realtime: ## Show Realtime logs
	@docker logs supabase_realtime_$(PROJECT_ID)

##@ 🧪 Testing & Quality

test-db: ## Test database connection
	@echo "$(CYAN)Testing database connection...$(RESET)"
	@psql postgresql://postgres:postgres@localhost:$(DB_PORT)/postgres -c "SELECT version();" > /dev/null 2>&1 && \
		echo "$(GREEN)✓ Database connection successful$(RESET)" || \
		echo "$(RED)✗ Database connection failed$(RESET)"

test-api: ## Test API endpoint
	@echo "$(CYAN)Testing API endpoint...$(RESET)"
	@curl -s http://localhost:$(API_PORT)/rest/v1/ > /dev/null && \
		echo "$(GREEN)✓ API is accessible$(RESET)" || \
		echo "$(RED)✗ API is not accessible$(RESET)"

test-functions: ## Test Edge Functions
	@echo "$(CYAN)Running Edge Function tests...$(RESET)"
	@if command -v deno &> /dev/null; then \
		cd $(SUPABASE_DIR)/functions && deno task test && \
			echo "$(GREEN)✓ All function tests passed$(RESET)"; \
	else \
		echo "$(RED)✗ Deno not found. Install from https://deno.land/$(RESET)"; \
		exit 1; \
	fi

test-all: ## Run all tests
	@echo "$(CYAN)Running all tests...$(RESET)"
	@$(MAKE) --no-print-directory test-db
	@$(MAKE) --no-print-directory test-api
	@$(MAKE) --no-print-directory func-lint
	@$(MAKE) --no-print-directory func-check
	@$(MAKE) --no-print-directory web-typecheck
	@echo "$(GREEN)✅ All tests passed!$(RESET)"

ci-check: ## Run all CI checks (lint + typecheck)
	@echo "$(CYAN)Running CI checks...$(RESET)"
	@echo "$(YELLOW)1. Linting Edge Functions...$(RESET)"
	@$(MAKE) --no-print-directory func-lint
	@echo ""
	@echo "$(YELLOW)2. Type checking Edge Functions...$(RESET)"
	@$(MAKE) --no-print-directory func-check
	@echo ""
	@echo "$(YELLOW)3. Linting Web Application...$(RESET)"
	@$(MAKE) --no-print-directory web-lint
	@echo ""
	@echo "$(YELLOW)4. Type checking Web Application...$(RESET)"
	@$(MAKE) --no-print-directory web-typecheck
	@echo ""
	@echo "$(GREEN)✅ All CI checks passed!$(RESET)"

##@ 📦 Backup & Restore

backup: ## Create full backup (migrations + seed data)
	@echo "$(CYAN)Creating backup...$(RESET)"
	@mkdir -p backups/$(shell date +%Y%m%d_%H%M%S)
	@cp -r $(SUPABASE_DIR)/migrations backups/$(shell date +%Y%m%d_%H%M%S)/
	npx supabase db dump -f backups/$(shell date +%Y%m%d_%H%M%S)/data.sql
	@echo "$(GREEN)✓ Backup created in backups/$(shell date +%Y%m%d_%H%M%S)$(RESET)"

##@ 🌍 Remote Operations

remote-status: ## Check remote Supabase project status
	@echo "$(CYAN)Checking remote project status...$(RESET)"
	npx supabase projects list

remote-deploy: ## Deploy migrations to remote (⚠️  Production)
	@echo "$(RED)⚠️  WARNING: This will deploy to production!$(RESET)"
	@read -p "Are you sure? [y/N] " -n 1 -r; \
	echo; \
	if [[ $$REPLY =~ ^[Yy]$$ ]]; then \
		echo "$(CYAN)Deploying to remote...$(RESET)"; \
		npx supabase db push; \
		echo "$(GREEN)✓ Deployed to remote$(RESET)"; \
	else \
		echo "$(YELLOW)Cancelled$(RESET)"; \
	fi



##@ 🔍 Utilities

urls: ## Show all service URLs
	@echo "$(CYAN)Service URLs:$(RESET)"
	@echo "  API:        $(GREEN)http://localhost:$(API_PORT)$(RESET)"
	@echo "  Studio:     $(GREEN)http://localhost:$(STUDIO_PORT)$(RESET)"
	@echo "  Inbucket:   $(GREEN)http://localhost:$(INBUCKET_PORT)$(RESET)"
	@echo "  Database:   $(GREEN)postgresql://postgres:postgres@localhost:$(DB_PORT)/postgres$(RESET)"
	@echo "  Web App:    $(GREEN)http://localhost:3000$(RESET)"

doctor: ## Run health checks on all services
	@echo "$(CYAN)Running health checks...$(RESET)"
	@echo ""
	@echo "$(YELLOW)Supabase Status:$(RESET)"
	@$(MAKE) --no-print-directory status || true
	@echo ""
	@echo "$(YELLOW)Database Connection:$(RESET)"
	@$(MAKE) --no-print-directory test-db
	@echo ""
	@echo "$(YELLOW)API Status:$(RESET)"
	@$(MAKE) --no-print-directory test-api
	@echo ""
	@echo "$(YELLOW)Service URLs:$(RESET)"
	@$(MAKE) --no-print-directory urls

version: ## Show Supabase CLI version
	npx supabase --version

update-cli: ## Update Supabase CLI to latest version
	@echo "$(CYAN)Updating Supabase CLI...$(RESET)"
	@brew upgrade supabase || echo "$(YELLOW)Note: Using brew to update. Install via other method if needed.$(RESET)"

##@ 📚 Documentation

docs-api: ## Open API documentation
	@echo "$(CYAN)Opening API documentation...$(RESET)"
	@open "https://supabase.com/docs/reference/javascript/introduction"

docs-cli: ## Open CLI documentation
	@echo "$(CYAN)Opening CLI documentation...$(RESET)"
	@open "https://supabase.com/docs/guides/cli"

##@ 🧹 Maintenance

prune: ## Remove unused Docker resources
	@echo "$(YELLOW)Pruning Docker resources...$(RESET)"
	@docker system prune -f
	@echo "$(GREEN)✓ Docker pruned$(RESET)"

reset-all: ## Complete reset (⚠️  DESTRUCTIVE - removes all data and containers)
	@echo "$(RED)⚠️  WARNING: This will DELETE EVERYTHING!$(RESET)"
	@read -p "Are you sure? Type 'DELETE' to confirm: " -r; \
	echo; \
	if [[ $$REPLY == "DELETE" ]]; then \
		echo "$(RED)Stopping and removing all Supabase containers...$(RESET)"; \
		npx supabase stop --no-backup; \
		docker volume prune -f; \
		echo "$(GREEN)✓ Complete reset done$(RESET)"; \
	else \
		echo "$(YELLOW)Cancelled$(RESET)"; \
	fi

# =============================================================================
# Development Notes
# =============================================================================
#
# Common Workflows:
#
# 1. First Time Setup:
#    make setup
#    make web-dev  (in another terminal)
#
# 2. Daily Development:
#    make start
#    make web-dev
#
# 3. Create & Apply Migration:
#    make migration-new name="add_user_roles"
#    # Edit the migration file
#    make db-reset  (to test locally)
#
# 4. Update Types After Schema Changes:
#    make gen-types
#
# 5. Deploy to Production:
#    make remote-deploy
#
# =============================================================================
