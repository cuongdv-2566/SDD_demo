# Research: Microblog CMS Technical Decisions

**Feature**: 001-microblog-cms  
**Date**: 2025-12-11  
**Status**: Complete

## Executive Summary

This feature adds microblog CMS functionality to an existing Next.js 16 + Supabase project. All technical decisions leverage the current stack without introducing new dependencies. The implementation follows existing project patterns for authentication, database access, and UI components.

## Technology Stack Decisions

### Frontend Stack ✓ CONFIRMED

**Decision**: Next.js 16 (App Router) + React 19 + TypeScript  
**Rationale**:
- Existing project already uses Next.js 16 with App Router
- Server Components for initial page loads (SEO-friendly for blog content)
- Server Actions for mutations (post creation, comment moderation)
- Client Components only where interactivity needed (forms, moderation UI)

**Alternatives Considered**:
- Starting new SPA framework: Rejected - unnecessary complexity, breaks existing patterns
- Pages Router migration: Rejected - App Router already in use

**Dependencies** (already installed):
- next@16.0.8
- react@19.2.1
- typescript@^5

---

### Backend & Database ✓ CONFIRMED

**Decision**: Supabase (PostgreSQL 17 + PostgREST + GoTrue Auth)  
**Rationale**:
- Existing project uses Supabase for all data persistence
- PostgreSQL provides robust relational model for posts, tags, comments
- Row Level Security (RLS) handles authorization requirements (FR-023 to FR-026)
- Real-time subscriptions available if needed for future features

**Alternatives Considered**:
- Separate API service: Rejected - adds unnecessary complexity for CRUD operations
- File-based storage: Rejected - no query capabilities, no RLS

**Database Features Used**:
- Tables with foreign keys (posts, tags, article_tags junction, comments)
- RLS policies for author-only access
- Soft delete via `deleted_at` timestamp (FR-006)
- Indexes on frequently queried columns (status, published_at, tag filtering)

---

### Styling & UI ✓ CONFIRMED

**Decision**: TailwindCSS 4 + clsx  
**Rationale**:
- Existing project uses Tailwind for all UI styling
- Utility-first approach speeds up microblog UI development
- Mobile-responsive by default (10 posts/page mobile-friendly requirement)

**Alternatives Considered**:
- CSS Modules: Rejected - breaks existing styling patterns
- Component library (MUI, Chakra): Rejected - adds unnecessary bundle size

**Dependencies** (already installed):
- tailwindcss@^4
- @tailwindcss/postcss@^4

---

### Form Validation ✓ CONFIRMED

**Decision**: Zod + react-hook-form  
**Rationale**:
- Existing project pattern for form handling
- Type-safe schema validation (FR-001 to FR-017 validation requirements)
- Client + server validation (Server Actions validate with same Zod schemas)

**Alternatives Considered**:
- Yup: Rejected - Zod already used in project
- Manual validation: Rejected - error-prone, no type inference

**Required Schemas**:
- Post creation/edit schema (title, content, tags)
- Comment submission schema (name, text)
- Tag input schema (normalized names)

---

### Authentication & Authorization ✓ CONFIRMED

**Decision**: Supabase GoTrue Auth + RLS Policies  
**Rationale**:
- Assumption #1: "Authors are pre-authenticated"
- Use existing `auth.users` table for authors
- RLS enforces FR-024 (author-only post editing) and FR-025 (own-post comment moderation)

**Authorization Patterns**:
- Posts: `auth.uid() = author_id` policies
- Comments: Check `posts.author_id = auth.uid()` for moderation access
- Public read access for published posts (FR-026)

**Alternatives Considered**:
- Custom auth system: Rejected - Supabase auth already handles sessions
- Role-based access control: Not needed - binary author/reader distinction sufficient

---

### Testing Strategy ✓ DEFINED

**Decision**: No test framework currently in project (per AGENTS.md)  
**Rationale**:
- Current project has "No test framework"
- Testing approach deferred to implementation phase
- Manual QA against acceptance scenarios in spec

**Future Consideration**:
- If tests required: Vitest for unit tests, Playwright for E2E
- Follow TDD if spec explicitly requires it

---

## Architecture Patterns

### Data Model Decisions

**Post Status Management**:
- Enum: `draft`, `published`, `deleted`
- State transitions: draft ↔ published, published → deleted (soft delete)
- `deleted_at` timestamp for soft delete (FR-006)

**Tag Normalization**:
- Lowercase + trim on insert/update (FR-008)
- Many-to-many via `post_tags` junction table
- Unique constraint on normalized tag name

**Comment Moderation Flow**:
- Status enum: `pending`, `approved`, `rejected`
- Default to `pending` on creation (FR-013)
- Only post author can moderate (FR-025 - decentralized)

---

### Page Routes (Next.js App Router)

```
web/app/
├── page.tsx                    # Homepage timeline (US4, FR-18/19/20)
├── posts/
│   ├── new/page.tsx           # Create post form (US1, FR-01/02)
│   ├── [slug]/
│   │   ├── page.tsx           # View post (FR-21)
│   │   └── edit/page.tsx      # Edit post (US1, FR-03/04/05)
├── tags/
│   ├── page.tsx               # Tag directory (US2, FR-10)
│   └── [slug]/page.tsx        # Posts by tag (US2, FR-11)
└── moderation/
    └── page.tsx               # Comment moderation queue (US3, FR-14/15)
```

---

### Server Actions Pattern

Following existing project convention:

