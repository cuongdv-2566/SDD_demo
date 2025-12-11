# Implementation Plan: Microblog CMS

**Branch**: `001-microblog-cms` | **Date**: 2025-12-11 | **Spec**: [spec.md](./spec.md)  
**Input**: Feature specification from `/specs/001-microblog-cms/spec.md`

## Summary

Build a microblog content management system that enables authors to create, tag, and publish short posts, while allowing readers to browse content by tags and submit comments that require moderation. The system leverages the existing Next.js 16 + Supabase stack with PostgreSQL for data persistence, RLS for authorization, and Server Actions for mutations.

**Core Value**: Minimal viable blogging platform with essential features - post management (draft/publish workflow), tag-based organization, and moderated reader engagement through comments.

**Technical Approach**: Incremental feature addition to existing Next.js/Supabase project following established patterns. No new dependencies required. Implementation follows 4 prioritized user stories for independent delivery.

---

## Technical Context

**Language/Version**: TypeScript 5 with strict mode  
**Primary Dependencies**: Next.js 16.0.8 (App Router), React 19.2.1, Supabase (PostgreSQL 17 + PostgREST + GoTrue Auth)  
**Storage**: PostgreSQL 17 via Supabase (4 tables: posts, tags, post_tags, comments)  
**Testing**: Manual QA against acceptance scenarios (no test framework in current project)  
**Target Platform**: Web application (server-side rendering + client-side interactivity)  
**Project Type**: Web application (frontend + backend integrated)  
**Performance Goals**: <2s page loads, <1s tag filtering, 10 posts/page pagination  
**Constraints**: 10 posts per page pagination, soft delete for data integrity, decentralized comment moderation  
**Scale/Scope**: Low-to-medium traffic microblog (optimized for <1000 posts, room to scale to 10k+ with indexes)

---

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

**Status**: ✅ PASS (No constitution defined)

The project's `.specify/memory/constitution.md` is currently a template with no defined principles. Therefore, there are no governance constraints to enforce.

**Note**: If a constitution is ratified in the future, this feature should be reviewed for compliance with principles such as:
- Library-first architecture (if applicable)
- Test-first development (currently no test framework)
- Security-first patterns (already following AGENTS.md security checklist)

---

## Project Structure

### Documentation (this feature)

```text
specs/001-microblog-cms/
├── spec.md              # User stories, requirements, success criteria (COMPLETE)
├── plan.md              # This file (IN PROGRESS)
├── research.md          # Technical decisions and patterns (COMPLETE)
├── data-model.md        # Entity schemas and RLS policies (COMPLETE)
├── quickstart.md        # Developer implementation guide (COMPLETE)
├── checklists/
│   └── requirements.md  # Spec validation checklist (COMPLETE)
└── contracts/           # API contracts (COMPLETE)
    ├── post-actions.md  # Post CRUD Server Actions
    └── comment-actions.md  # Comment submission & moderation
```

### Source Code (repository root)

The project uses **Option 2: Web application** structure:

```text
web/
├── app/
│   ├── page.tsx                # Homepage timeline (US4)
│   ├── posts/
│   │   ├── actions.ts          # Post management Server Actions
│   │   ├── new/
│   │   │   └── page.tsx        # Create post form (US1)
│   │   └── [slug]/
│   │       ├── page.tsx        # View post (US1, US3)
│   │       └── edit/
│   │           └── page.tsx    # Edit post form (US1)
│   ├── tags/
│   │   ├── page.tsx            # Tag directory (US2)
│   │   └── [slug]/
│   │       └── page.tsx        # Posts filtered by tag (US2)
│   ├── comments/
│   │   └── actions.ts          # Comment submission & moderation Server Actions
│   └── moderation/
│       └── page.tsx            # Comment moderation queue (US3)
│
├── components/
│   ├── posts/
│   │   ├── NewPostForm.tsx     # Client component for post creation
│   │   ├── EditPostForm.tsx    # Client component for post editing
│   │   └── PostCard.tsx        # Post preview card
│   ├── comments/
│   │   ├── CommentForm.tsx     # Public comment submission
│   │   ├── CommentList.tsx     # Approved comments display
│   │   └── ModerationQueue.tsx # Author moderation interface
│   └── tags/
│       └── TagList.tsx         # Tag badges/links
│
└── lib/
    └── validations/
        ├── post.ts             # Zod schemas for posts
        └── comment.ts          # Zod schemas for comments

supabase/
└── migrations/
    └── YYYYMMDDHHMMSS_microblog_cms_schema.sql  # Database schema + RLS

types/
└── supabase.ts  # Auto-generated types (updated after migration)
```

**Structure Decision**: 

