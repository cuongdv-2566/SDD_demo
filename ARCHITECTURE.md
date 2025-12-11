# 🏗️ Supabase + Next.js Architecture Documentation

## 📊 System Architecture Overview

```
┌─────────────────────────────────────────────────────────────────────────┐
│                         CLIENT LAYER (Browser)                           │
├─────────────────────────────────────────────────────────────────────────┤
│  Next.js App (http://localhost:3000)                                    │
│  ├── app/                     - Next.js 13+ App Router                  │
│  ├── middleware.ts            - Auth session management                 │
│  └── utils/supabase/client.ts - Client-side Supabase client            │
└─────────────────────────────────────────────────────────────────────────┘
                                    ↓ HTTP/WebSocket
┌─────────────────────────────────────────────────────────────────────────┐
│                      SUPABASE SERVICES LAYER                             │
├─────────────────────────────────────────────────────────────────────────┤
│  Kong API Gateway (http://localhost:54321)                              │
│  ├── REST API          - PostgREST (auto-generated from schema)        │
│  ├── GraphQL API       - GraphQL endpoints                              │
│  ├── Realtime          - WebSocket subscriptions                        │
│  └── Storage API       - File upload/download                           │
└─────────────────────────────────────────────────────────────────────────┘
                                    ↓
┌─────────────────────────────────────────────────────────────────────────┐
│                      AUTHENTICATION LAYER                                │
├─────────────────────────────────────────────────────────────────────────┤
│  GoTrue Auth Server                                                      │
│  ├── JWT Token Management   - Issue & refresh tokens                    │
│  ├── User Management        - Sign up, login, logout                    │
│  ├── OAuth Providers        - Google, GitHub, etc.                      │
│  └── Email/Password         - Traditional authentication                │
└─────────────────────────────────────────────────────────────────────────┘
                                    ↓
┌─────────────────────────────────────────────────────────────────────────┐
│                         DATABASE LAYER                                   │
├─────────────────────────────────────────────────────────────────────────┤
│  PostgreSQL 17 (postgresql://localhost:54322)                           │
│  ├── auth.users            - User accounts (managed by GoTrue)          │
│  ├── public.profiles       - User profile data                          │
│  ├── Row Level Security    - Data access control                        │
│  ├── Triggers              - Auto-create profiles                       │
│  └── Functions             - Custom database logic                      │
└─────────────────────────────────────────────────────────────────────────┘
                                    ↓
┌─────────────────────────────────────────────────────────────────────────┐
│                      MANAGEMENT & TOOLING                                │
├─────────────────────────────────────────────────────────────────────────┤
│  ├── Supabase Studio (http://localhost:54323) - DB Management UI       │
│  ├── Inbucket (http://localhost:54324)        - Email Testing          │
│  ├── Makefile                                  - Automation Tool        │
│  └── Supabase CLI                              - Project Management     │
└─────────────────────────────────────────────────────────────────────────┘
```

## 🔐 Authentication Flow

```
┌──────────┐
│  User    │
│ (Browser)│
└────┬─────┘
     │ 1. Visit protected route
     ↓
┌────────────────┐
│ middleware.ts  │ → Runs on EVERY request
└────┬───────────┘
     │ 2. Check if auth session exists
     ↓
┌──────────────────────────┐
│ utils/supabase/          │
│ middleware.ts            │
│ ↓                        │
│ updateSession(request)   │ → Refresh JWT token if needed
└────┬─────────────────────┘
     │ 3. Token valid?
     ↓
┌────┴────┐
│  YES    │                    ┌────────┐
├─────────┤                    │   NO   │
│ Continue│                    ├────────┤
│ to page │                    │Redirect│
└─────────┘                    │to login│
                               └────────┘
```

### Session Management Details

1. **Initial Login**:
   ```
   User enters credentials → GoTrue validates → JWT issued → Stored in HTTP-only cookie
   ```

2. **Subsequent Requests**:
   ```
   Request → Middleware reads cookie → Check expiry → Refresh if needed → Continue
   ```

