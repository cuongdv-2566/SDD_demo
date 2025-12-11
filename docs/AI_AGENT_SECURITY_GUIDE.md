# AI Agent Security Guide for Supabase Development

> **Purpose**: Security conventions, patterns, and rules for AI agents generating code in Supabase projects
> **Last Updated**: 2025-11-29
> **Based On**: Real-world pentests, production incidents, and 12 months of security audits (Pentestly.io 2024-2025)

---

## Core Principle: Security by Default

**Every feature you implement MUST be secure by default. There are no exceptions.**

Think of security in layers:
1. **Database Grants** - WHO can access the table
2. **Row Level Security (RLS)** - WHICH rows they can see
3. **Input Validation** - WHAT data is allowed
4. **Authentication Checks** - VERIFY who they are
5. **Authorization Checks** - CONFIRM what they can do

If ANY layer is missing, the feature is **incomplete and insecure**.

---

## Table of Contents

1. [Core Security Concepts](#1-core-security-concepts)
2. [Database Security Patterns](#2-database-security-patterns)
3. [Authentication & Authorization](#3-authentication--authorization)
4. [RLS Policy Patterns](#4-rls-policy-patterns)
5. [Edge Functions Security](#5-edge-functions-security)
6. [Storage Security](#6-storage-security)
7. [Common Vulnerabilities to Avoid](#7-common-vulnerabilities-to-avoid)
8. [Security Checklist for Every Feature](#8-security-checklist-for-every-feature)
9. [Code Generation Rules](#9-code-generation-rules)

---

## 1. Core Security Concepts

### The Two-Layer Security Model

```
┌─────────────────────────────────────────────────────────────┐
│ REQUEST: GET /rest/v1/articles (with ANON_KEY)              │
└─────────────────────────────────────────────────────────────┘
                          ↓
┌─────────────────────────────────────────────────────────────┐
│ LAYER 1: DATABASE GRANTS (Does role have permission?)       │
├─────────────────────────────────────────────────────────────┤
│ Question: Does 'anon' have SELECT grant on articles?        │
│ NO  → Request blocked (403 Forbidden)                       │
│ YES → Continue to Layer 2                                   │
└─────────────────────────────────────────────────────────────┘
                          ↓
┌─────────────────────────────────────────────────────────────┐
│ LAYER 2: ROW LEVEL SECURITY (Which rows can role see?)      │
├─────────────────────────────────────────────────────────────┤
│ Policy: "Anyone can view published articles"                │
│ Filter: WHERE status = 'published'                          │
│ Result: Return only published articles                      │
└─────────────────────────────────────────────────────────────┘
```

**Key Insight**: Use BOTH layers for defense in depth. Grants control table access, RLS filters rows.

---

### The Three Database Roles

| Role | Description | When to Use | Example |
|------|-------------|-------------|---------|
| **anon** | Unauthenticated users | Public data access only | Read published articles |
| **authenticated** | Logged-in users | User-specific operations | CRUD own data |
| **service_role** | Bypass ALL security | Backend services ONLY | Admin operations, background jobs |

**CRITICAL**: Never expose `service_role` key to client-side code!

---

## 2. Database Security Patterns

### Pattern 1: New Table Security (REQUIRED for ALL tables)

```sql
-- Step 1: Create table
CREATE TABLE articles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title TEXT NOT NULL,
    content TEXT,
    author_id UUID NOT NULL REFERENCES auth.users(id),
    status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

-- Step 2: ALWAYS enable RLS
ALTER TABLE articles ENABLE ROW LEVEL SECURITY;
ALTER TABLE articles FORCE ROW LEVEL SECURITY;  -- Prevents owner bypass

-- Step 3: Create index on columns used in RLS policies
CREATE INDEX idx_articles_author_id ON articles(author_id);
CREATE INDEX idx_articles_status ON articles(status);

-- Step 4: Grant appropriate permissions
-- For PUBLIC data with RLS filtering:
GRANT SELECT ON articles TO anon;                    -- Read-only for anon
GRANT SELECT, INSERT, UPDATE, DELETE ON articles TO authenticated;

-- For PRIVATE data:
-- GRANT SELECT, INSERT, UPDATE, DELETE ON articles TO authenticated;  -- No anon access

-- Step 5: Create RLS policies (see Pattern 4 below)
```

**Checklist for Every Table:**
- [ ] RLS enabled (`ENABLE ROW LEVEL SECURITY`)
- [ ] RLS forced (`FORCE ROW LEVEL SECURITY`)
- [ ] Indexes on RLS columns
- [ ] Grants match intention (anon = read-only, authenticated = CRUD)
- [ ] Policies created for all operations (SELECT, INSERT, UPDATE, DELETE)

---

### Pattern 2: Correct Grants for Public vs Private Data

```sql
-- =====================================================
-- PUBLIC DATA (anyone can read, authenticated can write)
-- =====================================================

-- Examples: Published articles, user profiles, comments
-- anon gets SELECT (RLS filters to published only)
-- authenticated gets full CRUD (RLS filters to own data)

GRANT SELECT ON public.articles TO anon;              -- ✅ Read published
GRANT SELECT, INSERT, UPDATE, DELETE ON public.articles TO authenticated;

-- RLS policies filter what they see:
CREATE POLICY "anon_read_published" ON articles
FOR SELECT TO anon
USING (status = 'published');

CREATE POLICY "users_crud_own" ON articles
FOR ALL TO authenticated
USING (author_id = auth.uid())
WITH CHECK (author_id = auth.uid());

-- =====================================================
-- PRIVATE DATA (authenticated users only)
-- =====================================================

-- Examples: User settings, private messages, financial data
-- anon gets NOTHING
-- authenticated gets CRUD (RLS filters to own data)

REVOKE ALL ON private_messages FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON private_messages TO authenticated;

CREATE POLICY "users_crud_own_messages" ON private_messages
FOR ALL TO authenticated
USING (user_id = auth.uid())
WITH CHECK (user_id = auth.uid());

-- =====================================================
-- REFERENCE DATA (everyone can read, no one can write)
-- =====================================================

-- Examples: Countries, tags, categories
GRANT SELECT ON countries TO anon, authenticated;
-- No INSERT/UPDATE/DELETE for end users (service_role only)
```

**Decision Tree: What Grants Should I Use?**

```
Is the data public (like published articles)?
├─ YES → GRANT SELECT to anon
│         GRANT SELECT, INSERT, UPDATE, DELETE to authenticated
│         Use RLS to filter (e.g., published only for anon)
│
└─ NO → Is it user-specific private data?
    ├─ YES → REVOKE ALL from anon
    │         GRANT SELECT, INSERT, UPDATE, DELETE to authenticated
    │         Use RLS to filter (e.g., user_id = auth.uid())
    │
    └─ Is it reference data (read-only)?
        └─ YES → GRANT SELECT to anon, authenticated
                  No write permissions
```

---

### Pattern 3: Prevent Future Vulnerabilities (CRITICAL)

```sql
-- PROBLEM: PostgreSQL's Dangerous Defaults
-- When you create a NEW table, PostgreSQL grants PUBLIC (everyone) default privileges
-- This means NEW tables are automatically accessible via REST API!

-- SOLUTION: Lock down default privileges (run ONCE per project)

BEGIN;

-- 1. Strip anon of dangerous permissions
REVOKE INSERT, UPDATE, DELETE, REFERENCES
ON ALL TABLES IN SCHEMA public FROM anon;

-- 2. Remove function EXECUTE from anon (prevents RPC exposure)
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA public FROM anon;

-- 3. CRITICAL: Prevent future drift
ALTER DEFAULT PRIVILEGES IN SCHEMA public
REVOKE ALL ON TABLES FROM anon;

ALTER DEFAULT PRIVILEGES IN SCHEMA public
REVOKE EXECUTE ON FUNCTIONS FROM public, anon, authenticated;

-- 4. Disable OpenAPI (prevents schema enumeration)
ALTER ROLE authenticator SET pgrst.openapi_mode TO 'disabled';
ALTER ROLE anon SET pgrst.openapi_mode TO 'disabled';

-- 5. Lock Vault (prevent secret exfiltration)
REVOKE USAGE ON SCHEMA vault FROM anon, authenticated;
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA vault FROM anon, authenticated;

-- 6. Lock networked extensions (prevent SSRF)
REVOKE USAGE ON SCHEMA http FROM anon, authenticated;
REVOKE USAGE ON SCHEMA net FROM anon, authenticated;
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA http FROM anon, authenticated;
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA net FROM anon, authenticated;

-- 7. Reload PostgREST to apply changes
NOTIFY pgrst, 'reload config';

COMMIT;
```

**Impact**: This prevents 5+ critical vulnerabilities for ALL future tables/functions.

**When to Run**:
- Once per project (after `supabase init`)
- In your first migration (`00000000000001_security_baseline.sql`)
- Before creating any tables

---

### Pattern 4: Helper Functions Must Be Private

```sql
-- WRONG: Helper in public schema becomes RPC endpoint
CREATE FUNCTION public.check_user_role(user_id UUID)
RETURNS BOOLEAN AS $$ ... $$;

-- Anyone can call: POST /rest/v1/rpc/check_user_role
-- This leaks information and exposes internal logic!

-- CORRECT: Move helpers to private schema
CREATE SCHEMA IF NOT EXISTS app_private;
REVOKE ALL ON SCHEMA app_private FROM public;

CREATE FUNCTION app_private.check_user_role(user_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM user_roles
    WHERE user_id = $1 AND role = 'admin'
  );
END;
$$;

-- OPTIONAL: Create minimal public wrapper if needed
CREATE FUNCTION public.check_my_role()
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
BEGIN
  -- Only check current user's role
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'not authenticated';
  END IF;

  RETURN app_private.check_user_role(auth.uid());
END;
$$;

-- Grant carefully
REVOKE EXECUTE ON FUNCTION public.check_my_role() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.check_my_role() TO authenticated;
```

**Rule**: Internal helpers → `app_private` schema. Public API → `public` schema with validation.

---

### Pattern 5: SECURITY DEFINER Functions (Use with Caution)

```sql
-- SECURITY DEFINER = function runs with owner's privileges (bypasses RLS)
-- Use for: Performance optimization, complex authorization
-- Danger: Can bypass all security if not careful!

-- SECURE Pattern
CREATE FUNCTION app_private.is_admin()
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER  -- Runs with elevated privileges
SET search_path = ''  -- CRITICAL: Prevents injection attacks
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = auth.uid() AND role = 'admin'
  );
END;
$$;

-- Use in RLS policy
CREATE POLICY "admins_select_all"
ON sensitive_data
FOR SELECT
TO authenticated
USING ((SELECT app_private.is_admin()));  -- Wrap in SELECT for caching

-- INSECURE Pattern (DO NOT USE)
CREATE FUNCTION public.is_admin()  -- In public (RPC-accessible)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
-- No search_path = '' (injection risk!)
AS $$
BEGIN
  -- Unqualified table name (injection risk!)
  RETURN EXISTS (SELECT 1 FROM user_roles WHERE user_id = auth.uid());
END;
$$;
```

**Rules for SECURITY DEFINER:**
1. Always use `SET search_path = ''`
2. Always fully qualify table names (`public.table`, not `table`)
3. Place in `app_private` schema (not `public`)
4. Validate all inputs
5. Document why elevated privileges are needed

---

## 3. Authentication & Authorization

### Pattern 1: Server Action Authentication (Next.js)

```typescript
// app/actions/articles.ts
'use server'

import { createClient } from '@/utils/supabase/server'
import { revalidatePath } from 'next/cache'
import { articleSchema } from '@/lib/validations/article'

export async function createArticle(data: unknown) {
  // Step 1: Create server client
  const supabase = createClient()

  // Step 2: ALWAYS check authentication
  const { data: { user }, error: authError } = await supabase.auth.getUser()

  if (authError || !user) {
    return { error: 'You must be logged in to create articles' }
  }

  // Step 3: Validate input with Zod
  const validation = articleSchema.safeParse(data)

  if (!validation.success) {
    return { error: 'Invalid article data', details: validation.error }
  }

  // Step 4: Perform operation (RLS will apply)
  const { data: article, error } = await supabase
    .from('articles')
    .insert({
      ...validation.data,
      author_id: user.id  // Set author explicitly
    })
    .select()
    .single()

  if (error) {
    console.error('Failed to create article:', error)
    return { error: 'Failed to create article' }
  }

  // Step 5: Revalidate cache
  revalidatePath('/articles')

  return { success: true, data: article }
}
```

**Checklist for Every Server Action:**
- [ ] Check authentication (`auth.getUser()`)
- [ ] Validate inputs with Zod
- [ ] Set user-specific fields explicitly (e.g., `author_id`)
- [ ] Return sanitized errors (don't leak internal details)
- [ ] Revalidate paths after mutations

---

### Pattern 2: Ownership Verification

```typescript
export async function updateArticle(articleId: string, data: unknown) {
  const supabase = createClient()

  // Step 1: Check authentication
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Unauthorized' }

  // Step 2: Verify ownership (explicit check before RLS)
  const { data: article } = await supabase
    .from('articles')
    .select('author_id')
    .eq('id', articleId)
    .single()

  if (!article) {
    return { error: 'Article not found' }  // 404
  }

  if (article.author_id !== user.id) {
    return { error: 'You can only edit your own articles' }  // 403
  }

  // Step 3: Validate input
  const validation = articleSchema.partial().safeParse(data)
  if (!validation.success) {
    return { error: 'Invalid data' }
  }

  // Step 4: Update (RLS provides defense in depth)
  const { data: updated, error } = await supabase
    .from('articles')
    .update(validation.data)
    .eq('id', articleId)
    .select()
    .single()

  if (error) return { error: 'Update failed' }

  revalidatePath(`/articles/${articleId}`)
  return { success: true, data: updated }
}
```

**Pattern**: Check ownership explicitly BEFORE attempting update. RLS provides second layer.

---

### Pattern 3: Role-Based Authorization

```typescript
// lib/utils/auth.ts
export async function requireAdmin(supabase: SupabaseClient) {
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    throw new Error('Unauthorized')
  }

  // Check admin role
  const { data: role } = await supabase
    .from('user_roles')
    .select('role')
    .eq('user_id', user.id)
    .single()

  if (role?.role !== 'admin') {
    throw new Error('Admin access required')
  }

  return user
}

// Usage in server action
export async function deleteUser(userId: string) {
  'use server'
  const supabase = createClient()

  // Require admin role
  await requireAdmin(supabase)

  // Perform admin operation
  const { error } = await supabase
    .from('profiles')
    .delete()
    .eq('id', userId)

  if (error) return { error: 'Delete failed' }

  return { success: true }
}
```

---

## 4. RLS Policy Patterns

### Pattern 1: Complete CRUD Policies (Template)

```sql
-- Table: articles
-- Requirement: Users can CRUD their own articles
--              Anyone can read published articles

-- Enable RLS
ALTER TABLE articles ENABLE ROW LEVEL SECURITY;
ALTER TABLE articles FORCE ROW LEVEL SECURITY;

-- Policy 1: Anyone can read published articles
CREATE POLICY "anon_read_published"
ON articles
FOR SELECT
TO anon  -- Specify role
USING (status = 'published');

-- Policy 2: Users can read their own articles (all statuses)
CREATE POLICY "users_read_own"
ON articles
FOR SELECT
TO authenticated
USING (
  auth.uid() IS NOT NULL  -- Explicit NULL check
  AND auth.uid() = author_id
);

-- Policy 3: Users can create their own articles
CREATE POLICY "users_insert_own"
ON articles
FOR INSERT
TO authenticated
WITH CHECK (
  auth.uid() IS NOT NULL
  AND auth.uid() = author_id  -- Prevent user A creating article as user B
);

-- Policy 4: Users can update their own articles
CREATE POLICY "users_update_own"
ON articles
FOR UPDATE
TO authenticated
USING (auth.uid() = author_id)  -- Who can update
WITH CHECK (auth.uid() = author_id);  -- Prevent changing author

-- Policy 5: Users can delete their own articles
CREATE POLICY "users_delete_own"
ON articles
FOR DELETE
TO authenticated
USING (auth.uid() = author_id);

-- Performance: Create index on RLS column
CREATE INDEX idx_articles_author_id ON articles(author_id);
```

**Policy Checklist:**
- [ ] Specifies `TO authenticated` or `TO anon` (never omit!)
- [ ] Checks `auth.uid() IS NOT NULL`
- [ ] Uses `USING` for read operations
- [ ] Uses `WITH CHECK` for write operations
- [ ] Index created on columns used in policy

---

### Pattern 2: Multi-Tenant Data

```sql
-- Table: documents (tenant-scoped)
ALTER TABLE documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE documents FORCE ROW LEVEL SECURITY;

-- Store tenant_id in JWT (via custom claim or app_metadata)
-- Set in auth hook after login

-- Policy: Users can only access their tenant's documents
CREATE POLICY "tenant_isolation"
ON documents
FOR ALL
TO authenticated
USING (
  tenant_id = (auth.jwt()->>'tenant_id')::uuid
)
WITH CHECK (
  tenant_id = (auth.jwt()->>'tenant_id')::uuid
);

-- Index for performance
CREATE INDEX idx_documents_tenant_id ON documents(tenant_id);
```

**Pattern**: Use JWT claims for tenant isolation. Always cast to correct type.

---

### Pattern 3: Restrictive Policies (MFA Required)

```sql
-- Policy: Require MFA for sensitive operations
CREATE POLICY "require_mfa_for_transactions"
ON transactions
AS RESTRICTIVE  -- AND condition with other policies
FOR ALL
TO authenticated
USING (
  (auth.jwt()->>'aal') = 'aal2'  -- Assurance level 2 = MFA verified
);

-- Usage: Combine with normal ownership policy
CREATE POLICY "users_crud_own_transactions"
ON transactions
FOR ALL
TO authenticated
USING (user_id = auth.uid())
WITH CHECK (user_id = auth.uid());

-- Both policies must pass (RESTRICTIVE is AND, not OR)
```

**Use Cases**: Financial operations, admin actions, account changes.

---

### Pattern 4: Performance-Optimized Policies

```sql
-- SLOW: RLS causes sequential scan
CREATE POLICY "users_read_own"
ON large_table
FOR SELECT
TO authenticated
USING (auth.uid() = user_id);  -- Sequential scan if no filter in query

-- Client query (slow)
SELECT * FROM large_table;  -- Scans entire table with RLS filter

-- FAST: Client adds explicit filter
SELECT * FROM large_table WHERE user_id = auth.uid();  -- Uses index

-- Best Practice: ALWAYS add explicit filter in client code
-- RLS provides security backstop, explicit filter uses index
```

**Rule**: Client code should add explicit `.eq('user_id', userId)` filter. RLS is security, not performance.

---

## 5. Edge Functions Security

### Pattern 1: User-Initiated Functions (Use ANON_KEY + JWT)

```typescript
// supabase/functions/create-post/index.ts
import { createClient } from 'jsr:@supabase/supabase-js@2'

Deno.serve(async (req: Request): Promise<Response> => {
  // 1. CORS handling
  if (req.method === 'OPTIONS') {
    return new Response(null, {
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'authorization, content-type'
      }
    })
  }

  try {
    // 2. Get user's JWT from Authorization header
    const authHeader = req.headers.get('authorization')
    if (!authHeader) {
      return new Response(
        JSON.stringify({ error: 'Unauthorized' }),
        { status: 401, headers: { 'Content-Type': 'application/json' } }
      )
    }

    // 3. CORRECT: Use ANON_KEY + forward JWT
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!,  // NOT SERVICE_ROLE_KEY
      { global: { headers: { Authorization: authHeader } } }
    )

    // 4. Verify user authentication
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) {
      return new Response(
        JSON.stringify({ error: 'Invalid token' }),
        { status: 401, headers: { 'Content-Type': 'application/json' } }
      )
    }

    // 5. Validate request body
    const body = await req.json()
    if (!body.title) {
      return new Response(
        JSON.stringify({ error: 'Title required' }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      )
    }

    // 6. Process request (RLS policies will apply)
    const { data, error } = await supabase
      .from('posts')
      .insert({
        title: body.title,
        author_id: user.id  // RLS verifies this matches auth.uid()
      })
      .select()
      .single()

    if (error) throw error

    return new Response(
      JSON.stringify({ success: true, data }),
      {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*'
        }
      }
    )

  } catch (error) {
    console.error('Error:', error)
    return new Response(
      JSON.stringify({ error: 'Internal server error' }),
      {
        status: 500,
        headers: { 'Content-Type': 'application/json' }
      }
    )
  }
})
```

**When to use**: Functions called directly by users from browser/mobile app.

---

### Pattern 2: Background Workers (Use SERVICE_ROLE_KEY with Secret Auth)

```typescript
// supabase/functions/process-batch-job/index.ts
// This is a BACKGROUND WORKER, not user-facing!

import { createClient } from 'jsr:@supabase/supabase-js@2'

Deno.serve(async (req: Request): Promise<Response> => {
  try {
    // 1. CRITICAL: Verify internal secret
    // Edge Functions are public HTTP endpoints!
    // MUST verify request is from trusted backend
    const secret = req.headers.get('x-internal-secret')
    const expectedSecret = Deno.env.get('INTERNAL_FUNCTION_SECRET')

    if (!secret || secret !== expectedSecret) {
      console.error('Invalid or missing internal secret')
      return new Response(
        JSON.stringify({ error: 'Unauthorized' }),
        { status: 401, headers: { 'Content-Type': 'application/json' } }
      )
    }

    // 2. OK: Use SERVICE_ROLE_KEY for workers
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!  // OK for workers
    )

    // 3. Parse payload
    const body = await req.json()
    const { jobId, userId } = body

    if (!jobId || !userId) {
      return new Response(
        JSON.stringify({ error: 'Missing required fields' }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      )
    }

    // 4. CRITICAL: Verify job ownership manually
    // (service_role bypasses RLS, so we must check manually)
    const { data: job, error: jobError } = await supabase
      .from('batch_jobs')
      .select('*')
      .eq('id', jobId)
      .eq('user_id', userId)  // Verify ownership
      .single()

    if (jobError || !job) {
      return new Response(
        JSON.stringify({ error: 'Job not found' }),
        { status: 404, headers: { 'Content-Type': 'application/json' } }
      )
    }

    // 5. Process job (service_role bypasses RLS)
    // ... processing logic ...

    return new Response(
      JSON.stringify({ success: true, jobId }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    )

  } catch (error) {
    console.error('Worker error:', error)
    return new Response(
      JSON.stringify({ error: 'Internal error' }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    )
  }
})
```

**Configuration** (supabase/config.toml):
```toml
[functions.process-batch-job]
enabled = true
verify_jwt = false  # Disable JWT - we use custom secret auth
```

**Setup Secret** (run once):
```sql
-- Create internal secret in Vault
SELECT vault.create_secret(
  'INTERNAL_FUNCTION_SECRET',
  'your-random-256-bit-secret'  -- Use: openssl rand -hex 32
);
```

**Call from pg_cron/trigger**:
```sql
SELECT net.http_post(
  url := 'https://[project].supabase.co/functions/v1/process-batch-job',
  headers := jsonb_build_object(
    'Content-Type', 'application/json',
    'x-internal-secret', (
      SELECT decrypted_secret
      FROM vault.decrypted_secrets
      WHERE name = 'INTERNAL_FUNCTION_SECRET'
    )
  ),
  body := jsonb_build_object('jobId', job_id, 'userId', user_id)
);
```

**Decision Tree: Which Pattern?**

```
Is the function called directly by users from browser/mobile?
├─ YES → Use Pattern 1 (ANON_KEY + JWT)
│         - Forward Authorization header
│         - Verify user with getUser()
│         - RLS policies apply
│
└─ NO → Is it invoked by cron/trigger/webhook?
    └─ YES → Use Pattern 2 (SERVICE_ROLE_KEY + Secret Auth)
              - Require x-internal-secret header
              - Manually verify authorization
              - RLS bypassed
```

---

## 6. Storage Security

### Pattern 1: Identity-Prefixed Paths (REQUIRED)

```typescript
// WRONG: No identity prefix
const path = `avatars/image.png`
await supabase.storage.from('avatars').upload(path, file)
// Problem: User A can overwrite User B's file!

// CORRECT: Identity prefix
const path = `${userId}/avatars/image.png`
await supabase.storage.from('avatars').upload(path, file)
// RLS policy enforces user can only access their own prefix
```

**RLS Policy for Storage**:
```sql
-- Policy: Users can only upload to their own prefix
CREATE POLICY "user_upload_own_prefix"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'avatars'
  AND (storage.foldername(name))[1] = (auth.uid())::text
);

-- Policy: Users can only read from their own prefix
CREATE POLICY "user_read_own_prefix"
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'avatars'
  AND (storage.foldername(name))[1] = (auth.uid())::text
);
```

**Rule**: ALWAYS use `{userId}/` or `{tenantId}/` prefix in storage paths.

---

### Pattern 2: Signed URLs with Short TTL

```typescript
// WRONG: Long TTL (1 hour = 3600 seconds)
const { data } = await supabase.storage
  .from('private')
  .createSignedUrl('file.pdf', 3600)
// Problem: URL leaks → permanent access for 1 hour

// CORRECT: Short TTL (5 minutes = 300 seconds)
const { data } = await supabase.storage
  .from('private')
  .createSignedUrl('file.pdf', 300)
// Impact: URL leaks → only 5 minutes of access
```

**CDN Configuration** (Nginx/Cloudflare):
```nginx
# Don't cache signed URLs (respect expiry)
location ~* /storage/v1/object/sign/ {
  proxy_no_cache 1;
  proxy_cache_bypass 1;
}
```

**Rule**: Use 5-15 minute TTLs for sensitive files. For highly sensitive: use authenticated downloads instead.

---

## 7. Common Vulnerabilities to Avoid

### Vulnerability 1: SERVICE_ROLE_KEY in Client Code

```typescript
// CRITICAL VULNERABILITY
const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!  // Exposes service role key
)
// Impact: ALL RLS bypassed, anyone can read/write ALL data!

// CORRECT
const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!  // Safe for browser
)
```

**Where service_role IS allowed:**
- Server-side code (Next.js Server Actions, API routes)
- Edge Functions (with proper authentication)
- Backend services
- NEVER in browser/mobile apps

---

### Vulnerability 2: Missing RLS Policies

```sql
--  WRONG: RLS enabled but no policies
CREATE TABLE sensitive_data (id UUID, user_id UUID, data TEXT);
ALTER TABLE sensitive_data ENABLE ROW LEVEL SECURITY;
-- Problem: No rows accessible (locked out!)

-- CORRECT: RLS + policies
CREATE TABLE sensitive_data (id UUID, user_id UUID, data TEXT);
ALTER TABLE sensitive_data ENABLE ROW LEVEL SECURITY;

CREATE POLICY "users_crud_own"
ON sensitive_data FOR ALL TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);
```

**Rule**: Enabling RLS without policies = complete lockout. Always create policies.

---

### Vulnerability 3: Helpers in Public Schema

```sql
-- WRONG: Helper in public schema
CREATE FUNCTION public.check_admin(user_id UUID) RETURNS BOOLEAN AS $$ ... $$;
-- Problem: Becomes RPC endpoint at /rest/v1/rpc/check_admin
-- Attacker can enumerate admin users!

-- CORRECT: Helper in private schema
CREATE SCHEMA IF NOT EXISTS app_private;
CREATE FUNCTION app_private.check_admin(user_id UUID) RETURNS BOOLEAN AS $$ ... $$;
-- Not accessible via RPC
```

---

### Vulnerability 4: Missing Input Validation

```typescript
// WRONG: No validation
export async function createArticle(data: any) {
  const supabase = createClient()
  await supabase.from('articles').insert(data)  // 💀 SQL injection risk
}

// CORRECT: Zod validation
import { z } from 'zod'

const articleSchema = z.object({
  title: z.string().min(1).max(200),
  content: z.string().max(50000),
  status: z.enum(['draft', 'published'])
})

export async function createArticle(data: unknown) {
  const validation = articleSchema.safeParse(data)
  if (!validation.success) {
    return { error: 'Invalid data' }
  }

  const supabase = createClient()
  await supabase.from('articles').insert(validation.data)
}
```

**Rule**: ALWAYS validate inputs with Zod before database operations.

---

### Vulnerability 5: Anon Write Access

```sql
-- WRONG: Anon can write
GRANT INSERT, UPDATE, DELETE ON articles TO anon;
-- Problem: Unauthenticated users can spam/corrupt data!

-- CORRECT: Anon read-only (if needed)
GRANT SELECT ON articles TO anon;  -- Read published only (RLS filters)
REVOKE INSERT, UPDATE, DELETE ON articles FROM anon;
```

**Rule**: Anon should NEVER have INSERT/UPDATE/DELETE unless absolutely necessary (e.g., contact form with rate limiting).

---

## 8. Security Checklist for Every Feature

Use this checklist BEFORE marking any feature complete:

### Database Security
- [ ] RLS enabled (`ENABLE ROW LEVEL SECURITY`)
- [ ] RLS forced (`FORCE ROW LEVEL SECURITY`)
- [ ] Policies created for ALL operations (SELECT, INSERT, UPDATE, DELETE)
- [ ] Policies specify `TO authenticated` or `TO anon`
- [ ] Policies check `auth.uid() IS NOT NULL`
- [ ] Indexes created on RLS columns
- [ ] Grants match intention (anon = read-only, authenticated = CRUD)
- [ ] Helper functions in `app_private` schema (not `public`)
- [ ] No SECURITY DEFINER without `SET search_path = ''`

### Authentication & Authorization
- [ ] Server actions check `auth.getUser()`
- [ ] Ownership verified before updates/deletes
- [ ] User-specific fields set explicitly (e.g., `author_id`)
- [ ] Inputs validated with Zod
- [ ] Errors sanitized (no internal details leaked)
- [ ] Paths revalidated after mutations

### Edge Functions
- [ ] User-facing functions use ANON_KEY + JWT forwarding
- [ ] Background workers use SERVICE_ROLE_KEY + secret auth
- [ ] CORS configured properly (no wildcards in production)
- [ ] Rate limiting implemented
- [ ] Errors caught and sanitized

### Storage
- [ ] All paths use identity prefix (`{userId}/`)
- [ ] RLS policies enforce prefix matching
- [ ] Buckets set to `public = false` (unless CDN)
- [ ] Signed URLs use short TTLs (5-15 minutes)
- [ ] File types validated
- [ ] File sizes limited

### Input Validation
- [ ] All inputs validated with Zod
- [ ] Database constraints match Zod rules
- [ ] Enum values validated
- [ ] Max lengths enforced
- [ ] Required fields checked

### Testing
- [ ] Test as `anon` (should fail for private data)
- [ ] Test as `authenticated` (own data only)
- [ ] Test as different user (no cross-user access)
- [ ] Test with `service_role` (admin operations)
- [ ] Test negative cases (unauthorized access)

---

## 9. Code Generation Rules

### Rule 1: Always Generate Complete Security

When generating a new table:

```sql
-- ALWAYS include ALL of these:
CREATE TABLE example (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id),
    data TEXT,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- 1. Enable RLS
ALTER TABLE example ENABLE ROW LEVEL SECURITY;
ALTER TABLE example FORCE ROW LEVEL SECURITY;

-- 2. Create index
CREATE INDEX idx_example_user_id ON example(user_id);

-- 3. Grant permissions
GRANT SELECT, INSERT, UPDATE, DELETE ON example TO authenticated;

-- 4. Create ALL policies
CREATE POLICY "users_select_own" ON example FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "users_insert_own" ON example FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "users_update_own" ON example FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "users_delete_own" ON example FOR DELETE TO authenticated USING (auth.uid() = user_id);
```

**NEVER generate incomplete security:**
- Missing RLS
- Missing policies
- Missing indexes
- Missing grants

---

### Rule 2: Always Generate Input Validation

When generating a server action:

```typescript
// ALWAYS include:
// 1. Zod schema
// 2. Auth check
// 3. Input validation
// 4. Error handling
// 5. Path revalidation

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

---

### Rule 3: Default to Private, Explicit Public

```sql
-- CORRECT: Default to private, explicit grants for public
REVOKE ALL ON new_table FROM anon;  -- Default: no access
GRANT SELECT ON new_table TO authenticated;  -- Explicit grant

-- If data is public:
GRANT SELECT ON new_table TO anon;  -- Explicit public grant
CREATE POLICY "anon_read_published" ON new_table
FOR SELECT TO anon
USING (status = 'published');  -- RLS filters to published only
```

---

### Rule 4: Generate Migration Down Scripts

```sql
-- Migration: 20251129000000_create_articles.sql
-- UP
CREATE TABLE articles (...);
ALTER TABLE articles ENABLE ROW LEVEL SECURITY;
-- ... policies ...

-- ALWAYS generate DOWN migration
-- DOWN (in comment or separate file)
/*
DROP POLICY IF EXISTS "users_delete_own" ON articles;
DROP POLICY IF EXISTS "users_update_own" ON articles;
DROP POLICY IF EXISTS "users_insert_own" ON articles;
DROP POLICY IF EXISTS "users_select_own" ON articles;
DROP TABLE IF EXISTS articles CASCADE;
*/
```

---

## Learning Resources

### For Deep Understanding
1. **RLS Fundamentals**: [PostgreSQL RLS Docs](https://www.postgresql.org/docs/current/ddl-rowsecurity.html)
2. **Supabase Security**: [Supabase Security Docs](https://supabase.com/docs/guides/database/postgres/row-level-security)
3. **PostgREST Security**: [PostgREST Auth](https://postgrest.org/en/stable/auth.html)

### Internal Documentation
- **Complete Guide**: `docs/security/SUPABASE_DEVELOPMENT_CONVENTIONS.md`
- **Audit Checklist**: `docs/security/SUPABASE_SECURITY_AUDIT_CHECKLIST.md`
- **Quick Reference**: `docs/security/SUPABASE_QUICK_REF.md`
- **Public Data Model**: `docs/security/PUBLIC_DATA_SECURITY_MODEL.md`

### Real-World Findings
- **Pentestly.io**: "Harden Your Supabase: Lessons from Real-World Pentests" (2025)
- **Common Vulnerabilities**: Based on 12 months of production audits (2024-2025)

---

## Quick Commands

```bash
# Generate types after schema changes
supabase gen types typescript --local > database.types.ts

# Create secure migration
supabase migration new secure_feature

# Test RLS locally
supabase db reset  # Applies all migrations + RLS

# Deploy securely
supabase db push  # Push migrations
supabase functions deploy  # Deploy functions
```

---

## Security Baseline Script (Run Once Per Project)

```sql
-- Copy this into: supabase/migrations/00000000000001_security_baseline.sql
BEGIN;

REVOKE INSERT, UPDATE, DELETE, REFERENCES ON ALL TABLES IN SCHEMA public FROM anon;
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA public FROM anon;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM public, anon, authenticated;
ALTER ROLE authenticator SET pgrst.openapi_mode TO 'disabled';
ALTER ROLE anon SET pgrst.openapi_mode TO 'disabled';
REVOKE USAGE ON SCHEMA vault FROM anon, authenticated;
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA vault FROM anon, authenticated;
REVOKE USAGE ON SCHEMA http FROM anon, authenticated;
REVOKE USAGE ON SCHEMA net FROM anon, authenticated;
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA http FROM anon, authenticated;
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA net FROM anon, authenticated;
NOTIFY pgrst, 'reload config';

COMMIT;
```

---

**Last Updated**: 2025-11-29
**Version**: 1.0
**Maintained By**: Development Team
**Based On**: Pentestly.io Real-World Pentests (2024-2025), Supabase Official Best Practices

---

## Final Checklist Before Code Generation

Before generating ANY code for a feature, verify:

- [ ] I understand the security implications of this feature
- [ ] I know which database roles need access (anon, authenticated, service_role)
- [ ] I know which operations are allowed (SELECT, INSERT, UPDATE, DELETE)
- [ ] I have a plan for RLS policies
- [ ] I know how to validate inputs
- [ ] I understand the authentication requirements
- [ ] I will generate complete security (not partial)
- [ ] I will test with different roles
- [ ] I will document security decisions

**If ANY checkbox is unchecked, STOP and review this guide.**

Security is not optional. It is the foundation of every feature.