The project already uses a **web application** structure with `web/app/` following Next.js 16 App Router conventions. This feature integrates into the existing structure by:

1. **Routes**: Add new app directories for posts, tags, comments, moderation
2. **Server Actions**: Follow existing pattern (`actions.ts` files with `'use server'` directive)
3. **Components**: Place in `web/components/` organized by feature
4. **Validations**: Add Zod schemas to `web/lib/validations/`
5. **Database**: Supabase migrations in `supabase/migrations/`

This approach maintains consistency with the existing articles feature (posts are similar to articles but simpler).

---

## Complexity Tracking

> **Fill ONLY if Constitution Check has violations that must be justified**

No violations to track - constitution is not yet defined.

---

## Phase 0: Research (COMPLETE)

**Output**: `research.md`

**Key Decisions**:
- ✅ Tech stack confirmed: Next.js 16 + Supabase (no new dependencies)
- ✅ Database schema: 4 tables with RLS policies and performance indexes
- ✅ Architecture patterns: Server Actions, Server Components, Client Components
- ✅ Security implementation: Following AGENTS.md security-first checklist
- ✅ Performance strategy: Composite indexes, cache revalidation, pagination
- ✅ Migration strategy: Reuse existing article patterns, enhance with soft delete

**Outcome**: All technical unknowns resolved. Ready for design phase.

---

## Phase 1: Design (COMPLETE)

**Outputs**: 
- `data-model.md` - Complete database schema with RLS policies
- `contracts/post-actions.md` - Post management API
- `contracts/comment-actions.md` - Comment system API
- `quickstart.md` - Implementation guide

**Key Artifacts**:

### Data Model ✅
- **4 Entities**: Post, Tag, PostTag (junction), Comment
- **2 Enums**: post_status (draft/published/deleted), comment_status (pending/approved/rejected)
- **RLS Coverage**: Complete policies for all tables (SELECT, INSERT, UPDATE, DELETE)
- **Indexes**: Optimized for timeline queries, tag filtering, and moderation
- **Constraints**: Soft delete enforcement, timestamp validation, moderation metadata

### API Contracts ✅
- **Post Actions**: createPost, updatePost, publishPost, unpublishPost, deletePost
- **Comment Actions**: submitComment, moderateComment, deleteComment, getPendingComments, getApprovedComments
- **Validation**: Zod schemas for all inputs
- **Authorization**: Auth checks + ownership verification patterns
- **Type Safety**: Complete TypeScript signatures with inferred types

### Implementation Guide ✅
- **5-Step Quickstart**: Migration → Actions → Pages → Testing → Security
- **Code Examples**: Server Actions, Server Components, Client Components
- **Testing Scenarios**: Manual QA steps for all user stories
- **Troubleshooting**: Common issues and fixes
- **Success Criteria**: Checklist for feature completion

**Outcome**: Complete technical specification ready for implementation via `/speckit.tasks`.

---

## Constitution Re-Check (Post-Design)

**Status**: ✅ PASS (No constitution defined)

No additional violations introduced during design phase.

---

## Security Validation

Following AGENTS.md Security-First Development checklist:

### Database Security ✅
- [x] RLS enabled on all tables (posts, tags, post_tags, comments)
- [x] RLS forced on all tables
- [x] Policies created for ALL operations (SELECT, INSERT, UPDATE, DELETE)
- [x] Policies specify `TO authenticated` or `TO anon`
- [x] Policies check `auth.uid() IS NOT NULL` for authenticated operations
- [x] Indexes created on RLS columns (author_id, post_id)
- [x] Grants match intention (anon = read published, authenticated = CRUD own)
- [x] Helper functions not needed (RLS policies handle all logic)

### Authentication & Authorization ✅
- [x] All Server Actions check `auth.getUser()`
- [x] Ownership verified before updates/deletes (`author_id = auth.uid()`)
- [x] User-specific fields set explicitly (`author_id`, `moderated_by`)
- [x] Inputs validated with Zod schemas
- [x] Errors sanitized (generic error messages, no DB details)

### Storage Security ✅
- [x] Not applicable (text-only content, no file uploads)

### Additional Security Measures ✅
- [x] Soft delete prevents broken links (deleted_at timestamp)
- [x] Comment moderation prevents spam (pending → approved workflow)
- [x] Tag normalization prevents duplicate tags (UNIQUE on LOWER(name))
- [x] Foreign key CASCADE prevents orphaned data

---

## Performance Validation

Success criteria performance requirements:

| Metric | Requirement | Implementation |
|--------|-------------|----------------|
| SC-001 | Post creation <2 minutes | Server Actions with optimistic UI |
| SC-002 | Homepage load <2 seconds | `idx_posts_timeline` index + Server Components |
| SC-003 | Tag filtering <1 second | `idx_post_tags_tag_id` index |
| SC-004 | Comment feedback <1 second | Immediate UI update, async submission |
| SC-007 | Moderate 10 comments <1 minute | Batch UI with parallel requests |

