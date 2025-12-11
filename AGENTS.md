# Agent Guidelines for Supabase + Next.js Project

## Architecture Overview

### Tech Stack
- **Frontend**: Next.js 16 (App Router) + React 19 + TypeScript
- **Backend**: Supabase (PostgreSQL 17 + PostgREST + GoTrue Auth)
- **Styling**: TailwindCSS 4 + clsx
- **Validation**: Zod + react-hook-form
- **Dev Tools**: pnpm, Docker, Supabase CLI, Makefile

### Project Structure
```
web/app/
├── (auth)/           # Auth pages (login, signup, reset-password)
├── account/          # User account (profile, settings, security)
├── articles/         # Article CRUD + listing (main feature)
└── auth/confirm/     # Email confirmation callback

web/components/
├── articles/         # Article-specific components
├── auth/             # Auth forms & error handling
├── layout/           # Header, Footer, AuthLayout
├── profile/          # Profile cards, avatar upload
└── ui/               # Reusable UI components (Button, Input, etc.)

web/lib/
├── validations/      # Zod schemas (auth, article, common)
└── utils/            # Helpers (cn, slugify, errors, redirects)

web/utils/supabase/   # Supabase clients (client, server, middleware)
```

### Key Architectural Patterns
1. **Server Actions**: Data mutations via `'use server'` functions in `actions.ts` files
2. **Client Components**: Interactive UI marked with `'use client'`
3. **Type Safety**: Database types auto-generated from schema (`make gen-types`)
4. **Row Level Security**: Database-level access control (see migrations)
5. **Middleware Auth**: Automatic JWT refresh on every request
6. **Validation Flow**: Zod schema → react-hook-form → Server Action validation

## Build/Lint/Test Commands
- **Build**: `cd web && pnpm build` or `make web-build`
- **Lint**: `cd web && pnpm lint` or `make web-lint`
- **Dev**: `cd web && pnpm dev` or `make web-dev`
- **No test framework** - Project uses no test files currently

## Database & Types
- **Generate types**: `make gen-types` (generates types/supabase.ts from DB schema)
- **Migration**: `make migration-new name="description"` then edit in supabase/migrations/
- **Reset DB**: `make db-reset` to apply all migrations locally

## Code Style Guidelines

### File Structure & Imports
- Use absolute imports with `@/` prefix (e.g., `@/components/ui/Button`)
- Import order: external packages → internal modules → types → styles
- Group related imports (e.g., all validation imports together)

### TypeScript & Types
- Use **strict mode** (`tsconfig.json` has `"strict": true`)
- Prefer `type` over `interface` for simple object types
- Export inferred types from Zod schemas: `type Foo = z.infer<typeof fooSchema>`
- Use `async/await` with proper error handling (no `.then()` chains)
- Server components: `params` must be `Promise<{}>` (Next.js 15+ requirement)

### File Headers & Documentation
- Add JSDoc comment at top of each file: `/** Brief description */`
- Use JSDoc for public functions: `/** @param {Type} name - description */`

### Naming Conventions

#### Frontend (Next.js/TypeScript)
- **Files**: kebab-case for pages/actions, PascalCase for components
- **Functions**: camelCase for utilities, PascalCase for React components
- **Constants**: SCREAMING_SNAKE_CASE for error codes/enums

#### Backend (Supabase/PostgreSQL)
- **Edge Functions**: kebab-case (e.g., `process-batch-job`, `send-notification`)
- **Shared Modules**: Prefix with `_` (e.g., `_shared/supabaseClient.ts`)
- **Database Tables**: snake_case (e.g., `batch_upload_jobs`, `user_profiles`)
- **Database Functions**: snake_case (e.g., `process_batch_jobs_from_queue()`)
- **RLS Policies**: Descriptive sentences (e.g., `"Users can view their own data"`)
- **Environment Variables**: SCREAMING_SNAKE_CASE with prefixes:
  - `NEXT_PUBLIC_*` = Safe to expose in browser
  - No prefix = Server-side only

### React & Next.js Patterns
- Server Actions: Mark with `'use server'` directive at top
- Client Components: Mark with `'use client'` only when needed
- Validation: Use Zod schemas from `@/lib/validations`
- Forms: Use `react-hook-form` + `zodResolver` for validation
- Styling: TailwindCSS with `clsx` utility via `@/lib/utils/cn`

### Error Handling
- Return `{ error: string }` or `{ success: true }` from server actions
- Use structured error objects from `@/lib/utils/errors`
- Log errors with `console.error()` before returning user-friendly messages
- Validate all inputs with Zod schemas before processing

### Supabase Patterns

#### Client Initialization
- **Browser Client**: Use `createClient()` from `@/utils/supabase/client` (uses ANON_KEY)
- **Server Client**: Use `createClient()` from `@/utils/supabase/server` (uses ANON_KEY + cookies)
- **Middleware Client**: Use pattern from `middleware.ts` for auth refresh
- **NEVER** use SERVICE_ROLE_KEY in client-side code

#### Authentication & Data Access
- Always check auth: `const { data: { user } } = await supabase.auth.getUser()`
- Return early on auth/permission failures
- Use `revalidatePath()` after mutations to update cached data
- Add explicit filters with RLS: `.eq('user_id', userId)` (RLS is security, not filtering)

