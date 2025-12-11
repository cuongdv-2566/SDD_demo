# Supabase Makefile Quick Reference Guide

## 📖 Overview

This Makefile provides a comprehensive set of commands to manage your Supabase local development environment, database operations, migrations, and Next.js web application.

## 🚀 Quick Start

### First Time Setup
```bash
# Complete initial setup (starts Supabase, installs deps, generates types)
make setup

# Then in another terminal, start Next.js
make web-dev
```

### Daily Development
```bash
# Start Supabase
make start

# Start Next.js (in another terminal)
make web-dev

# Check status
make status
```

## 📋 Command Categories

### 🚀 Supabase Service Management

| Command | Description |
|---------|-------------|
| `make start` | Start all Supabase services locally |
| `make stop` | Stop all Supabase services |
| `make restart` | Restart all services |
| `make status` | Check if services are running |

**Example:**
```bash
make start
# Output: Starting Supabase... Studio available at http://localhost:54323
```

---

### 🗄️ Database Management

| Command | Description |
|---------|-------------|
| `make db-reset` | Reset database to clean state (with confirmation) |
| `make db-push` | Push local schema to remote database |
| `make db-pull` | Pull remote schema to local |
| `make db-diff` | Generate migration from local/remote differences |
| `make db-lint` | Check database for issues |
| `make db-dump` | Export database to SQL file |
| `make db-seed` | Apply seed data |

**Examples:**
```bash
# Reset database and apply migrations + seeds
make db-reset

# Generate migration file from changes
make db-diff

# Pull production schema
make db-pull
```

---

### 📝 Migration Management

| Command | Description |
|---------|-------------|
| `make migration-new name="migration_name"` | Create new migration file |
| `make migration-list` | List all migrations |
| `make migration-status` | Show applied vs pending migrations |
| `make migration-up` | Apply pending migrations |
| `make migration-down` | ✅ **Rollback with auto-backup** (SAFE) |
| `make migration-down last=N` | ✅ Rollback N migrations with auto-backup |
| `make migration-down-unsafe` | ⚠️ Rollback WITHOUT backup (dangerous) |
| `make migration-squash version="timestamp"` | Combine migrations into one |
| `make migration-repair` | Fix migration history |

**Examples:**
```bash
# Create new migration
make migration-new name="add_user_roles"

# Check migration status
make migration-status

# Apply migrations
make migration-up

# ✅ SAFE: Rollback with automatic backup
make migration-down

# ⚠️ UNSAFE: Rollback without backup (only for empty DBs)
make migration-down-unsafe

# Rollback last 3 migrations
make migration-down last=3

# List all migrations
make migration-list
```

**See also:** [Migration Rollback Guide](./MIGRATION_ROLLBACK_GUIDE.md) for detailed rollback workflows.

---

### 🔑 Type Generation

| Command | Description |
|---------|-------------|
| `make gen-types` | Generate TypeScript types from database schema |

**Example:**
```bash
# After schema changes, regenerate types
make gen-types
# Output: Types generated at web/types/supabase.ts
```

**Usage in TypeScript:**
```typescript
import { Database } from '@/types/supabase'

type Profile = Database['public']['Tables']['profiles']['Row']
```

---

### 🔗 Link Management

| Command | Description |
|---------|-------------|
| `make link ref="project-ref"` | Link to remote Supabase project |
| `make unlink` | Unlink from remote project |

**Example:**
```bash
# Link to your production project
make link ref="abcdefghijklmnop"
```

---

### 🌐 Web Application (Next.js)

| Command | Description |
|---------|-------------|
| `make web-dev` | Start Next.js dev server |
| `make web-build` | Build for production |
| `make web-start` | Start production server |
| `make web-lint` | Run ESLint |
| `make web-install` | Install dependencies |

**Examples:**
```bash
# Development
make web-dev

# Production build
make web-build
make web-start
```

---

### ⚡ Edge Functions Management