3. **Token Refresh**:
   ```typescript
   // utils/supabase/middleware.ts
   export async function updateSession(request: NextRequest) {
     // Refresh token logic
     // Updates cookie with new JWT
     // Returns modified response
   }
   ```

## 🗄️ Database Security Architecture

### Two-Layer Security Model

```
┌─────────────────────────────────────────────────────────────┐
│              LAYER 1: PostgreSQL Grants                     │
├─────────────────────────────────────────────────────────────┤
│  GRANT ALL ON profiles TO anon;                             │
│  GRANT ALL ON profiles TO authenticated;                    │
│  GRANT ALL ON profiles TO service_role;                     │
│                                                              │
│  Purpose: Enable base-level table access for roles          │
│  Note: Broad permissions, NOT the actual security           │
└─────────────────────────────────────────────────────────────┘
                          ↓
┌─────────────────────────────────────────────────────────────┐
│         LAYER 2: Row Level Security (RLS) Policies          │
├─────────────────────────────────────────────────────────────┤
│  CREATE POLICY "Public profiles are viewable"               │
│    ON profiles FOR SELECT                                   │
│    USING (true);  -- Anyone can read                        │
│                                                              │
│  CREATE POLICY "Users can update own profile"               │
│    ON profiles FOR UPDATE                                   │
│    USING (auth.uid() = id);  -- Only your own               │
│                                                              │
│  Purpose: Actual access control on row-by-row basis         │
│  Evaluated: On EVERY database query                         │
└─────────────────────────────────────────────────────────────┘
```

### RLS Policy Evaluation Flow

```
User makes request (e.g., UPDATE profiles SET name = 'John')
    ↓
PostgREST receives request with JWT
    ↓
PostgreSQL checks RLS policies
    ↓
Policy: USING (auth.uid() = id)
    ↓
    ├─ auth.uid() extracts user ID from JWT
    ├─ Compares with row's 'id' column
    └─ Returns only matching rows
    ↓
User can only update their own profile ✓
```

## 📝 Migration Workflow

```
┌──────────────────────────────────────────────────────────────┐
│                    DEVELOPMENT CYCLE                          │
└──────────────────────────────────────────────────────────────┘

1. CREATE MIGRATION
   make migration-new name="add_posts_table"
   ↓
   File created: supabase/migrations/20251111_add_posts_table.sql

2. WRITE SQL
   CREATE TABLE posts (
     id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
     title TEXT NOT NULL,
     user_id UUID REFERENCES auth.users(id)
   );
   ALTER TABLE posts ENABLE ROW LEVEL SECURITY;

3. TEST LOCALLY
   make db-reset
   ↓
   Database reset → Migrations applied → Seeds loaded

4. GENERATE TYPES
   make gen-types
   ↓
   TypeScript types created at: web/types/supabase.ts

5. DEVELOP FEATURE
   Use types in Next.js app:
   import { Database } from '@/types/supabase'
   type Post = Database['public']['Tables']['posts']['Row']

6. DEPLOY TO PRODUCTION
   make backup              # Safety first!
   make remote-deploy       # Deploy migrations
   ↓
   Production database updated ✓
```

## 🔄 Data Flow Architecture

### Reading Data (SELECT)

```
Next.js Page/Component
    ↓
import { createClient } from '@/utils/supabase/client'
const supabase = createClient()
    ↓
const { data } = await supabase
  .from('profiles')
  .select('*')
    ↓
Request sent to: http://localhost:54321/rest/v1/profiles
    ↓
Kong API Gateway
    ↓
PostgREST (translates to SQL)
    ↓
PostgreSQL (applies RLS policies)
    ↓
SELECT * FROM profiles WHERE <RLS policy conditions>
    ↓
Return filtered data
    ↓
Next.js receives data
    ↓
Render in UI
```

### Writing Data (INSERT/UPDATE/DELETE)