#### RLS Performance Optimization
- Always specify role with `TO authenticated` or `TO anon` in policies
- Check for NULL: `auth.uid() IS NOT NULL AND auth.uid() = user_id`
- Create indexes on RLS columns: `CREATE INDEX idx_table_user_id ON table(user_id)`
- Add client-side filters explicitly (don't rely solely on RLS for filtering)
- Use security definer functions for complex authorization checks

#### Error Handling
- Supabase operations return `{ data, error }` - always check error first
- Log errors with `console.error()` before returning user-friendly messages
- Use try-catch for async operations
- Return structured error objects: `{ error: string }` or `{ success: true, data }`

### General Best Practices
- Prefer functional components over class components
- Keep functions pure and side-effect free when possible
- Use async/await with try-catch for error boundaries
- No unused imports or variables (enforced by ESLint)

## Common Workflows

### Adding a New Feature
1. **Database**: `make migration-new name="add_feature"` → Edit SQL → `make db-reset`
2. **Types**: `make gen-types` to update TypeScript types
3. **Server Actions**: Create `actions.ts` with `'use server'` + Zod validation
4. **Components**: Create UI components (mark client-side with `'use client'`)
5. **Validation**: Add Zod schema to `lib/validations/`
6. **Test**: `make web-dev` and test locally

### Working with Articles (Example Feature)
- **List**: `app/articles/page.tsx` → Server Component fetches data
- **View**: `app/articles/[slug]/page.tsx` → Client component fetches via browser
- **Create**: `app/articles/new/` → Form + Server Action
- **Edit**: `app/articles/[slug]/edit/` → Form + Update/Delete actions
- **Tags**: Many-to-many via `article_tags` junction table

### Database Security Pattern
```typescript
// 1. Check auth first
const { data: { user } } = await supabase.auth.getUser()
if (!user) return { error: 'Unauthorized' }

// 2. Validate input
const validation = schema.safeParse(input)
if (!validation.success) return { error: validation.error }

// 3. Check ownership (if needed)
const { data } = await supabase.from('articles').select('author_id').eq('id', id).single()
if (data.author_id !== user.id) return { error: 'Forbidden' }

// 4. Perform operation + revalidate cache
const { error } = await supabase.from('articles').update(...)
if (!error) revalidatePath('/articles')
```

## Microblog CMS Implementation Patterns

The microblog CMS feature (001-microblog-cms) established several key patterns for content management systems. Use these patterns as reference for similar features.

### Tag Normalization & Deduplication

**Problem**: User input like `["React", "react", "REACT"]` creates duplicate tags.

**Solution**: Normalize and deduplicate before processing.

```typescript
// ❌ Bad - allows duplicates
const normalizedTags = tags.map((tag) => tag.toLowerCase().trim())

// ✅ Good - removes duplicates
const normalizedTags = [...new Set(tags.map((tag) => tag.toLowerCase().trim()))]
```

**Key principles**:
- Lowercase conversion prevents case duplicates
- Whitespace trimming prevents spacing duplicates
- `Set` deduplication prevents multiple identical inserts
- Prevents PRIMARY KEY violations in junction tables

### Slug Generation

**Pattern**: URL-friendly identifiers for posts and tags.

```typescript
function generateSlug(title: string): string {
  return title
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '') // Remove special chars
    .replace(/\s+/g, '-')      // Replace spaces with hyphens
    .replace(/-+/g, '-')       // Replace multiple hyphens with single
    .slice(0, 200)             // Limit length
}
```

**Usage**:
- Generate on create: `const slug = generateSlug(title)`
- Regenerate on update if title changes
- Store in database with unique constraint
- Use for URL routing: `/posts/[slug]`

### Junction Table Pattern (Many-to-Many)

**Use case**: Posts can have multiple tags, tags can belong to multiple posts.

**Database schema**:
```sql
CREATE TABLE post_tags (
  post_id UUID NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  tag_id UUID NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  PRIMARY KEY (post_id, tag_id)
);
```

**Application pattern**:
```typescript
// Find or create tag
const { data: existingTag } = await supabase
  .from('tags')
  .select('id')
  .eq('slug', tagSlug)
  .single()

let tagId: string
if (existingTag) {
  tagId = existingTag.id // Reuse existing
} else {
  // Create new tag
  const { data: newTag } = await supabase
    .from('tags')
    .insert({ name: tagName, slug: tagSlug })
    .select('id')
    .single()
  tagId = newTag.id
}

// Link to post
await supabase.from('post_tags').insert({
  post_id: post.id,
  tag_id: tagId,
})
```

**Key principles**:
- Composite primary key prevents duplicates
- CASCADE delete cleans up relationships
- Reuse existing tags (don't create duplicates)
- Handle errors gracefully with `continue` to skip failed tags

### Comment Moderation Workflow

**Pattern**: Public submission → Pending status → Author moderation → Public display.

**Database statuses**:
```sql
CREATE TYPE comment_status AS ENUM ('pending', 'approved', 'rejected');
```

**RLS policies**:
```sql
-- Public sees approved comments only
-- Post authors see all comments on their posts
CREATE POLICY "comments_select" ON comments
FOR SELECT TO authenticated, anon
USING (
  status = 'approved'
  OR (auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1 FROM posts WHERE posts.id = post_id AND posts.author_id = auth.uid()
  ))
);
```

**Application flow**:
1. **Public submission**: No auth required, status = 'pending'
2. **Author moderation**: Fetch pending comments for author's posts only
3. **Approve/Reject**: Update status + set moderated_at/moderated_by
4. **Public display**: Show only approved comments

**Server action pattern**:
```typescript
// Verify post ownership before moderation
const { data: comment } = await supabase
  .from('comments')
  .select('id, post_id, posts!inner(author_id, slug)')
  .eq('id', comment_id)
  .single()

const post = comment.posts as { author_id: string; slug: string }
if (post.author_id !== user.id) {
  return { error: 'Forbidden. You can only moderate comments on your own posts.' }
}
```

### Pagination Implementation

**Pattern**: Server-side pagination with previous/next controls.

```typescript
const page = Number(params.page) || 1
const postsPerPage = 10
const offset = (page - 1) * postsPerPage

// Fetch posts with limit/offset
const { data: posts } = await supabase
  .from('posts')
  .select('*')
  .eq('status', 'published')
  .order('published_at', { ascending: false })
  .range(offset, offset + postsPerPage - 1)

// Get total count for pagination controls
const { count: totalPosts } = await supabase
  .from('posts')
  .select('*', { count: 'exact', head: true })
  .eq('status', 'published')

const totalPages = totalPosts ? Math.ceil(totalPosts / postsPerPage) : 0
const hasPrevious = page > 1
const hasNext = page < totalPages
```

**UI pattern**:
- Show pagination controls only if `totalPages > 1`
- Disable Previous button when `page === 1`
- Disable Next button when `page === totalPages`
- Display "Page X of Y" counter

### Public vs Authenticated Actions

**Pattern**: Some actions allow anonymous access, most require authentication.

**Public actions** (no auth check):
- `submitComment()` - Anyone can submit comments on published posts
- `getApprovedComments()` - Anyone can read approved comments
- `getPublishedPosts()` - Anyone can view published posts

**Authenticated actions** (require auth):
- All mutations: create, update, delete, publish, unpublish
- Moderation: approve, reject comments
- Private reads: draft posts, pending comments

**Implementation**:
```typescript
// Public action - RLS enforces constraints
export async function submitComment(data: unknown) {
  // No auth.getUser() check
  // RLS ensures comment only on published posts
}

// Authenticated action - explicit check
export async function moderateComment(data: unknown) {
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Unauthorized' }
  // ... verify ownership
}
```

### Form Patterns with react-hook-form

**Pattern**: Uncontrolled inputs with Zod validation for tags field.

**Challenge**: Tags are string array, but HTML input is single string.

**Solution**: Use ref-based input, parse on submit.

```typescript
export function NewPostForm() {
  const tagsInputRef = useRef<HTMLInputElement>(null)
  
  const onSubmit = async (data: FormData) => {
    const tagsString = tagsInputRef.current?.value || ''
    const tags = tagsString
      .split(',')
      .map(t => t.trim())
      .filter(t => t.length > 0)
    
    await createPost({ ...data, tags })
  }
  
  return (
    <form onSubmit={handleSubmit(onSubmit)}>
      <input
        ref={tagsInputRef}
        type="text"
        placeholder="react, typescript, nextjs"
      />
    </form>
  )
}
```

**Why not register('tags')**:
- react-hook-form expects array type
- HTML input produces string type
- Manual parsing provides better control

### Soft Delete Pattern

**Pattern**: Mark records as deleted without physical removal.

**Database**:
```sql
ALTER TABLE posts ADD COLUMN deleted_at TIMESTAMPTZ;
```

**Server action**:
```typescript
export async function deletePost(input: { id: string }) {
  // Soft delete - set timestamp
  await supabase
    .from('posts')
    .update({ deleted_at: new Date().toISOString() })
    .eq('id', id)
}
```

**Queries exclude deleted**:
```typescript
// Filter out soft-deleted posts
.select('*')
.is('deleted_at', null)
```

**Benefits**:
- Data recovery possible
- Audit trail preserved
- Foreign key relationships maintained

### Status Workflow Pattern

**Pattern**: Posts transition through statuses (draft → published → draft).

**Database**:
```sql
CREATE TYPE post_status AS ENUM ('draft', 'published', 'deleted');
```

**Separate actions for transitions**:
```typescript
// Explicit workflow actions
publishPost(id) // draft → published, set published_at
unpublishPost(id) // published → draft, clear published_at
deletePost(id) // any → deleted, set deleted_at
```

**Benefits**:
- Clear intent in code
- Easy to add workflow validation
- Audit trail via timestamps

## Security-First Development

**CRITICAL**: Every feature MUST be secure by default. Security is not optional—it is the foundation of every feature.

### Core Security Principle

Security works in layers. If ANY layer is missing, the feature is **incomplete and insecure**:

1. **Database Grants** - WHO can access the table
2. **Row Level Security (RLS)** - WHICH rows they can see
3. **Input Validation** - WHAT data is allowed
4. **Authentication Checks** - VERIFY who they are
5. **Authorization Checks** - CONFIRM what they can do

### Security Checklist for Every Feature

Before marking any feature complete, verify:

#### Database Security
- [ ] RLS enabled (`ENABLE ROW LEVEL SECURITY`)
- [ ] RLS forced (`FORCE ROW LEVEL SECURITY`)
- [ ] Policies created for ALL operations (SELECT, INSERT, UPDATE, DELETE)
- [ ] Policies specify `TO authenticated` or `TO anon`
- [ ] Policies check `auth.uid() IS NOT NULL`
- [ ] Indexes created on RLS columns
- [ ] Grants match intention (anon = read-only, authenticated = CRUD)
- [ ] Helper functions in `app_private` schema (not `public`)

#### Authentication & Authorization
- [ ] Server actions check `auth.getUser()`
- [ ] Ownership verified before updates/deletes
- [ ] User-specific fields set explicitly (e.g., `author_id`)
- [ ] Inputs validated with Zod
- [ ] Errors sanitized (no internal details leaked)

#### Storage Security
- [ ] All paths use identity prefix (`{userId}/`)
- [ ] RLS policies enforce prefix matching
- [ ] Signed URLs use short TTLs (5-15 minutes)

### New Table Security Template

**ALWAYS** include ALL of these when creating a table:

```sql
-- 1. Create table
CREATE TABLE example (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id),
    data TEXT,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- 2. Enable RLS
ALTER TABLE example ENABLE ROW LEVEL SECURITY;
ALTER TABLE example FORCE ROW LEVEL SECURITY;

-- 3. Create index on RLS columns
CREATE INDEX idx_example_user_id ON example(user_id);

-- 4. Grant permissions
GRANT SELECT, INSERT, UPDATE, DELETE ON example TO authenticated;

-- 5. Create ALL policies
CREATE POLICY "users_select_own" ON example
FOR SELECT TO authenticated
USING (auth.uid() = user_id);

CREATE POLICY "users_insert_own" ON example
FOR INSERT TO authenticated
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "users_update_own" ON example
FOR UPDATE TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "users_delete_own" ON example
FOR DELETE TO authenticated
USING (auth.uid() = user_id);
```

### Server Action Security Template

**ALWAYS** include ALL of these when creating a server action:

```typescript
'use server'

import { z } from 'zod'
import { createClient } from '@/utils/supabase/server'
import { revalidatePath } from 'next/cache'

const exampleSchema = z.object({
  field: z.string().min(1).max(100)
})

export async function createExample(data: unknown) {
  const supabase = createClient()

  // 1. Auth check
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Unauthorized' }

  // 2. Validation
  const validation = exampleSchema.safeParse(data)
  if (!validation.success) return { error: 'Invalid data' }

  // 3. Operation
  const { data: result, error } = await supabase
    .from('example')
    .insert({ ...validation.data, user_id: user.id })
    .select()
    .single()

  if (error) return { error: 'Operation failed' }

  // 4. Revalidate
  revalidatePath('/examples')

  return { success: true, data: result }
}
```

### Edge Functions Patterns

#### Pattern 1: User-Initiated Functions (ANON_KEY + JWT)
For functions called directly by users from browser/mobile:

```typescript
// Use ANON_KEY + forward Authorization header
const authHeader = req.headers.get('authorization')
const supabase = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_ANON_KEY')!,  // Use ANON_KEY
  { global: { headers: { Authorization: authHeader } } }
)

// Verify user authentication
const { data: { user }, error } = await supabase.auth.getUser()
if (error || !user) return unauthorized()

// RLS policies apply automatically
```

**When to use**: User clicks button, called from browser/mobile app, user-specific operations

#### Pattern 2: Background Workers (SERVICE_ROLE_KEY + Secret Auth)
For functions invoked by cron jobs, triggers, or webhooks:

```typescript
// CRITICAL: Verify internal secret (Edge Functions are public endpoints!)
const secret = req.headers.get('x-internal-secret')
const expectedSecret = Deno.env.get('INTERNAL_FUNCTION_SECRET')
if (!secret || secret !== expectedSecret) return unauthorized()

// Use SERVICE_ROLE_KEY (RLS bypassed)
const supabase = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!  // OK for workers
)

// Manually verify authorization (RLS bypassed)
const { data: job } = await supabase
  .from('batch_jobs')
  .select('*')
  .eq('id', jobId)
  .eq('user_id', userId)  // Manual ownership check
  .single()
```

**Configuration** (supabase/config.toml):
```toml
[functions.process-batch-job]
enabled = true
verify_jwt = false  # Use custom secret auth
```

**When to use**: Cron jobs, database triggers, external webhooks, background processing

### Storage Patterns

#### Identity-Prefixed Paths (REQUIRED)
```typescript
// ALWAYS use identity prefix
const path = `${userId}/avatars/image.png`
await supabase.storage.from('avatars').upload(path, file)
```

#### RLS Policy for Storage
```sql
CREATE POLICY "user_upload_own_prefix"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'avatars'
  AND (storage.foldername(name))[1] = (auth.uid())::text
);
```

#### Signed URLs
```typescript
// Use SHORT TTLs (5-15 minutes)
const { data } = await supabase.storage
  .from('private')
  .createSignedUrl('file.pdf', 300)  // 5 minutes
```

### Common Security Vulnerabilities to AVOID

1. **SERVICE_ROLE_KEY in Client Code** - NEVER expose service_role key to browser/mobile
2. **Missing RLS Policies** - Enabling RLS without policies = complete lockout
3. **Anon Write Access** - Anon should NEVER have INSERT/UPDATE/DELETE
4. **Missing Input Validation** - ALWAYS validate with Zod before database operations
5. **Helpers in Public Schema** - Move internal helpers to `app_private` schema
6. **Missing Role in Policies** - Always specify `TO authenticated` or `TO anon`
7. **Storage Without Identity Prefix** - Always use `{userId}/` prefix in storage paths
8. **Long-lived Signed URLs** - Use 5-15 minute TTLs for sensitive files
9. **Missing Secret Verification** - Background Edge Functions must verify internal secret
10. **No Indexes on RLS Columns** - Create indexes for performance

### Development Conventions Documentation

For comprehensive guidance, see:
- **Security Guide**: `docs/AI_AGENT_SECURITY_GUIDE.md` - Security patterns and vulnerabilities
- **Development Conventions**: `docs/SUPABASE_DEVELOPMENT_CONVENTIONS.md` - Complete implementation guide
- **Security Checklist**: Section 8 of AI_AGENT_SECURITY_GUIDE.md
- **Code Generation Rules**: Section 9 of AI_AGENT_SECURITY_GUIDE.md
- **RLS Best Practices**: Section 3 of SUPABASE_DEVELOPMENT_CONVENTIONS.md
- **Edge Functions**: Section 6 of SUPABASE_DEVELOPMENT_CONVENTIONS.md
- **Testing Patterns**: Section 11 of SUPABASE_DEVELOPMENT_CONVENTIONS.md

## Agentic Workflow

This project uses **two complementary workflow systems** for AI-assisted development:

1. **Spec-Driven Development (`.specify/`)**: Structured, user story-driven feature development with TDD
2. **Thoughts Workflow (`thoughts/`)**: Research, planning, and review for exploratory work

### System 1: Spec-Driven Development (.specify/)

Constitution-based development workflow focused on independently testable user stories and Test-Driven Development.

#### Core Principles

- **User Story First**: Features decomposed into prioritized (P1, P2, P3), independently testable user stories
- **TDD Mandatory**: Tests written → User approved → Tests fail → Then implement
- **Constitution Compliance**: All work validated against project constitution (`.specify/memory/constitution.md`)
- **Incremental Delivery**: Each user story delivers standalone MVP value

#### Workflow Commands

##### `/speckit.new [--short-name <name>] [--number N] <feature_description>`
- **Purpose**: Create new numbered feature branch and specification
- **Process**: 
  - Generates `###-feature-name` branch (auto-increments from existing features)
  - Creates `specs/###-feature-name/spec.md` from template
  - Sets `SPECIFY_FEATURE` environment variable
- **Options**:
  - `--short-name`: Custom 2-4 word branch name
  - `--number`: Manual branch number (overrides auto-detection)
  - `--json`: JSON output for automation
- **Output**: Feature branch + `specs/###-feature/spec.md`
- **Example**: `/speckit.new "Add user authentication with OAuth2" --short-name "user-oauth"`

##### `/speckit.plan`
- **Purpose**: Create implementation plan from approved specification
- **Prerequisites**: Must be on feature branch with `spec.md` completed
- **Process**: Interactive planning with constitution validation
- **Output**: 
  - `plan.md` - Technical approach and project structure
  - `research.md` - Codebase analysis findings
  - `data-model.md` - Entity definitions
  - `contracts/` - API contracts and interfaces
  - `quickstart.md` - User-facing getting started guide
- **Use**: After `spec.md` approved, before implementation

##### `/speckit.tasks`
- **Purpose**: Generate task breakdown from design documents
- **Prerequisites**: `plan.md` and `spec.md` must exist
- **Process**: Creates phase-organized tasks by user story priority
- **Output**: `tasks.md` with:
  - Phase 1: Setup (project initialization)
  - Phase 2: Foundational (blocking infrastructure)
  - Phase 3+: User Stories (P1 → P2 → P3) organized for parallel/sequential work
  - Final Phase: Polish & cross-cutting concerns
- **Task Format**: `[ID] [P?] [Story] Description`
  - `[P]` = Can run in parallel (different files, no dependencies)
  - `[Story]` = User story mapping (US1, US2, US3)
- **Use**: Before implementation, to organize work

#### Specs Directory Structure

```
specs/
├── 001-user-auth/
│   ├── spec.md              # User stories, requirements, success criteria
│   ├── plan.md              # Technical approach, constitution check
│   ├── research.md          # Codebase analysis
│   ├── data-model.md        # Entity definitions
│   ├── quickstart.md        # Getting started guide
│   ├── tasks.md             # Phase-organized task list
│   └── contracts/           # API contracts
├── 002-oauth-integration/
│   └── ...
└── 003-profile-management/
    └── ...
```

#### Workflow Best Practices

1. **Start with Spec**: Always begin with `/speckit.new` → fill `spec.md` → get user approval
2. **Constitution First**: Validate against `.specify/memory/constitution.md` in planning phase
3. **Independent Stories**: Each user story must be testable/deployable independently
4. **TDD Always**: Write tests → ensure failure → implement → ensure pass
5. **Parallel Execution**: Use `[P]` markers in tasks to identify parallelizable work
6. **MVP Iterations**: Implement P1 stories first, validate, then add P2/P3

#### Integration with Security

When using spec-driven development:
- **Spec Phase**: Define security requirements in functional requirements (FR-XXX)
- **Planning Phase**: Plan security implementation (RLS, policies, validation) in `plan.md`
- **Tasks Phase**: Include security checklist items in Phase 2 (Foundational)
- **Implementation Phase**: Follow security templates from AGENTS.md
- **Validation**: Verify security checklist completion before marking story done

#### Common Development Patterns

**New Feature Development**:
```bash
# 1. Create feature
/speckit.new "Add real-time notifications for user actions"

# 2. Fill out spec.md with user stories (P1, P2, P3), get approval

# 3. Generate implementation plan
/speckit.plan

# 4. Fill out plan.md, research.md, data-model.md, get approval

# 5. Generate task breakdown
/speckit.tasks

# 6. Execute tasks.md phase-by-phase:
#    - Setup → Foundational → US1 (P1) → US2 (P2) → US3 (P3) → Polish

# 7. Commit after each user story
/commit

# 8. Review against success criteria
/review
```

**Feature with Multiple Branches**:
```bash
# Multiple developers can work on same spec with different branches
git checkout 004-user-notifications
/speckit.plan  # Uses specs/004-*/spec.md

git checkout -b 004-fix-notification-bug
# Still uses specs/004-user-notifications/ directory
```

### System 2: Thoughts Workflow (thoughts/)

Research-oriented workflow for exploratory work, architecture decisions, and post-implementation validation.

#### Workflow Commands

##### `/research [ticket-file] [additional-context]`
- **Purpose**: Comprehensive codebase and documentation analysis
- **Process**: Spawns specialized agents to explore codebase, searches `thoughts/` for context
- **Output**: `thoughts/research/YYYY-MM-DD_topic.md`
- **Use**: Starting point before implementing any feature or fix

##### `/plan [ticket-file] [research-file]`
- **Purpose**: Create detailed implementation specifications
- **Process**: Interactive planning with phased approach and success criteria
- **Output**: `thoughts/plans/descriptive-name.md`
- **Use**: After research, before implementation

##### `/execute [plan-file]`
- **Purpose**: Implement an approved plan
- **Process**: Sequential phase implementation with verification and progress tracking
- **Output**: Modified source code files
- **Use**: Execute plans with automated verification

##### `/commit`
- **Purpose**: Create meaningful git commits
- **Process**: Reviews changes, drafts descriptive commit messages
- **Output**: Git commit with context-aware message
- **Use**: After implementation to document changes

##### `/review [plan-file]`
- **Purpose**: Validate implementation against plan
- **Process**: Compares implementation to plan, verifies success criteria
- **Output**: `thoughts/reviews/YYYY-MM-DD_review.md`
- **Use**: Final validation after implementation

#### Thoughts Directory Structure

```
thoughts/
├── architecture/     # System design and decisions
├── tickets/         # Work items and feature requests (eng-123.md, bug-456.md)
├── research/        # Analysis findings (YYYY-MM-DD_topic.md)
├── plans/          # Implementation specifications
├── reviews/        # Post-implementation validation
└── archive/        # Outdated documents (excluded from AI searches)
```

**Key Points**:
- All research and reviews use YAML frontmatter with metadata
- Documents are timestamped for temporal context
- `archive/` directory is **excluded** from all AI agent searches
- Cross-reference related documents using markdown links

#### Workflow Best Practices

1. **Start Fresh**: Each workflow phase should begin with a fresh context window for better performance
2. **Sequential Phases**: Follow the order: Research → Plan → Execute → Commit → Review
3. **Interactive Planning**: Iterate on plans before implementation
4. **Document Deviations**: When implementation differs from plan, stop and document why
5. **Archive Aggressively**: Move outdated docs to `archive/` to prevent confusion

#### Common Development Patterns

**Feature Development**:
```
/research thoughts/tickets/feat-123.md
/plan thoughts/tickets/feat-123.md thoughts/research/2025-01-15_feature.md
/execute thoughts/plans/feature-implementation.md
/commit
/review thoughts/plans/feature-implementation.md
```

**Bug Fixes**:
```
/research thoughts/tickets/bug-456.md - focus on root cause
/plan thoughts/tickets/bug-456.md thoughts/research/2025-01-15_bug.md
/execute thoughts/plans/bug-fix.md
/commit
/review thoughts/plans/bug-fix.md
```

### Choosing the Right Workflow

**Use Spec-Driven Development (.specify/) when**:
- Building new features from scratch
- Work can be decomposed into user stories
- TDD is appropriate for the task
- Constitution compliance is required
- Multiple developers need to work independently

**Use Thoughts Workflow (thoughts/) when**:
- Exploratory research needed
- Architecture decisions to document
- Bug investigation and root cause analysis
- Post-implementation validation
- Ad-hoc tasks without formal specs

**Use Both Together**:
1. Research with `/research` → document findings in `thoughts/research/`
2. Create formal spec with `/speckit.new` → reference research in `spec.md`
3. Plan with `/speckit.plan` → link to research findings
4. Execute with `/speckit.tasks` breakdown
5. Validate with `/review` → document in `thoughts/reviews/`

### For More Details

See comprehensive agentic workflow documentation:
- **Workflow**: `docs/agentic/workflow.md` - Complete phase descriptions
- **Commands**: `docs/agentic/commands.md` - Command syntax and usage
- **Thoughts**: `docs/agentic/thoughts.md` - Directory structure and conventions
- **Architecture Docs**: `docs/agentic/architecture.md` - How to document system design
- **Specify Templates**: `.specify/templates/` - Spec, plan, and task templates
- **Specify Scripts**: `.specify/scripts/bash/` - Workflow automation scripts

## Reference Files
- **Architecture**: See `ARCHITECTURE.md` for detailed system design
- **Makefile**: See `MAKEFILE_GUIDE.md` for all available commands
- **Setup**: See `README.md` for initial project setup
- **Specs**: See `thoughts/tickets/` directory for feature specifications
- **Issues**: See `issues/` directory for documented bugs and fixes
- **Agentic Workflow**: See `docs/agentic/` for AI-assisted development workflow

## Issue Documentation Convention

When you fix an issue, document it in the `issues/` directory following this convention:

### File Naming
- Format: `NNN-descriptive-issue-name.md`
- Example: `003-batch-upload-image-urls-not-accessible.md`
- Use three-digit numbers (001, 002, 003, etc.)
- Use kebab-case for descriptions

### Structure for Complex Issues

For issues with extensive documentation, create a subdirectory:

```
issues/
├── NNN-issue-name.md           # Main issue document (required)
└── NNN-issue-name/             # Supporting docs (optional)
    ├── technical-analysis.md   # Deep technical dive
    ├── nextjs-solutions.md     # Framework-specific solutions
    ├── testing-guide.md        # Step-by-step testing
    ├── quick-reference.md      # Quick lookup
    ├── summary.md              # Executive summary
    └── fix-existing-data.sql   # Migration scripts
```

### Issue Document Template

```markdown
# Issue #NNN: Title

**Date:** YYYY-MM-DD
**Status:** Resolved | In Progress | Open
**Severity:** Low | Medium | High | Critical
**Component:** Component/System Name
**Commit:** Git commit hash (if resolved)

---

## Problem Description
- Error message(s)
- Context and impact
- Root cause analysis

## Environment Details
- Versions and configuration
- Dependencies

## Solution
- Files changed
- Code changes with explanations
- Why the solution works

## Testing Steps
- How to verify the fix
- Test scenarios and expected results

## Related Files
- Modified files
- Affected components

## Prevention
- Best practices to avoid recurrence
- Future considerations

## References
- Documentation links
- Related resources

## Checklist
- [ ] Issue identified
- [ ] Solution implemented
- [ ] Tested
- [ ] Documented
```

### After Creating Issue Documentation

1. **Update `issues/README.md`:**
   - Add to Issue Index table
   - Add to appropriate category
   - Update statistics

2. **Commit with descriptive message:**
   ```bash
   git add issues/
   git commit -m "docs(issues): add issue #NNN - descriptive title"
   ```

### Best Practices

- **Be thorough**: Include error messages, root causes, and solutions
- **Be specific**: Link to exact files and line numbers
- **Be helpful**: Add prevention strategies and references
- **Use diagrams**: Architecture diagrams help explain complex issues
- **Include examples**: Show before/after code comparisons
- **Test instructions**: Provide clear steps to verify the fix
- **Cross-reference**: Link to related issues and documentation

<skills_system priority="1">

## Available Skills

<!-- SKILLS_TABLE_START -->
<usage>
When users ask you to perform tasks, check if any of the available skills below can help complete the task more effectively. Skills provide specialized capabilities and domain knowledge.

How to use skills:
- Invoke: Bash("openskills read <skill-name>")
- The skill content will load with detailed instructions on how to complete the task
- Base directory provided in output for resolving bundled resources (references/, scripts/, assets/)

Usage notes:
- Only use skills listed in <available_skills> below
- Do not invoke a skill that is already loaded in your context
- Each skill invocation is stateless
</usage>

<available_skills>

<skill>
<name>algorithmic-art</name>
<description>Creating algorithmic art using p5.js with seeded randomness and interactive parameter exploration. Use this when users request creating art using code, generative art, algorithmic art, flow fields, or particle systems. Create original algorithmic art rather than copying existing artists' work to avoid copyright violations.</description>
<location>global</location>
</skill>

<skill>
<name>brand-guidelines</name>
<description>Applies Anthropic's official brand colors and typography to any sort of artifact that may benefit from having Anthropic's look-and-feel. Use it when brand colors or style guidelines, visual formatting, or company design standards apply.</description>
<location>global</location>
</skill>

<skill>
<name>canvas-design</name>
<description>Create beautiful visual art in .png and .pdf documents using design philosophy. You should use this skill when the user asks to create a poster, piece of art, design, or other static piece. Create original visual designs, never copying existing artists' work to avoid copyright violations.</description>
<location>global</location>
</skill>

<skill>
<name>docx</name>
<description>"Comprehensive document creation, editing, and analysis with support for tracked changes, comments, formatting preservation, and text extraction. When Claude needs to work with professional documents (.docx files) for: (1) Creating new documents, (2) Modifying or editing content, (3) Working with tracked changes, (4) Adding comments, or any other document tasks"</description>
<location>global</location>
</skill>

<skill>
<name>frontend-design</name>
<description>Create distinctive, production-grade frontend interfaces with high design quality. Use this skill when the user asks to build web components, pages, or applications. Generates creative, polished code that avoids generic AI aesthetics.</description>
<location>global</location>
</skill>

<skill>
<name>internal-comms</name>
<description>A set of resources to help me write all kinds of internal communications, using the formats that my company likes to use. Claude should use this skill whenever asked to write some sort of internal communications (status reports, leadership updates, 3P updates, company newsletters, FAQs, incident reports, project updates, etc.).</description>
<location>global</location>
</skill>

<skill>
<name>mcp-builder</name>
<description>Guide for creating high-quality MCP (Model Context Protocol) servers that enable LLMs to interact with external services through well-designed tools. Use when building MCP servers to integrate external APIs or services, whether in Python (FastMCP) or Node/TypeScript (MCP SDK).</description>
<location>global</location>
</skill>

<skill>
<name>pdf</name>
<description>Comprehensive PDF manipulation toolkit for extracting text and tables, creating new PDFs, merging/splitting documents, and handling forms. When Claude needs to fill in a PDF form or programmatically process, generate, or analyze PDF documents at scale.</description>
<location>global</location>
</skill>

<skill>
<name>pptx</name>
<description>"Presentation creation, editing, and analysis. When Claude needs to work with presentations (.pptx files) for: (1) Creating new presentations, (2) Modifying or editing content, (3) Working with layouts, (4) Adding comments or speaker notes, or any other presentation tasks"</description>
<location>global</location>
</skill>

<skill>
<name>skill-creator</name>
<description>Guide for creating effective skills. This skill should be used when users want to create a new skill (or update an existing skill) that extends Claude's capabilities with specialized knowledge, workflows, or tool integrations.</description>
<location>global</location>
</skill>

<skill>
<name>slack-gif-creator</name>
<description>Knowledge and utilities for creating animated GIFs optimized for Slack. Provides constraints, validation tools, and animation concepts. Use when users request animated GIFs for Slack like "make me a GIF of X doing Y for Slack."</description>
<location>global</location>
</skill>

<skill>
<name>template-skill</name>
<description>Replace with description of the skill and when Claude should use it.</description>
<location>global</location>
</skill>

<skill>
<name>theme-factory</name>
<description>Toolkit for styling artifacts with a theme. These artifacts can be slides, docs, reportings, HTML landing pages, etc. There are 10 pre-set themes with colors/fonts that you can apply to any artifact that has been creating, or can generate a new theme on-the-fly.</description>
<location>global</location>
</skill>

<skill>
<name>web-artifacts-builder</name>
<description>Suite of tools for creating elaborate, multi-component claude.ai HTML artifacts using modern frontend web technologies (React, Tailwind CSS, shadcn/ui). Use for complex artifacts requiring state management, routing, or shadcn/ui components - not for simple single-file HTML/JSX artifacts.</description>
<location>global</location>
</skill>

<skill>
<name>webapp-testing</name>
<description>Toolkit for interacting with and testing local web applications using Playwright. Supports verifying frontend functionality, debugging UI behavior, capturing browser screenshots, and viewing browser logs.</description>
<location>global</location>
</skill>

<skill>
<name>xlsx</name>
<description>"Comprehensive spreadsheet creation, editing, and analysis with support for formulas, formatting, data analysis, and visualization. When Claude needs to work with spreadsheets (.xlsx, .xlsm, .csv, .tsv, etc) for: (1) Creating new spreadsheets with formulas and formatting, (2) Reading or analyzing data, (3) Modify existing spreadsheets while preserving formulas, (4) Data analysis and visualization in spreadsheets, or (5) Recalculating formulas"</description>
<location>global</location>
</skill>

</available_skills>
<!-- SKILLS_TABLE_END -->

</skills_system>

## Active Technologies
- TypeScript 5 with strict mode + Next.js 16.0.8 (App Router), React 19.2.1, Supabase (PostgreSQL 17 + PostgREST + GoTrue Auth) (001-microblog-cms)
- PostgreSQL 17 via Supabase (4 tables: posts, tags, post_tags, comments) (001-microblog-cms)

## Recent Changes
- 001-microblog-cms: Completed implementation with posts, tags, comments, and moderation features
  - Added 9 implementation patterns to guide similar features (tag normalization, slug generation, junction tables, comment moderation, pagination, public vs authenticated actions, form patterns, soft delete, status workflow)
  - Fixed duplicate tag bug with Set deduplication in createPost/updatePost
  - Security audit passed (10/10 actions, 12 RLS policies across 4 tables)
  - All core features complete: posts (create/edit/delete/publish), tags (many-to-many), comments (public submit + author moderation), pagination
  - Stack: TypeScript 5 strict mode, Next.js 16.0.8, React 19.2.1, Supabase PostgreSQL 17, react-hook-form + Zod, TailwindCSS 4