| Command | Description |
|---------|-------------|
| `make func-list` | List all Edge Functions |
| `make func-new name="function-name"` | Create new Edge Function |
| `make func-serve name="function-name"` | Serve specific function locally |
| `make func-serve-all` | Serve all functions locally |
| `make func-deploy name="function-name"` | Deploy specific function |
| `make func-deploy-all` | Deploy all functions |
| `make func-delete name="function-name"` | Delete function (with confirmation) |
| `make func-logs name="function-name"` | View function logs |
| `make func-test name="function-name" data='...'` | Test function with curl |
| `make func-download name="function-name"` | Download function from remote |
| `make func-secrets-list` | List all function secrets |
| `make func-secrets-set name="KEY" value="val"` | Set a secret |
| `make func-secrets-unset name="KEY"` | Unset a secret |

**Examples:**
```bash
# Create new function
make func-new name="send-email"

# Test locally
make func-serve name="send-email"
make func-test name="send-email" data='{"to":"user@example.com"}'

# Deploy to production
make func-deploy name="send-email"

# Monitor logs
make func-logs name="send-email"

# Set secrets
make func-secrets-set name="SENDGRID_API_KEY" value="SG.xxxxx"
```

**See also:** [Edge Functions Guide](./EDGE_FUNCTIONS_GUIDE.md) for detailed examples and workflows.

---

### 🔧 Development Workflow

| Command | Description |
|---------|-------------|
| `make dev` | Start Supabase (Next.js separate) |
| `make setup` | Complete initial project setup |
| `make clean` | Stop services and clean temp files |

---

### 📊 Logs & Debugging

| Command | Description |
|---------|-------------|
| `make logs` | Show all Supabase logs |
| `make logs-db` | Show PostgreSQL logs |
| `make logs-api` | Show API (Kong) logs |
| `make logs-realtime` | Show Realtime server logs |

**Example:**
```bash
# Debug database issues
make logs-db
```

---

### 🧪 Testing & Quality

| Command | Description |
|---------|-------------|
| `make test-db` | Test database connectivity |
| `make test-api` | Test API endpoint |
| `make test-all` | Run all tests |

**Example:**
```bash
# Quick health check
make test-all
```

---

### 📦 Backup & Restore

| Command | Description |
|---------|-------------|
| `make backup` | Create timestamped backup |

**Example:**
```bash
# Backup before major changes
make backup
# Output: Backup created in backups/20251111_143022/
```

---

### 🌍 Remote Operations

| Command | Description |
|---------|-------------|
| `make remote-status` | Check remote project status |
| `make remote-deploy` | Deploy migrations to production |

**Example:**
```bash
# Deploy to production (with confirmation)
make remote-deploy
```

**Note:** Edge Functions deployment is covered in the Edge Functions section above.

---

### 🔍 Utilities

| Command | Description |
|---------|-------------|
| `make urls` | Display all service URLs |
| `make doctor` | Run comprehensive health checks |
| `make version` | Show Supabase CLI version |
| `make update-cli` | Update Supabase CLI |
| `make info` | Show project configuration |

**Example:**
```bash
# Get all URLs at once
make urls

# Full system check
make doctor
```

---

### 🧹 Maintenance

| Command | Description |
|---------|-------------|
| `make prune` | Clean Docker resources |
| `make reset-all` | Complete destructive reset |

---

## 🎯 Common Workflows

### 1. **Starting a New Day**
```bash
make start          # Start Supabase
make status         # Verify it's running
make web-dev        # Start Next.js (separate terminal)
```

### 2. **Creating a New Feature with Database Changes**
```bash
# Create migration
make migration-new name="add_comments_table"

# Edit the migration file in supabase/migrations/

# Test locally
make db-reset

# Generate TypeScript types
make gen-types

# Develop your feature...

# Deploy to production
make remote-deploy
```

### 3. **Syncing with Remote Database**
```bash
# Pull latest schema from production
make db-pull

# Reset local database with new schema
make db-reset

# Update types
make gen-types
```

### 4. **Debugging Issues**
```bash
# Check overall status
make doctor

# View specific logs
make logs-db
make logs-api

# Test connections
make test-all
```

### 5. **Before Going to Production**
```bash
# Create backup
make backup

# Lint database
make db-lint

# Build and test web app
make web-build
make web-start

# Deploy
make remote-deploy
```