```
Next.js Form Submit
    ↓
const { error } = await supabase
  .from('profiles')
  .update({ name: 'John' })
  .eq('id', userId)
    ↓
Request sent with JWT in Authorization header
    ↓
Kong API Gateway
    ↓
PostgREST validates JWT
    ↓
PostgreSQL applies RLS policies
    ↓
UPDATE profiles SET name = 'John'
WHERE id = userId
  AND <RLS policy: auth.uid() = id>
    ↓
If policy passes → Update succeeds ✓
If policy fails → Error 403 ✗
    ↓
Response to Next.js
    ↓
Handle success/error in UI
```

## 🚀 Makefile Command Flow

### Typical Development Session

```
1. START SERVICES
   make start
   ├─ supabase start
   ├─ Starts Docker containers
   │  ├─ PostgreSQL
   │  ├─ Kong API Gateway
   │  ├─ GoTrue Auth
   │  ├─ PostgREST
   │  ├─ Realtime
   │  ├─ Storage
   │  └─ Studio
   └─ Display service URLs

2. MAKE SCHEMA CHANGES
   make migration-new name="add_feature"
   ├─ Creates migration file
   └─ Edit SQL in supabase/migrations/

3. TEST MIGRATION
   make db-reset
   ├─ Drops all tables
   ├─ Applies ALL migrations in order
   └─ Loads seed data

4. UPDATE TYPES
   make gen-types
   ├─ Introspects database schema
   ├─ Generates TypeScript interfaces
   └─ Saves to web/types/supabase.ts

5. DEVELOP FEATURE
   make web-dev
   ├─ cd web/
   ├─ pnpm dev
   └─ Next.js dev server on port 3000

6. DEPLOY
   make remote-deploy
   ├─ Asks for confirmation
   ├─ supabase db push
   └─ Migrations applied to production
```

## 🔍 Type Safety Flow

```
┌────────────────────────────────────────────────────────────┐
│                    DATABASE SCHEMA                          │
│                                                             │
│  CREATE TABLE profiles (                                    │
│    id UUID PRIMARY KEY,                                     │
│    username TEXT,                                           │
│    full_name TEXT                                           │
│  );                                                         │
└────────────────────────────────────────────────────────────┘
                          ↓
                   make gen-types
                          ↓
┌────────────────────────────────────────────────────────────┐
│              TYPESCRIPT TYPES (Generated)                   │
│                                                             │
│  export type Database = {                                   │
│    public: {                                                │
│      Tables: {                                              │
│        profiles: {                                          │
│          Row: {                                             │
│            id: string                                       │
│            username: string | null                          │
│            full_name: string | null                         │
│          }                                                  │
│        }                                                    │
│      }                                                      │
│    }                                                        │
│  }                                                          │
└────────────────────────────────────────────────────────────┘
                          ↓
                 Import in Next.js
                          ↓
┌────────────────────────────────────────────────────────────┐
│                  NEXT.JS COMPONENT                          │
│                                                             │
│  import { Database } from '@/types/supabase'                │
│                                                             │
│  type Profile = Database['public']['Tables']['profiles']['Row']│
│                                                             │
│  const profile: Profile = {                                 │
│    id: '123',                                               │
│    username: 'john',                                        │
│    full_name: 'John Doe'                                    │
│  }                                                          │
│                                                             │
│  // TypeScript ensures type safety!                        │
└────────────────────────────────────────────────────────────┘
```

## 📦 File Organization

```
supabase/
├── Makefile                      # Main automation tool
├── MAKEFILE_GUIDE.md             # Detailed documentation
├── README.md                     # Project overview
├── CHEAT_SHEET.txt               # Quick reference
├── ARCHITECTURE.md               # This file
│
├── supabase/
│   ├── config.toml               # Supabase configuration
│   │                             # Ports, auth settings, etc.
│   │
│   ├── migrations/               # Database migrations
│   │   ├── 20251108_*.sql       # Applied in chronological order
│   │   ├── 20251110_*.sql       # Each file = one migration
│   │   └── ...                  # Immutable once applied
│   │
│   └── seed.sql                  # Test data for development
│
└── web/                          # Next.js application
    ├── middleware.ts             # Auth session refresh
    │
    ├── app/                      # Next.js 13+ App Router
    │   ├── account/             # User account pages
    │   ├── auth/                # Auth callback routes
    │   ├── login/               # Login page
    │   └── page.tsx             # Home page
    │
    ├── utils/supabase/          # Supabase clients
    │   ├── client.ts            # Client-side (browser)
    │   ├── server.ts            # Server-side (SSR)
    │   └── middleware.ts        # Middleware-specific
    │
    └── types/
        └── supabase.ts          # Generated database types
```

