# Supabase Development Conventions & Best Practices

**Last Updated:** 2025-11-24
**Purpose:** Comprehensive guide for secure, performant, and maintainable Supabase application development
**Audience:** Developers, architects, security engineers

---

## Table of Contents

1. [Project Structure](#project-structure)
2. [Security Best Practices](#security-best-practices)
3. [Row Level Security (RLS)](#row-level-security-rls)
4. [Authentication & Authorization](#authentication--authorization)
5. [Database Patterns](#database-patterns)
6. [Edge Functions](#edge-functions)
7. [Storage](#storage)
8. [Environment Variables & Secrets](#environment-variables--secrets)
9. [Client Initialization](#client-initialization)
10. [Error Handling](#error-handling)
11. [Testing](#testing)
12. [Performance Optimization](#performance-optimization)
13. [CI/CD & Deployment](#cicd--deployment)

---

## 1. Project Structure

### Recommended Directory Layout

```plaintext
├── supabase/
│   ├── functions/                  # Edge Functions
│   │   ├── import_map.json        # Top-level import map
│   │   ├── _shared/               # Shared code (underscore prefix)
│   │   │   ├── supabaseAdmin.ts   # Client with SERVICE_ROLE key
│   │   │   ├── supabaseClient.ts  # Client with ANON key
│   │   │   └── cors.ts            # Reusable CORS headers
│   │   ├── function-one/          # Use hyphens for function names
│   │   │   └── index.ts
│   │   └── function-two/
│   │       └── index.ts
│   ├── tests/                     # Unit tests
│   │   ├── function-one-test.ts
│   │   └── function-two-test.ts
│   ├── migrations/                # Database migrations
│   │   └── YYYYMMDDHHMMSS_description.sql
│   ├── seed.sql                   # Seed data
│   └── config.toml                # Supabase configuration
├── web/                           # Frontend application
│   ├── app/                       # Next.js App Router
│   ├── components/
│   ├── lib/
│   │   ├── validations/          # Zod schemas
│   │   └── utils/                # Utility functions
│   └── utils/supabase/           # Supabase clients
│       ├── client.ts             # Browser client
│       ├── server.ts             # Server client
│       └── middleware.ts         # Auth middleware
├── .env.local                     # Local environment variables (gitignored)
├── .env.example                   # Example env vars (committed)
└── README.md
```

### Naming Conventions

| Component | Convention | Example |
|-----------|-----------|---------|
| **Edge Functions** | kebab-case | `process-batch-job`, `send-notification` |
| **Shared Modules** | Prefix with `_` | `_shared/supabaseClient.ts` |
| **Database Tables** | snake_case | `batch_upload_jobs`, `user_profiles` |
| **Database Functions** | snake_case | `process_batch_jobs_from_queue()` |
| **RLS Policies** | Descriptive sentences | `"Users can view their own data"` |
| **TypeScript Files** | camelCase/PascalCase | `BatchUpload.tsx`, `useAuth.ts` |
| **Environment Variables** | SCREAMING_SNAKE_CASE | `SUPABASE_URL`, `SERVICE_ROLE_KEY` |

---

## 2. Security Best Practices

### Golden Rules

#### Rule #1: Never Expose Service Role Key on Frontend

```typescript
// NEVER DO THIS - Exposes service role key in browser
const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY! // DANGEROUS!
)

// CORRECT - Use anon key for client-side
const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY! // Safe for browser
)
```

**Why:** Service role key bypasses ALL Row Level Security policies. Exposing it means anyone can read/write ALL data.

**Where to use service role key:**
- Server-side code (Next.js Server Actions, API routes)
- Edge Functions
- Backend services
- Database migrations
- NEVER in browser/mobile apps

#### Rule #2: Always Enable Row Level Security (RLS)

```sql
-- DANGEROUS - Table without RLS
CREATE TABLE sensitive_data (
  id UUID PRIMARY KEY,
  user_id UUID REFERENCES auth.users,
  data TEXT
);
-- Anyone with anon key can read ALL rows!

-- SECURE - Enable RLS
CREATE TABLE sensitive_data (
  id UUID PRIMARY KEY,
  user_id UUID REFERENCES auth.users,
  data TEXT
);

ALTER TABLE sensitive_data ENABLE ROW LEVEL SECURITY;

-- Add policies (see RLS section)
```

#### Rule #3: Treat Secrets as Secrets

```bash
# NEVER commit secrets to version control
# .env (in git repo)
SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...

# CORRECT - Use .env.local (gitignored)
# .env.local (gitignored)
SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...

# .env.example (committed)
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key-here
```

**Environment Variable Naming:**
- `NEXT_PUBLIC_*` = Safe to expose in browser
- No prefix = Server-side only

#### Rule #4: Validate All Inputs

```typescript
// BAD - No validation
export async function deleteUser(userId: string) {
  const supabase = createServerClient()
  await supabase.from('users').delete().eq('id', userId)
}

// GOOD - Validate with Zod
import { z } from 'zod'

const deleteUserSchema = z.object({
  userId: z.string().uuid()
})

export async function deleteUser(userId: string) {
  // Validate input
  const { userId: validatedId } = deleteUserSchema.parse({ userId })

  // Check auth
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Unauthorized')

  // Check ownership (or admin role)
  if (user.id !== validatedId) {
    throw new Error('Forbidden')
  }

  // Perform operation
  const { error } = await supabase
    .from('users')
    .delete()
    .eq('id', validatedId)

  if (error) throw error
}
```

#### Rule #5: Secure Secret Key Storage

**Best Practices:**

1. **Local Development**
   ```bash
   # Use .env.local (gitignored)
   SUPABASE_SERVICE_ROLE_KEY=xxx
   ```

2. **Production**
   ```bash
   # Use platform secrets
   # Vercel: Environment Variables dashboard
   # AWS: AWS Secrets Manager
   # Docker: Docker secrets
   ```

3. **Sharing Secrets**
   - Use encrypted password managers (1Password, Bitwarden)
   - Use Supabase Dashboard API Keys sharing
   - Never email, Slack, or commit to git

4. **Logging Secrets**
   ```typescript
   // NEVER log full secrets
   console.log('API Key:', apiKey) // DANGEROUS!

   // Log only first 6 characters
   console.log('API Key:', apiKey.substring(0, 6) + '...')

   // Store as SHA256 hash for auditing
   import crypto from 'crypto'
   const hash = crypto.createHash('sha256').update(apiKey).digest('hex')
   console.log('API Key Hash:', hash)
   ```

5. **Rotation Strategy**
   ```typescript
   // Create separate keys for each component
   // Backend API: service_role_key_1
   // Worker: service_role_key_2
   // Admin Panel: service_role_key_3

   // If one leaks, only rotate that one
   ```

---

## 3. Row Level Security (RLS)

### RLS Fundamentals

**What is RLS?**
- PostgreSQL feature that restricts row access based on user/role
- Applied automatically to ALL queries (SELECT, INSERT, UPDATE, DELETE)
- Works as `WHERE` clause (SELECT) or `CHECK` constraint (INSERT/UPDATE)

**When to Use RLS:**
- **Always** for user-specific data
- Multi-tenant applications
- Public-facing APIs
- When using `anon` or `authenticated` roles

**When RLS is Bypassed:**
- Service role key (use carefully!)
- Postgres roles with `BYPASSRLS` privilege

### RLS Best Practices

#### 1. Always Specify Role with `TO` Clause

```sql
-- BAD - Runs for all roles (including anon)
CREATE POLICY "users_select_own"
ON profiles
FOR SELECT
USING (auth.uid() = user_id);
-- Problem: auth.uid() is evaluated even for anon users (unnecessary DB load)

-- GOOD - Only runs for authenticated users
CREATE POLICY "users_select_own"
ON profiles
FOR SELECT
TO authenticated  -- Early exit for anon users
USING (auth.uid() = user_id);
```

**Impact:**
- Anon users fail fast at role check (no policy evaluation)
- Reduces database load
- Improves security by failing early

#### 2. Check for NULL auth.uid()

```sql
-- BAD - Silent failure for unauthenticated users
CREATE POLICY "users_select_own"
ON profiles
FOR SELECT
USING (auth.uid() = user_id);
-- When auth.uid() is NULL: NULL = user_id → false (no rows returned)

-- GOOD - Explicit NULL check
CREATE POLICY "users_select_own"
ON profiles
FOR SELECT
TO authenticated
USING (
  auth.uid() IS NOT NULL AND  -- Explicit check
  auth.uid() = user_id
);
```

#### 3. Use Client-Side Filters with RLS

```typescript
// BAD - Relies solely on RLS for filtering
const { data } = await supabase
  .from('todos')
  .select('*')
// RLS policy: auth.uid() = user_id
// Problem: RLS does sequential scan (slow on large tables)

// GOOD - Add explicit filter + RLS for security
const { data } = await supabase
  .from('todos')
  .select('*')
  .eq('user_id', user.id)  // Uses index (fast)
// RLS still enforces security as backstop
```

**Principle:** Use RLS for **security**, not for **filtering**.

#### 4. Index RLS Columns

```sql
-- Create index on columns used in RLS policies
CREATE INDEX idx_todos_user_id ON todos(user_id);
CREATE INDEX idx_profiles_user_id ON profiles(user_id);

-- RLS policy will use these indexes
CREATE POLICY "users_select_own"
ON todos
FOR SELECT
TO authenticated
USING (auth.uid() = user_id);  -- Uses idx_todos_user_id
```

#### 5. Use Security Definer Functions for Complex Queries

```sql
-- SLOW - RLS checks roles_table for every row
CREATE POLICY "admins_select_all"
ON sensitive_data
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM roles_table
    WHERE auth.uid() = user_id AND role = 'admin'
  )
  -- roles_table also has RLS - double penalty!
);

-- FAST - Security definer function bypasses RLS on roles_table
CREATE FUNCTION private.is_admin()
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER  -- Runs with function creator's privileges
SET search_path = ''  -- CRITICAL SECURITY: Empty search_path prevents search_path injection attacks
                      -- Forces fully-qualified references (schema.table) for all objects
                      -- Attackers cannot trick function into calling malicious functions via search_path
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.roles_table  -- Must use schema-qualified name when search_path is empty
    WHERE auth.uid() = user_id AND role = 'admin'
  );
END;
$$;

CREATE POLICY "admins_select_all"
ON sensitive_data
FOR SELECT
TO authenticated
USING ((SELECT private.is_admin()));  -- Wrap in SELECT for caching
```

**Critical Security Notes for SECURITY DEFINER Functions:**

1. **Always set `search_path = ''`** (empty string):
   - **Why?** Prevents search_path injection attacks
   - **How?** Attackers can manipulate `search_path` to make your function call their malicious functions/tables instead of yours
   - **Example Attack**: Without empty search_path, attacker creates `attacker_schema.roles_table` and sets their search_path to find it first
   - **Fix**: Empty search_path forces you to use fully-qualified names (e.g., `public.roles_table`, `auth.uid()`)

2. **Alternative safe patterns**:
   ```sql
   -- Option 1: Empty search_path (most secure)
   SET search_path = ''
   -- Then use: auth.uid(), public.roles_table, pg_catalog.now()

   -- Option 2: Explicit safe schemas only
   SET search_path = 'pg_catalog, pg_temp'
   -- Then use: auth.uid(), public.roles_table (must qualify non-pg_catalog objects)

   -- Option 3: Pin specific schemas (if you trust them)
   SET search_path = 'public, auth, pg_catalog, pg_temp'
   -- Risky if user can create objects in these schemas
   ```

3. **Store SECURITY DEFINER functions in a separate schema** (`private` or `app_private`):
   - Prevents accidental RPC exposure via PostgREST
   - Makes it clear these functions have elevated privileges

4. **Always validate inputs** even though function runs with elevated rights

#### 6. Use Restrictive Policies for Additional Constraints

```sql
-- Require MFA for sensitive updates
CREATE POLICY "require_mfa_for_profile_updates"
ON profiles
AS RESTRICTIVE  -- AND condition with other policies
FOR UPDATE
TO authenticated
USING (
  (auth.jwt()->>'aal') = 'aal2'  -- Assurance level 2 (MFA)
);
```

### Complete RLS Example

```sql
-- Enable RLS
ALTER TABLE todos ENABLE ROW LEVEL SECURITY;

-- Policy: Users can create their own todos
CREATE POLICY "users_insert_own"
ON todos
FOR INSERT
TO authenticated
WITH CHECK (
  auth.uid() IS NOT NULL AND
  auth.uid() = user_id
);

-- Policy: Users can view their own todos
CREATE POLICY "users_select_own"
ON todos
FOR SELECT
TO authenticated
USING (
  auth.uid() IS NOT NULL AND
  auth.uid() = user_id
);

-- Policy: Users can update their own todos
CREATE POLICY "users_update_own"
ON todos
FOR UPDATE
TO authenticated
USING (
  auth.uid() IS NOT NULL AND
  auth.uid() = user_id
)
WITH CHECK (
  auth.uid() IS NOT NULL AND
  auth.uid() = user_id
);

-- Policy: Users can delete their own todos
CREATE POLICY "users_delete_own"
ON todos
FOR DELETE
TO authenticated
USING (
  auth.uid() IS NOT NULL AND
  auth.uid() = user_id
);

-- Create index for performance
CREATE INDEX idx_todos_user_id ON todos(user_id);
```

---

## 4. Authentication & Authorization

### Client-Side Authentication

```typescript
// Initialize client
import { createClient } from '@supabase/supabase-js'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  {
    auth: {
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: true,
      storage: typeof window !== 'undefined' ? window.localStorage : undefined,
      flowType: 'pkce'  // PKCE flow for enhanced security
    }
  }
)

// Sign up
const { data, error } = await supabase.auth.signUp({
  email: 'user@example.com',
  password: 'secure-password-123',
  options: {
    emailRedirectTo: 'https://example.com/auth/callback'
  }
})

// Sign in with password
const { data, error } = await supabase.auth.signInWithPassword({
  email: 'user@example.com',
  password: 'secure-password-123'
})

// Sign in with OAuth
const { data, error } = await supabase.auth.signInWithOAuth({
  provider: 'github',
  options: {
    redirectTo: 'https://example.com/auth/callback',
    scopes: 'repo user'
  }
})

// Get current user
const { data: { user } } = await supabase.auth.getUser()

// Sign out
const { error } = await supabase.auth.signOut()

// Listen to auth state changes
supabase.auth.onAuthStateChange((event, session) => {
  console.log('Auth event:', event)
  // Events: SIGNED_IN, SIGNED_OUT, TOKEN_REFRESHED, USER_UPDATED
  if (session) {
    console.log('Session:', session.access_token)
  }
})
```

### Server-Side Authentication

```typescript
// Next.js Server Action
'use server'

import { createServerClient } from '@/utils/supabase/server'
import { cookies } from 'next/headers'

export async function getUser() {
  const cookieStore = cookies()
  const supabase = createServerClient(cookieStore)

  const { data: { user }, error } = await supabase.auth.getUser()

  if (error || !user) {
    throw new Error('Unauthorized')
  }

  return user
}
```

### Authorization Patterns

```typescript
// 1. Check authentication
export async function createPost(data: PostInput) {
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Unauthorized')

  // Proceed with authenticated user
}

// 2. Check ownership
export async function updatePost(postId: string, data: PostInput) {
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Unauthorized')

  // Check ownership
  const { data: post } = await supabase
    .from('posts')
    .select('author_id')
    .eq('id', postId)
    .single()

  if (!post || post.author_id !== user.id) {
    throw new Error('Forbidden')
  }

  // Proceed with update
}

// 3. Check role
export async function deleteUser(userId: string) {
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Unauthorized')

  // Check admin role
  const { data: role } = await supabase
    .from('user_roles')
    .select('role')
    .eq('user_id', user.id)
    .single()

  if (role?.role !== 'admin') {
    throw new Error('Forbidden')
  }

  // Proceed with delete
}
```

---

## 5. Database Patterns

### Immutable Functions

```sql
-- GOOD - Immutable function for optimization
CREATE OR REPLACE FUNCTION full_name(first_name TEXT, last_name TEXT)
RETURNS TEXT
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
IMMUTABLE  -- Same input → same output (can be cached)
AS $$
  SELECT first_name || ' ' || last_name;
$$;
```

**Benefits:**
- PostgreSQL can cache results
- Better query optimization
- Can be used in indexes

### Foreign Schema Organization

```sql
-- GOOD - Organize foreign tables by source
CREATE SCHEMA IF NOT EXISTS firebase;
CREATE SCHEMA IF NOT EXISTS auth0;
CREATE SCHEMA IF NOT EXISTS stripe;

-- Keeps foreign tables organized and prevents naming conflicts
```

### Transaction Patterns

```sql
-- GOOD - Use transactions for atomic operations
BEGIN;

  -- Update user
  UPDATE users SET credits = credits - 100 WHERE id = user_id;

  -- Create order
  INSERT INTO orders (user_id, amount) VALUES (user_id, 100);

  -- Both succeed or both rollback
COMMIT;
```

---

## 6. Edge Functions

### Critical: Choose the Right Client Pattern

**Edge Functions have TWO patterns depending on use case:**

#### Pattern 1: User-Initiated Functions (Use ANON_KEY + JWT)
For functions called directly by users (from browser/mobile app):

```typescript
// CORRECT: User-initiated function
// supabase/functions/create-post/index.ts

import { createClient } from 'jsr:@supabase/supabase-js@2'

Deno.serve(async (req: Request): Promise<Response> => {
  try {
    // 1. CORS handling
    if (req.method === 'OPTIONS') {
      return new Response(null, {
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'POST, OPTIONS',
          'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type'
        }
      })
    }

    // 2. Get user's JWT from request header
    const authHeader = req.headers.get('authorization')
    if (!authHeader) {
      return new Response(
        JSON.stringify({ error: 'Unauthorized' }),
        { status: 401, headers: { 'Content-Type': 'application/json' } }
      )
    }

    // 3. Initialize client with ANON_KEY + forward JWT
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!, // Use ANON_KEY
      { global: { headers: { Authorization: authHeader } } }
    )

    // 4. Verify user authentication
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) {
      return new Response(
        JSON.stringify({ error: 'Unauthorized' }),
        { status: 401, headers: { 'Content-Type': 'application/json' } }
      )
    }

    // 5. Validate request body
    const body = await req.json()
    if (!body.title) {
      return new Response(
        JSON.stringify({ error: 'Missing required field: title' }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      )
    }

    // 6. Process request (RLS policies will apply)
    const { data, error } = await supabase
      .from('posts')
      .insert({
        title: body.title,
        author_id: user.id // RLS verifies this matches auth.uid()
      })
      .select()
      .single()

    if (error) throw error

    // 7. Return response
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
      JSON.stringify({
        error: 'Internal server error',
        details: error instanceof Error ? error.message : 'Unknown error'
      }),
      {
        status: 500,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*'
        }
      }
    )
  }
})
```

**When to use:**
- User clicks button in UI
- Called from browser/mobile app
- Need to respect RLS policies
- User-specific operations

---

#### Pattern 2: Background Workers/Webhooks (Use SERVICE_ROLE_KEY)
For functions invoked by cron jobs, database triggers, or external webhooks:

**CRITICAL SECURITY NOTE:**
Edge Functions are **always public HTTP endpoints**. You MUST verify the request is from your trusted backend, not a malicious user. There are two secure approaches:

##### **Approach A: Secret-Based Authentication (RECOMMENDED)**

**Step 1: Configure function to disable JWT verification**
```toml
# supabase/config.toml
[functions.process-batch-job]
enabled = true
verify_jwt = false  # Disable JWT - we'll use custom secret auth
import_map = "./functions/process-batch-job/deno.json"
```

**Step 2: Store internal secret in Vault**
```sql
-- Run once to create secret
SELECT vault.create_secret(
  'INTERNAL_FUNCTION_SECRET',
  'your-random-256-bit-secret-here-use-openssl-rand-hex-32'
);
```

**Step 3: Implement secret verification in Edge Function**
```typescript
// SECURE: Background worker function
// supabase/functions/process-batch-job/index.ts

import { createClient } from 'jsr:@supabase/supabase-js@2'

Deno.serve(async (req: Request): Promise<Response> => {
  try {
    // 1. Verify internal secret (ONLY your backend knows this)
    const secret = req.headers.get('x-internal-secret')
    const expectedSecret = Deno.env.get('INTERNAL_FUNCTION_SECRET')

    if (!secret || secret !== expectedSecret) {
      console.error('Invalid or missing internal secret')
      return new Response(
        JSON.stringify({ error: 'Unauthorized' }),
        { status: 401, headers: { 'Content-Type': 'application/json' } }
      )
    }

    // 2. Initialize client with SERVICE_ROLE_KEY
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')! // OK for workers
    )

    // 3. Parse webhook/worker payload
    const body = await req.json()
    const { jobId, userId } = body

    if (!jobId || !userId) {
      return new Response(
        JSON.stringify({ error: 'Missing required fields' }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      )
    }

    // 4. Verify job ownership (manual authorization check)
    const { data: job, error: jobError } = await supabase
      .from('batch_jobs')
      .select('*')
      .eq('id', jobId)
      .eq('user_id', userId) // Manually verify ownership
      .single()

    if (jobError || !job) {
      return new Response(
        JSON.stringify({ error: 'Job not found or unauthorized' }),
        { status: 404, headers: { 'Content-Type': 'application/json' } }
      )
    }

    // 5. Process job (service_role bypasses RLS)
    // ... processing logic ...

    // 6. Return response
    return new Response(
      JSON.stringify({ success: true, jobId }),
      {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      }
    )

  } catch (error) {
    console.error('Worker error:', error)
    return new Response(
      JSON.stringify({
        error: 'Internal server error',
        details: error instanceof Error ? error.message : 'Unknown error'
      }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    )
  }
})
```

**Step 4: Call from pg_cron/trigger with secret**
```sql
-- In your pg_cron job or database trigger
SELECT net.http_post(
  url := 'https://[project-ref].supabase.co/functions/v1/process-batch-job',
  headers := jsonb_build_object(
    'Content-Type', 'application/json',
    'x-internal-secret', (
      SELECT decrypted_secret
      FROM vault.decrypted_secrets
      WHERE name = 'INTERNAL_FUNCTION_SECRET'
    )
  ),
  body := jsonb_build_object(
    'jobId', job_id,
    'userId', user_id,
    'zipPath', zip_path
  )
);
```

##### **Approach B: Service Role JWT Verification (Alternative)**

**Step 1: Keep JWT verification enabled (default)**
```toml
# supabase/config.toml
[functions.process-batch-job]
enabled = true
verify_jwt = true  # Default - Supabase validates JWT before function runs
import_map = "./functions/process-batch-job/deno.json"
```

**Step 2: Verify service_role in JWT claims**
```typescript
// SECURE: Verify JWT contains service_role claim
// supabase/functions/process-batch-job/index.ts

import { createClient } from 'jsr:@supabase/supabase-js@2'

Deno.serve(async (req: Request): Promise<Response> => {
  try {
    // 1. Extract and verify JWT contains service_role claim
    const authHeader = req.headers.get('authorization')
    if (!authHeader) {
      return new Response(
        JSON.stringify({ error: 'Unauthorized' }),
        { status: 401, headers: { 'Content-Type': 'application/json' } }
      )
    }

    try {
      const token = authHeader.replace('Bearer ', '')
      const payload = JSON.parse(atob(token.split('.')[1]))

      // Verify this is a service_role token (users have role: "authenticated")
      if (payload.role !== 'service_role') {
        console.error('Rejected non-service_role token:', payload.role)
        return new Response(
          JSON.stringify({ error: 'Forbidden: Service role required' }),
          { status: 403, headers: { 'Content-Type': 'application/json' } }
        )
      }
    } catch (e) {
      console.error('JWT decode error:', e)
      return new Response(
        JSON.stringify({ error: 'Invalid token format' }),
        { status: 401, headers: { 'Content-Type': 'application/json' } }
      )
    }

    // 2. Initialize client with SERVICE_ROLE_KEY
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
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

    // 4. Verify job ownership
    const { data: job } = await supabase
      .from('batch_jobs')
      .select('*')
      .eq('id', jobId)
      .eq('user_id', userId)
      .single()

    if (!job) {
      return new Response(
        JSON.stringify({ error: 'Job not found' }),
        { status: 404, headers: { 'Content-Type': 'application/json' } }
      )
    }

    // 5. Process job...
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

**Step 3: Call from pg_cron with SERVICE_ROLE_KEY as JWT**
```sql
-- In your pg_cron job or database trigger
SELECT net.http_post(
  url := 'https://[project-ref].supabase.co/functions/v1/process-batch-job',
  headers := jsonb_build_object(
    'Content-Type', 'application/json',
    'Authorization', 'Bearer ' || (
      SELECT decrypted_secret
      FROM vault.decrypted_secrets
      WHERE name = 'SERVICE_ROLE_KEY'
    )
  ),
  body := jsonb_build_object(
    'jobId', job_id,
    'userId', user_id
  )
);
```

##### **Comparison: Which Approach to Use?**

| Aspect | Approach A (Secret) | Approach B (JWT) |
|--------|---------------------|------------------|
| Security | Excellent (shared secret) | Good (JWT validation) |
| Simplicity | Simple (one secret check) | More complex (JWT decode + role check) |
| Industry Standard | Yes (Stripe, GitHub use this) | Less common for internal APIs |
| External Webhooks | Works perfectly | External services don't have your JWT |
| Performance | Fast (string comparison) | Slower (JWT validation + decode) |

**Recommendation:** Use **Approach A (Secret-Based)** for most background workers and webhooks.

**When to use:**
- Cron job invocations
- Database trigger handlers
- External webhook handlers (Stripe, etc.)
- Background processing queues
- NOT directly accessible by users

---

### Decision Tree: Which Client to Use?

```
Is the function called directly by users from browser/mobile?
│
├─ YES → Use ANON_KEY + forward JWT
│         - Get Authorization header
│         - Verify user with getUser()
│         - RLS policies apply automatically
│
└─ NO  → Use SERVICE_ROLE_KEY
          - Invoked by: cron, trigger, webhook
          - Manually verify authorization
          - RLS bypassed (use carefully!)
          - Add validation header check
```

### Shared Utilities

```typescript
// supabase/functions/_shared/cors.ts
export const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type'
}

// supabase/functions/_shared/supabaseAdmin.ts
import { createClient } from 'jsr:@supabase/supabase-js@2'

export function createAdminClient() {
  return createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  )
}

// supabase/functions/_shared/supabaseClient.ts
import { createClient } from 'jsr:@supabase/supabase-js@2'

export function createAnonClient(authToken?: string) {
  const headers: Record<string, string> = {}
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`
  }

  return createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_ANON_KEY')!,
    { global: { headers } }
  )
}
```

### Security Warning

```typescript
// ⚠️ DEVELOPMENT ONLY - Disable JWT verification
// Deploy command: supabase functions deploy my-function --no-verify-jwt
// Anyone can invoke your function without authentication!

// ✅ PRODUCTION - Always verify JWT
// Default behavior - function requires valid JWT in Authorization header
```

---

## 7. Storage

### Initialize Storage Client

```typescript
// Client-side (uses anon key)
const { data, error } = await supabase.storage
  .from('avatars')
  .upload(`${userId}/avatar.png`, file)

// Server-side (uses service role key)
import { createClient } from '@supabase/supabase-js'

const supabase = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

const { data, error } = await supabase.storage
  .from('private-files')
  .upload(`${userId}/document.pdf`, file)
```

### Storage Best Practices

```typescript
// 1. Use RLS policies for buckets
// SQL migration:
CREATE POLICY "users_upload_own_avatar"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'avatars' AND
  (storage.foldername(name))[1] = (SELECT auth.uid()::TEXT)
);

// 2. Validate file types
const allowedTypes = ['image/jpeg', 'image/png', 'image/webp']
if (!allowedTypes.includes(file.type)) {
  throw new Error('Invalid file type')
}

// 3. Limit file size (in bucket settings or code)
const maxSize = 5 * 1024 * 1024 // 5MB
if (file.size > maxSize) {
  throw new Error('File too large')
}

// 4. Generate unique filenames
const fileExt = file.name.split('.').pop()
const fileName = `${crypto.randomUUID()}.${fileExt}`
const filePath = `${userId}/${fileName}`
```

---

## 8. Environment Variables & Secrets

### Environment Variable Setup

```bash
# .env.local (gitignored)
NEXT_PUBLIC_SUPABASE_URL=https://xxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGc...
SUPABASE_SERVICE_ROLE_KEY=eyJhbGc...  # Server-side only!

# .env.example (committed to git)
NEXT_PUBLIC_SUPABASE_URL=your-supabase-url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
```

### Edge Function Secrets

```bash
# Set secrets for Edge Functions
supabase secrets set OPENAI_API_KEY=sk-xxx
supabase secrets set STRIPE_SECRET_KEY=sk_test_xxx

# List secrets
supabase secrets list

# Unset secret
supabase secrets unset OPENAI_API_KEY
```

### Using secrets in config.toml

```toml
# supabase/config.toml

[auth.external.github]
enabled = true
client_id = "env(GITHUB_CLIENT_ID)"
secret = "env(GITHUB_CLIENT_SECRET)"
redirect_uri = "https://example.com/auth/callback"
```

---

## 9. Client Initialization

### Browser Client (Next.js)

```typescript
// utils/supabase/client.ts
import { createBrowserClient } from '@supabase/ssr'

export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  )
}
```

### Server Client (Next.js)

```typescript
// utils/supabase/server.ts
import { createServerClient, type CookieOptions } from '@supabase/ssr'
import { cookies } from 'next/headers'

export function createClient() {
  const cookieStore = cookies()

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        get(name: string) {
          return cookieStore.get(name)?.value
        },
        set(name: string, value: string, options: CookieOptions) {
          cookieStore.set({ name, value, ...options })
        },
        remove(name: string, options: CookieOptions) {
          cookieStore.set({ name, value: '', ...options })
        },
      },
    }
  )
}
```

### Middleware Client (Next.js)

```typescript
// middleware.ts
import { createServerClient, type CookieOptions } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

export async function middleware(request: NextRequest) {
  let response = NextResponse.next({
    request: {
      headers: request.headers,
    },
  })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        get(name: string) {
          return request.cookies.get(name)?.value
        },
        set(name: string, value: string, options: CookieOptions) {
          request.cookies.set({ name, value, ...options })
          response = NextResponse.next({
            request: {
              headers: request.headers,
            },
          })
          response.cookies.set({ name, value, ...options })
        },
        remove(name: string, options: CookieOptions) {
          request.cookies.set({ name, value: '', ...options })
          response = NextResponse.next({
            request: {
              headers: request.headers,
            },
          })
          response.cookies.set({ name, value: '', ...options })
        },
      },
    }
  )

  await supabase.auth.getUser()

  return response
}
```

---

## 10. Error Handling

### Standard Error Pattern

```typescript
// Supabase operations return { data, error }
const { data, error } = await supabase
  .from('todos')
  .select('*')

if (error) {
  console.error('Database error:', error.message)
  console.error('Error code:', error.code)
  console.error('Error details:', error.details)
  throw error
}

// data is guaranteed to be present here
console.log('Todos:', data)
```

### Error Handling with Try-Catch

```typescript
try {
  const { data, error } = await supabase
    .from('todos')
    .insert({ task: 'Buy milk', user_id: user.id })
    .select()
    .single()

  if (error) throw error

  return { success: true, data }
} catch (error) {
  console.error('Error creating todo:', error)
  return {
    success: false,
    error: error instanceof Error ? error.message : 'Unknown error'
  }
}
```

### Throw-on-Error Mode

```typescript
import { StorageClient, StorageApiError } from '@supabase/storage-js'

const storage = new StorageClient(url, options)
storage.throwOnError()

try {
  const { data } = await storage.from('bucket').upload('file.txt', file)
  // data is guaranteed to be present
  console.log('Uploaded:', data)
} catch (error) {
  if (error instanceof StorageApiError) {
    console.error('Storage error:', error.statusCode, error.message)
  }
}
```

---

## 11. Testing

### Test Structure

```typescript
// supabase/tests/database-test.ts

import { createClient } from '@supabase/supabase-js'

const supabase = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
)

Deno.test('RLS: Users can only see their own todos', async () => {
  // Setup: Create test users
  const { data: user1 } = await supabase.auth.admin.createUser({
    email: 'user1@test.com',
    password: 'password123'
  })

  const { data: user2 } = await supabase.auth.admin.createUser({
    email: 'user2@test.com',
    password: 'password123'
  })

  // Create todos as user1
  const client1 = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_ANON_KEY')!,
    {
      global: {
        headers: { Authorization: `Bearer ${user1.session.access_token}` }
      }
    }
  )

  await client1.from('todos').insert({ task: 'User 1 todo' })

  // Create todos as user2
  const client2 = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_ANON_KEY')!,
    {
      global: {
        headers: { Authorization: `Bearer ${user2.session.access_token}` }
      }
    }
  )

  await client2.from('todos').insert({ task: 'User 2 todo' })

  // Test: User1 should only see their own todos
  const { data: user1Todos } = await client1.from('todos').select('*')
  assertEquals(user1Todos.length, 1)
  assertEquals(user1Todos[0].task, 'User 1 todo')

  // Cleanup
  await supabase.auth.admin.deleteUser(user1.user.id)
  await supabase.auth.admin.deleteUser(user2.user.id)
})
```

### Test Best Practices

1. **Use transactions for isolation**
   ```sql
   BEGIN;
     -- Test setup
     -- Run test
     -- Verify results
   ROLLBACK; -- Cleanup
   ```

2. **Test all CRUD operations**
   - Create, Read, Update, Delete

3. **Test with different roles**
   - Anonymous users
   - Authenticated users
   - Admin users

4. **Test negative cases**
   - What users should NOT be able to do

5. **Run tests in CI/CD**
   ```bash
   # GitHub Actions
   - name: Run database tests
     run: supabase test db
   ```

---

## 12. Performance Optimization

### RLS Performance

1. **Always specify role with `TO` clause**
2. **Add indexes on RLS columns**
3. **Use client-side filters with RLS**
4. **Use security definer functions for complex queries**
5. **Wrap security definer functions in SELECT for caching**

### Query Optimization

```typescript
// BAD - N+1 query problem
const { data: users } = await supabase.from('users').select('*')
for (const user of users) {
  const { data: posts } = await supabase
    .from('posts')
    .select('*')
    .eq('author_id', user.id)
}

// GOOD - Single query with join
const { data } = await supabase
  .from('users')
  .select(`
    *,
    posts (*)
  `)
```

### Realtime Optimization

```typescript
// BAD - Global channel (all clients receive all messages)
const channel = supabase.channel('messages')

// GOOD - Granular channels (only interested clients)
const channel = supabase.channel(`room:${roomId}:messages`)
const channel = supabase.channel(`user:${userId}:notifications`)
```

---

## 13. CI/CD & Deployment

### Local Development

```bash
# Start local Supabase
supabase start

# Create new migration
supabase migration new add_users_table

# Apply migrations
supabase db push

# Generate TypeScript types
supabase gen types typescript --local > database.types.ts

# Run Edge Function locally
supabase functions serve hello-world

# Run tests
supabase test db
```

### Production Deployment

```bash
# Link to remote project
supabase link --project-ref your-project-ref

# Push migrations
supabase db push --db-url postgresql://user:pass@db.xxx.supabase.co:5432/postgres

# Deploy Edge Functions
supabase functions deploy hello-world

# Set secrets
supabase secrets set OPENAI_API_KEY=sk-xxx --project-ref your-project-ref

# Generate production types
supabase gen types typescript --project-id your-project-ref > database.types.ts
```

### GitHub Actions

```yaml
# .github/workflows/test.yml
name: Test Database

on:
  pull_request:
    branches: [main]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3

      - name: Setup Supabase CLI
        uses: supabase/setup-cli@v1

      - name: Start Supabase
        run: supabase start

      - name: Run database tests
        run: supabase test db

      - name: Generate types
        run: supabase gen types typescript --local > database.types.ts

      - name: Check for type changes
        run: git diff --exit-code database.types.ts
```

---

## Additional Resources

- **Official Docs:** https://supabase.com/docs
- **RLS Guide:** https://supabase.com/docs/guides/auth/row-level-security
- **Security:** https://supabase.com/docs/guides/database/secure-data
- **Edge Functions:** https://supabase.com/docs/guides/functions
- **CLI Reference:** https://supabase.com/docs/reference/cli

---

## Quick Checklist

### Before Production

- [ ] All tables have RLS enabled
- [ ] All RLS policies specify `TO authenticated` or `TO anon`
- [ ] Service role key is NEVER exposed in client code
- [ ] All environment variables are properly secured
- [ ] Database indexes added for RLS columns
- [ ] Edge Functions have proper error handling
- [ ] Storage buckets have RLS policies
- [ ] All inputs are validated (Zod schemas)
- [ ] Tests cover RLS policies
- [ ] TypeScript types are generated and up-to-date
- [ ] Secrets are stored in platform secret manager
- [ ] CI/CD pipeline runs tests
- [ ] Rate limiting configured for sensitive endpoints
- [ ] CORS properly configured for Edge Functions
- [ ] Backup strategy in place

---

**Last Updated:** 2025-11-24
**Maintained By:** Engineering Team