### 6. **Complete Reset (Nuclear Option)**
```bash
# If everything is broken
make reset-all
make setup
```

### 7. **Working with Edge Functions**
```bash
# Create a new function
make func-new name="process-webhook"

# Edit the function: supabase/functions/process-webhook/index.ts

# Set required secrets
make func-secrets-set name="WEBHOOK_SECRET" value="your-secret"

# Serve and test locally
make func-serve name="process-webhook"

# In another terminal
make func-test name="process-webhook" data='{"event":"test"}'

# Deploy to production
make func-deploy name="process-webhook"

# Monitor logs
make func-logs name="process-webhook"
```

### 8. **Rolling Back Migrations (Without Reset)**
```bash
# Scenario: Applied a bad migration, need to undo it

# Check current migration status
make migration-status

# Rollback last migration
make migration-down

# Or rollback multiple migrations
make migration-down last=3

# Fix the migration file
# Edit: supabase/migrations/TIMESTAMP_migration_name.sql

# Reapply the fixed migration
make migration-up

# Verify
make migration-status

# Update types if schema changed
make gen-types
```

**See also:** [MIGRATION_ROLLBACK_GUIDE.md](./MIGRATION_ROLLBACK_GUIDE.md) for detailed rollback workflows.

---

## 🌟 Pro Tips

### 1. **Chain Commands**
```bash
# Reset DB and regenerate types in one line
make db-reset && make gen-types
```

### 2. **Background Processes**
```bash
# Run web dev in background
make web-dev &
```

### 3. **Quick Status Check**
```bash
# Alias for common command
alias sb='make status'
alias sbstart='make start'
```

### 4. **Check Before Destructive Operations**
Always run with confirmation prompts:
- `make db-reset` - Asks for confirmation
- `make remote-deploy` - Asks for confirmation
- `make reset-all` - Requires typing "DELETE"

### 5. **Environment Variables**
Create `.env.local` in web directory:
```bash
NEXT_PUBLIC_SUPABASE_URL=http://localhost:54321
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
```

Get keys from:
```bash
make status
```

---

## 🔧 Customization

### Modify Ports
Edit `Makefile` variables:
```makefile
DB_PORT := 54322
API_PORT := 54321
STUDIO_PORT := 54323
```

### Add Custom Commands
Add to the Makefile:
```makefile
my-command: ## Description of my command
	@echo "Running my command"
	# Your commands here
```

---

## 🆘 Troubleshooting

### Services won't start
```bash
make doctor          # Check status
make stop           # Force stop
docker ps -a        # Check Docker containers
make start          # Restart
```

### Database connection fails
```bash
make test-db        # Test connection
make logs-db        # Check logs
make db-reset       # Reset if corrupted
```

### Migrations out of sync
```bash
make migration-repair
make db-reset
```

### Types not updating
```bash
make gen-types
# Check: web/types/supabase.ts
```

### Docker issues
```bash
make prune          # Clean Docker
docker system df    # Check disk usage
```

---

## 📚 Additional Resources

- **Supabase Docs**: [supabase.com/docs](https://supabase.com/docs)
- **CLI Reference**: `make docs-cli`
- **API Reference**: `make docs-api`

---

## 🎓 Learning Path

1. ✅ Start with `make help`
2. ✅ Run `make setup` for first-time setup
3. ✅ Practice `make start` / `make stop`
4. ✅ Create a test migration with `make migration-new`
5. ✅ Generate types with `make gen-types`
6. ✅ Link to remote with `make link`
7. ✅ Deploy with `make remote-deploy`

---

## 💡 Best Practices

1. **Always backup before major changes**: `make backup`
2. **Test migrations locally first**: `make db-reset`
3. **Keep types in sync**: Run `make gen-types` after schema changes
4. **Check status regularly**: `make status` or `make doctor`
5. **Use descriptive migration names**: `make migration-new name="add_user_preferences"`
6. **Review diffs before deploying**: `make db-diff`

---

**Happy coding! 🚀**

For help: `make help`