## 🔄 Environment Configuration

```
┌─────────────────────────────────────────────────────────────┐
│                   DEVELOPMENT (Local)                        │
├─────────────────────────────────────────────────────────────┤
│  .env.local:                                                 │
│    NEXT_PUBLIC_SUPABASE_URL=http://localhost:54321          │
│    NEXT_PUBLIC_SUPABASE_ANON_KEY=<local-anon-key>           │
│                                                              │
│  Get values from: make status                               │
└─────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────┐
│                 PRODUCTION (Remote)                          │
├─────────────────────────────────────────────────────────────┤
│  .env.production:                                            │
│    NEXT_PUBLIC_SUPABASE_URL=https://abc.supabase.co         │
│    NEXT_PUBLIC_SUPABASE_ANON_KEY=<prod-anon-key>            │
│                                                              │
│  Get values from: Supabase Dashboard → Settings → API       │
└─────────────────────────────────────────────────────────────┘
```

## 🎯 Key Architectural Decisions

### 1. **Direct Database Access**
- **Why**: Supabase clients connect directly to PostgreSQL via PostgREST
- **Benefit**: No need to write API endpoints, auto-generated from schema
- **Security**: RLS policies enforce access control at database level

### 2. **Middleware-Based Auth**
- **Why**: Next.js middleware runs on every request
- **Benefit**: Automatic JWT token refresh, transparent to user
- **Implementation**: `web/middleware.ts` + `utils/supabase/middleware.ts`

### 3. **Type Generation**
- **Why**: Single source of truth (database schema)
- **Benefit**: Type safety between database and TypeScript code
- **Tool**: `supabase gen types typescript --local`

### 4. **Migration-First Approach**
- **Why**: Version control for database schema
- **Benefit**: Reproducible, trackable database changes
- **Workflow**: Write migration → Test locally → Deploy to prod

### 5. **Makefile Automation**
- **Why**: Complex multi-step operations (reset DB, generate types, etc.)
- **Benefit**: Consistent, documented, easy-to-use commands
- **Usage**: `make [command]` instead of remembering CLI flags

## 📊 Performance Considerations

### Connection Pooling
```
Next.js Server
    ↓
Supabase Client (connection pool)
    ↓ (reuses connections)
PostgreSQL
```

### Caching Strategy
```
Static Pages (ISR)
    ↓
Revalidate periodically
    ↓
Fetch fresh data from Supabase
```

### Real-time Subscriptions
```
User subscribes to table changes
    ↓
WebSocket connection to Realtime server
    ↓
PostgreSQL sends notifications
    ↓
Client receives updates instantly
```

## 🛡️ Security Best Practices

1. **Never expose service_role key to client**
2. **Always enable RLS on public tables**
3. **Use NEXT_PUBLIC_ prefix only for safe values**
4. **Keep .env.local out of version control**
5. **Validate input on both client and server**
6. **Use HTTPS in production**
7. **Regularly update dependencies**

---

## 📚 Further Reading

- **Supabase Architecture**: https://supabase.com/docs/guides/architecture
- **PostgREST API**: https://postgrest.org/
- **Row Level Security**: https://supabase.com/docs/guides/auth/row-level-security
- **Next.js Middleware**: https://nextjs.org/docs/app/building-your-application/routing/middleware

---

**Last Updated**: November 11, 2025
**Maintained by**: Your Team
**Questions?**: Run `make help` or `make doctor`