**Index Strategy** (from data-model.md):
```sql
CREATE INDEX idx_posts_timeline ON posts(status, published_at DESC) WHERE status = 'published';
CREATE INDEX idx_post_tags_tag_id ON post_tags(tag_id);
CREATE INDEX idx_comments_post_status ON comments(post_id, status);
```

**Caching Strategy**:
- Next.js Server Components cache by default
- `revalidatePath()` after mutations (publish, comment approval)
- Pagination via OFFSET/LIMIT (10 posts per page)

---

## Implementation Readiness

**Pre-Implementation Checklist**:
- [x] Specification approved (all [NEEDS CLARIFICATION] resolved)
- [x] Technical decisions documented (research.md)
- [x] Data model defined with RLS policies (data-model.md)
- [x] API contracts specified (contracts/)
- [x] Implementation guide created (quickstart.md)
- [x] Security patterns validated (AGENTS.md checklist)
- [x] Performance strategy defined (indexes + caching)
- [x] Agent context prepared for update

**Next Command**: `/speckit.tasks`

This will generate `tasks.md` with phase-organized implementation tasks based on the 4 user stories (2xP1, 1xP2, 1xP3) for independent delivery.

---

## Migration from Existing Features

The project already has an `articles` feature with similar patterns:

**Reuse**:
- Database patterns: RLS policies, foreign keys, indexes
- Server Action patterns: `'use server'`, auth checks, Zod validation
- Component patterns: Form components, listing pages
- Type generation: `make gen-types` workflow

**Enhancements**:
- Add soft delete support (not in articles)
- Add comment system (new functionality)
- Add moderation workflow (new functionality)
- Simplify content model (text-only vs. rich articles)

**Naming**: Use `posts` instead of `articles` to distinguish microblog content from long-form articles (both can coexist).

---

## Risk Assessment

**Low Risk**:
- Tech stack is familiar (existing project patterns)
- No new dependencies to integrate
- RLS provides defense-in-depth security
- Incremental delivery via user story priorities

**Medium Risk**:
- Soft delete complexity (status + timestamp coordination)
- Tag normalization edge cases (special characters, unicode)
- Comment moderation UX (balance speed vs. thoroughness)

**Mitigation**:
- Check constraints enforce soft delete integrity
- Tag normalization tested with edge cases
- Moderation queue sorted by oldest first (clear workflow)

**No High Risks Identified**

---

## Success Criteria Mapping

Each success criterion maps to specific implementation components:

- **SC-001** (Post <2min): NewPostForm component + createPost + publishPost actions
- **SC-002** (Homepage <2s): Timeline page + idx_posts_timeline index
- **SC-003** (Tag <1s): Tag filtering page + idx_post_tags_tag_id index
- **SC-004** (Comment <1s): CommentForm + submitComment action with optimistic UI
- **SC-005** (95% success): Clear UI labels, validation messages, quickstart guide
- **SC-006** (<3 clicks): Homepage → Post → Tag links navigation
- **SC-007** (10 comments <1min): ModerationQueue batch UI
- **SC-008** (Zero broken links): Soft delete + referential integrity

All criteria are measurable and will be validated before feature completion.

---

## Delivery Plan

**Phase-Based Implementation** (via `/speckit.tasks`):

1. **Setup Phase**: Project initialization, migration
2. **Foundational Phase**: Database schema, RLS policies, type generation
3. **User Story 1 (P1)**: Post creation, editing, publishing (MVP core)
4. **User Story 4 (P1)**: Homepage timeline (content discovery)
5. **User Story 2 (P2)**: Tag organization (categorization)
6. **User Story 3 (P3)**: Comment moderation (engagement)
7. **Polish Phase**: Performance tuning, security audit, documentation

Each user story can be independently tested and delivered, enabling incremental value delivery.

---

## References

- **Specification**: [spec.md](./spec.md) - User stories and requirements
- **Research**: [research.md](./research.md) - Technical decisions
- **Data Model**: [data-model.md](./data-model.md) - Database schema and RLS
- **Contracts**: [contracts/](./contracts/) - API signatures
- **Quickstart**: [quickstart.md](./quickstart.md) - Implementation guide
- **Project Guide**: [AGENTS.md](../../AGENTS.md) - Overall conventions
- **Security Guide**: [docs/AI_AGENT_SECURITY_GUIDE.md](../../docs/AI_AGENT_SECURITY_GUIDE.md)

---

**Plan Status**: ✅ COMPLETE - Ready for task generation (`/speckit.tasks`)