```typescript
// app/posts/actions.ts
'use server'

import { z } from 'zod'
import { createClient } from '@/utils/supabase/server'

const postSchema = z.object({
  title: z.string().min(1).max(200),
  content: z.string().min(1),
  tags: z.array(z.string()).optional()
})

export async function createPost(data: unknown) {
  const supabase = createClient()
  
  // 1. Auth check (FR-24)
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Unauthorized' }
  
  // 2. Validation
  const validation = postSchema.safeParse(data)
  if (!validation.success) return { error: 'Invalid data' }
  
  // 3. Insert post + tags in transaction
  // 4. Revalidate homepage cache
  
  return { success: true, data: result }
}
```

---

## Database Schema Design

### Tables

**posts**:
- id (uuid, PK)
- author_id (uuid, FK → auth.users)
- title (text, NOT NULL)
- content (text, NOT NULL)
- slug (text, UNIQUE, generated from title)
- status (enum: draft|published|deleted)
- created_at (timestamptz)
- published_at (timestamptz, nullable)
- deleted_at (timestamptz, nullable)
- INDEX on (status, published_at DESC) for homepage query
- INDEX on (author_id) for RLS performance

**tags**:
- id (uuid, PK)
- name (text, UNIQUE, normalized)
- slug (text, UNIQUE)
- INDEX on (name)

**post_tags** (junction):
- post_id (uuid, FK → posts)
- tag_id (uuid, FK → tags)
- PRIMARY KEY (post_id, tag_id)

**comments**:
- id (uuid, PK)
- post_id (uuid, FK → posts)
- commenter_name (text, NOT NULL)
- comment_text (text, NOT NULL)
- status (enum: pending|approved|rejected)
- created_at (timestamptz)
- INDEX on (post_id, status) for moderation queries

---

### RLS Policies

**posts**:
- SELECT: `status = 'published' OR auth.uid() = author_id`
- INSERT: `auth.uid() IS NOT NULL` (authenticated authors only)
- UPDATE: `auth.uid() = author_id`
- DELETE: Not allowed (soft delete via UPDATE)

**tags**:
- SELECT: Public read
- INSERT: Authors only (via post creation)
- UPDATE/DELETE: Not allowed (immutable after creation)

**post_tags**:
- SELECT: Public read for published posts
- INSERT/DELETE: Authors via post operations only

**comments**:
- SELECT: `status = 'approved' OR (SELECT author_id FROM posts WHERE id = post_id) = auth.uid()`
- INSERT: Public (anonymous comments allowed per FR-26)
- UPDATE: `(SELECT author_id FROM posts WHERE id = post_id) = auth.uid()` (moderation only)
- DELETE: Same as UPDATE

---

## Performance Considerations

### Database Indexes (SC-002: <2s page loads)

```sql
-- Homepage query optimization
CREATE INDEX idx_posts_timeline ON posts(status, published_at DESC) WHERE status = 'published';

-- Tag filtering optimization (SC-003: <1s tag filtering)
CREATE INDEX idx_post_tags_tag_id ON post_tags(tag_id);
CREATE INDEX idx_tags_name ON tags(name);

-- RLS performance
CREATE INDEX idx_posts_author_id ON posts(author_id);
CREATE INDEX idx_comments_post_id_status ON comments(post_id, status);
```

### Caching Strategy

- Next.js Server Components: Cache homepage by default
- Revalidate on: post publish/unpublish, tag changes
- Use `revalidatePath()` in Server Actions

### Pagination (10 posts/page - Assumption #10)

- Use `OFFSET/LIMIT` with `published_at DESC` ordering
- Consider cursor-based pagination if >1000 posts

---

## Security Implementation

Following AGENTS.md Security-First Development:

### RLS Checklist
- [x] RLS enabled on all tables
- [x] RLS forced on all tables
- [x] Policies for ALL operations (SELECT, INSERT, UPDATE, DELETE)
- [x] Policies specify `TO authenticated` or `TO anon`
- [x] Policies check `auth.uid() IS NOT NULL`
- [x] Indexes on RLS columns (author_id, post_id)

### Server Action Security
- [x] All actions check `auth.getUser()`
- [x] Ownership verified before updates (author_id check)
- [x] Zod validation on all inputs
- [x] Errors sanitized (no internal details)

### Data Integrity
- [x] Soft delete prevents broken links (FR-006)
- [x] Foreign key constraints (CASCADE on post delete → comments deleted)
- [x] Tag normalization prevents duplicates (FR-008)

---

## Migration from Existing Project

### Existing Tables/Patterns to Reuse

From AGENTS.md context, the project already has:
- Authentication system (Supabase Auth)
- `articles` table pattern (can model posts after this)
- `article_tags` junction table pattern (reuse for post_tags)
- Server Actions pattern in `app/articles/`
- Component patterns in `web/components/`

**Migration Strategy**:
- Rename concepts: articles → posts (microblog context)
- Add comment system (new functionality)
- Add soft delete support (enhanced from articles)
- Add moderation interface (new functionality)

---

## Open Questions: None

All technical decisions are concrete and aligned with:
- Existing project stack (Next.js 16, Supabase, TypeScript)
- Performance requirements (SC-001 through SC-008)
- Security requirements (FR-023 through FR-026)
- Functional requirements (FR-001 through FR-022)

---

## Next Steps (Phase 1)

1. Generate `data-model.md` with detailed entity schemas
2. Generate API contracts in `contracts/` (Server Action signatures)
3. Generate `quickstart.md` for developer onboarding
4. Update agent context with microblog-specific patterns
