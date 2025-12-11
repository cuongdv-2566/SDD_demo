# Tasks: Microblog CMS

**Input**: Design documents from `/specs/001-microblog-cms/`
**Prerequisites**: plan.md ✅, spec.md ✅, research.md ✅, data-model.md ✅, contracts/ ✅

**Tests**: No test framework in current project - manual QA validation per acceptance scenarios

**Organization**: Tasks are grouped by user story to enable independent implementation and testing of each story.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (US1, US2, US3, US4)
- Include exact file paths in descriptions

## Path Conventions

This project uses **web application** structure with Next.js 16 App Router:
- Frontend: `web/app/`, `web/components/`
- Database: `supabase/migrations/`
- Types: `types/supabase.ts` (auto-generated)
- Validations: `web/lib/validations/`

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Project initialization and basic structure

- [X] T001 Create migration file `supabase/migrations/YYYYMMDDHHMMSS_microblog_cms_schema.sql`
- [X] T002 [P] Create validations directory structure `web/lib/validations/post.ts` and `web/lib/validations/comment.ts`
- [X] T003 [P] Create components directory structure `web/components/posts/`, `web/components/tags/`, `web/components/comments/`
- [X] T004 [P] Create app route directories `web/app/posts/`, `web/app/tags/`, `web/app/comments/`, `web/app/moderation/`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Core infrastructure that MUST be complete before ANY user story can be implemented

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

- [X] T005 Define database schema in `supabase/migrations/YYYYMMDDHHMMSS_microblog_cms_schema.sql`:
  - Create `post_status` enum (draft, published, deleted)
  - Create `comment_status` enum (pending, approved, rejected)
  - Create `posts` table with RLS enabled
  - Create `tags` table with RLS enabled
  - Create `post_tags` junction table with RLS enabled
  - Create `comments` table with RLS enabled
- [X] T006 Define RLS policies in migration file:
  - Posts: SELECT (anon: published only, auth: own + published), INSERT (auth), UPDATE (auth: own), DELETE (auth: own)
  - Tags: SELECT (all), INSERT/UPDATE/DELETE (auth)
  - PostTags: SELECT (all), INSERT/UPDATE/DELETE (auth: via post ownership)
  - Comments: SELECT (anon: approved + post published, auth: own + moderation), INSERT (all), UPDATE (auth: own + moderation), DELETE (auth: own + moderation)
- [X] T007 Create performance indexes in migration file:
  - `idx_posts_timeline` on posts(status, published_at DESC) WHERE status = 'published'
  - `idx_posts_author` on posts(author_id)
  - `idx_post_tags_post_id` on post_tags(post_id)
  - `idx_post_tags_tag_id` on post_tags(tag_id)
  - `idx_tags_name_lower` on tags(LOWER(name))
  - `idx_comments_post_status` on comments(post_id, status)
  - `idx_comments_post_created` on comments(post_id, created_at)
- [X] T008 Apply migration locally: `make db-reset`
- [X] T009 Generate TypeScript types: `make gen-types`
- [X] T010 [P] Create Zod schema for posts in `web/lib/validations/post.ts` (createPostSchema, updatePostSchema, publishPostSchema)
- [X] T011 [P] Create Zod schema for comments in `web/lib/validations/comment.ts` (submitCommentSchema, moderateCommentSchema)

**Checkpoint**: Foundation ready - user story implementation can now begin in parallel

---

## Phase 3: User Story 1 - Authors Write and Publish Posts (Priority: P1) 🎯 MVP

**Goal**: Enable authors to create, edit, and publish blog posts with draft/publish workflow

**Independent Test**: 
1. Login as author
2. Navigate to `/posts/new`
3. Create post with title and content → Verify saved as draft
4. Edit draft → Verify changes saved
5. Publish post → Verify visible at `/posts/[slug]` and on homepage
6. Unpublish post → Verify returns to draft status

### Implementation for User Story 1

- [X] T012 [P] [US1] Create NewPostForm component in `web/components/posts/NewPostForm.tsx` (client component with react-hook-form + zodResolver)
- [X] T013 [P] [US1] Create EditPostForm component in `web/components/posts/EditPostForm.tsx` (client component with react-hook-form + zodResolver)
- [X] T014 [P] [US1] Create PostCard component in `web/components/posts/PostCard.tsx` (display post preview with title, excerpt, author, date)
- [X] T015 [US1] Implement createPost server action in `web/app/posts/actions.ts` (validate with Zod, check auth, insert draft post, revalidate paths)
- [X] T016 [US1] Implement updatePost server action in `web/app/posts/actions.ts` (validate with Zod, check auth + ownership, update post, revalidate paths)
- [X] T017 [US1] Implement publishPost server action in `web/app/posts/actions.ts` (check auth + ownership, update status to published + set published_at, revalidate paths)
- [X] T018 [US1] Implement unpublishPost server action in `web/app/posts/actions.ts` (check auth + ownership, update status to draft + clear published_at, revalidate paths)
- [X] T019 [US1] Implement deletePost server action in `web/app/posts/actions.ts` (check auth + ownership, soft delete with deleted_at timestamp, revalidate paths)
- [X] T020 [US1] Create new post page in `web/app/posts/new/page.tsx` (server component with NewPostForm, auth check)
- [X] T021 [US1] Create post view page in `web/app/posts/[slug]/page.tsx` (server component fetches post by slug, displays full content with metadata)
- [X] T022 [US1] Create post edit page in `web/app/posts/[slug]/edit/page.tsx` (server component with EditPostForm, auth + ownership check)
- [X] T023 [US1] Add navigation links in header component for "New Post" (authenticated authors only)

**Checkpoint**: At this point, User Story 1 should be fully functional and testable independently

### Manual QA for User Story 1

Test all acceptance scenarios from spec.md:
1. ✅ Create new post → saved as draft with timestamp
2. ✅ Edit draft → changes saved, timestamp updated
3. ✅ Publish post → publicly visible with published timestamp
4. ✅ Unpublish post → returns to draft status

---

## Phase 4: User Story 4 - Timeline Homepage (Priority: P1) 🎯 MVP

**Goal**: Display all published posts on homepage in reverse chronological order with pagination

**Independent Test**:
1. Create 15 published posts (as author)
2. Visit homepage `/`
3. Verify 10 newest posts displayed in correct order
4. Verify pagination controls appear
5. Navigate to page 2 → Verify next 5 posts displayed
6. Click on post title → Verify navigates to full post view

### Implementation for User Story 4

- [ ] T024 [US4] Update homepage in `web/app/page.tsx` (server component fetches published posts ordered by published_at DESC with LIMIT 10 OFFSET)
- [ ] T025 [US4] Add pagination controls in homepage (show "Previous"/"Next" buttons based on page number and total count)
- [ ] T026 [US4] Display PostCard components for each post on homepage (reuse component from US1)
- [ ] T027 [US4] Add "Read more" links to PostCard that navigate to `/posts/[slug]`

**Checkpoint**: At this point, User Stories 1 AND 4 should both work independently (core MVP complete)

### Manual QA for User Story 4

Test all acceptance scenarios from spec.md:
1. ✅ Homepage shows posts in reverse chronological order
2. ✅ Pagination works correctly (10 posts per page)
3. ✅ Post previews show title, excerpt (150 chars), author, date, tags (tags added in US2)
4. ✅ Clicking post title/read more navigates to full post view

---

## Phase 5: User Story 2 - Tag Organization System (Priority: P2)

**Goal**: Enable tag-based categorization and filtering of posts

**Independent Test**:
1. Login as author
2. Create post with tags "typescript, nextjs, supabase" (comma-separated)
3. Verify tags appear on post view page as clickable badges
4. Click on "typescript" tag → Verify tag filter page shows all posts with that tag
5. Visit `/tags` → Verify tag directory shows all tags with post counts
6. Create another post with "typescript" tag → Verify count increments

### Implementation for User Story 2

- [ ] T028 [P] [US2] Create TagList component in `web/components/tags/TagList.tsx` (display tags as clickable badges)
- [ ] T029 [P] [US2] Create TagInput component in `web/components/posts/TagInput.tsx` (comma-separated input with tag suggestions, client component)
- [ ] T030 [US2] Update createPost action in `web/app/posts/actions.ts` to handle tags (normalize tag names, insert into tags table, create post_tags associations)
- [ ] T031 [US2] Update updatePost action in `web/app/posts/actions.ts` to handle tag changes (delete old post_tags, insert new ones)
- [ ] T032 [US2] Update NewPostForm component in `web/components/posts/NewPostForm.tsx` to include TagInput
- [ ] T033 [US2] Update EditPostForm component in `web/components/posts/EditPostForm.tsx` to include TagInput with existing tags
- [ ] T034 [US2] Update post view page in `web/app/posts/[slug]/page.tsx` to display TagList component
- [ ] T035 [US2] Create tag directory page in `web/app/tags/page.tsx` (server component fetches all tags with post counts ordered by count DESC)
- [ ] T036 [US2] Create tag filter page in `web/app/tags/[slug]/page.tsx` (server component fetches posts filtered by tag_id ordered by published_at DESC)
- [ ] T037 [US2] Update PostCard component to display tags using TagList
- [ ] T038 [US2] Add navigation link in header for "Tags" directory

**Checkpoint**: At this point, User Stories 1, 4, AND 2 should all work independently

### Manual QA for User Story 2

Test all acceptance scenarios from spec.md:
1. ✅ Add tags during post creation → tags associated with post
2. ✅ Published post shows clickable tag labels
3. ✅ Click tag → shows all posts with that tag in reverse chronological order
4. ✅ Tag directory shows all tags sorted by post count with counts

---

## Phase 6: User Story 3 - Reader Comments with Moderation (Priority: P3)

**Goal**: Enable reader engagement through moderated comments

**Independent Test**:
1. As reader, visit published post at `/posts/[slug]`
2. Submit comment with name and text
3. Verify success message, comment saved as pending
4. Login as post author
5. Navigate to `/moderation`
6. Verify pending comment appears in moderation queue
7. Approve comment → Verify appears publicly on post
8. Submit another comment as reader
9. Reject comment as author → Verify does not appear publicly

### Implementation for User Story 3

- [ ] T039 [P] [US3] Create CommentForm component in `web/components/comments/CommentForm.tsx` (client component with react-hook-form, name + text fields)
- [ ] T040 [P] [US3] Create CommentList component in `web/components/comments/CommentList.tsx` (display approved comments chronologically)
- [ ] T041 [P] [US3] Create ModerationQueue component in `web/components/comments/ModerationQueue.tsx` (client component with approve/reject buttons)
- [ ] T042 [US3] Implement submitComment server action in `web/app/comments/actions.ts` (validate with Zod, insert comment with pending status, revalidate post path)
- [ ] T043 [US3] Implement moderateComment server action in `web/app/comments/actions.ts` (check auth, verify post ownership, update comment status to approved/rejected, set moderated_by + moderated_at, revalidate paths)
- [ ] T044 [US3] Implement deleteComment server action in `web/app/comments/actions.ts` (check auth, verify post ownership OR comment ownership, delete comment, revalidate paths)
- [ ] T045 [US3] Implement getPendingComments server action in `web/app/comments/actions.ts` (check auth, fetch pending comments for author's posts only)
- [ ] T046 [US3] Implement getApprovedComments server action in `web/app/comments/actions.ts` (fetch approved comments for given post_id ordered by created_at ASC)
- [ ] T047 [US3] Update post view page in `web/app/posts/[slug]/page.tsx` to display CommentList and CommentForm
- [ ] T048 [US3] Create moderation queue page in `web/app/moderation/page.tsx` (server component with ModerationQueue, auth check, fetch pending comments)
- [ ] T049 [US3] Add navigation link in header for "Moderation" (authenticated authors only, show count badge if pending comments exist)

**Checkpoint**: All user stories should now be independently functional

### Manual QA for User Story 3

Test all acceptance scenarios from spec.md:
1. ✅ Reader submits comment → saved as pending
2. ✅ Author accesses moderation interface → sees pending comments with approve/reject options
3. ✅ Author approves comment → appears publicly below post with name and timestamp
4. ✅ Author rejects comment → removed from queue, not displayed publicly

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: Improvements that affect multiple user stories

- [ ] T050 [P] Add loading states to all forms (NewPostForm, EditPostForm, CommentForm, ModerationQueue)
- [ ] T051 [P] Add error handling for all server actions (display user-friendly messages, log errors to console)
- [ ] T052 [P] Add success notifications for mutations (post published, comment submitted, comment moderated)
- [ ] T053 [P] Style all components with TailwindCSS following existing design patterns
- [ ] T054 Add breadcrumb navigation to all pages (homepage → tag → post, homepage → post)
- [ ] T055 Add author profile links in PostCard and post view (link to `/authors/[id]` if profile system exists)
- [ ] T056 Optimize images and lazy load PostCard components for performance
- [ ] T057 Add meta tags for SEO in all pages (title, description, og:tags)
- [ ] T058 Run quickstart.md validation - verify all 5 steps work end-to-end
- [ ] T059 [P] Update AGENTS.md to document microblog CMS patterns and conventions
- [ ] T060 [P] Test all edge cases from spec.md (empty title validation, duplicate tags, empty comments, pagination boundaries, etc.)
- [ ] T061 Security audit: Verify all RLS policies work correctly, test authorization checks in server actions
- [ ] T062 Performance testing: Verify homepage loads in <2s, tag filtering in <1s per success criteria
- [ ] T063 Create demo data script (optional): Seed database with sample posts, tags, comments for testing/demo

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies - can start immediately
- **Foundational (Phase 2)**: Depends on Setup completion - BLOCKS all user stories
- **User Stories (Phase 3-6)**: All depend on Foundational phase completion
  - User stories can then proceed in parallel (if staffed)
  - Recommended sequential order for solo developer: US1 → US4 → US2 → US3
- **Polish (Phase 7)**: Depends on all desired user stories being complete

### User Story Dependencies

- **User Story 1 (P1)**: Can start after Foundational (Phase 2) - No dependencies on other stories
- **User Story 4 (P1)**: Can start after US1 completion - Depends on PostCard component from US1
- **User Story 2 (P2)**: Can start after US1 completion - Depends on post creation/editing forms from US1
- **User Story 3 (P3)**: Can start after US1 completion - Depends on post view page from US1

### Within Each User Story

- Components before pages (components are reusable, pages compose them)
- Server actions before pages that use them
- Form components before page components that render them
- Core CRUD before integration with other stories

### Parallel Opportunities

- **Setup Phase**: T002, T003, T004 (different directories)
- **Foundational Phase**: T010, T011 (different validation files)
- **US1 Implementation**: T012, T013, T014 (different components)
- **US2 Implementation**: T028, T029 (different components)
- **US3 Implementation**: T039, T040, T041 (different components)
- **Polish Phase**: T050, T051, T052, T053, T059, T060 (independent improvements)

---

## Parallel Example: User Story 1

```bash
# Launch all form components for User Story 1 together:
# Task: "Create NewPostForm component in web/components/posts/NewPostForm.tsx"
# Task: "Create EditPostForm component in web/components/posts/EditPostForm.tsx"
# Task: "Create PostCard component in web/components/posts/PostCard.tsx"

# Then implement server actions sequentially (share same actions.ts file):
# Task: "Implement createPost server action"
# Task: "Implement updatePost server action"
# Task: "Implement publishPost server action"
# Task: "Implement unpublishPost server action"
# Task: "Implement deletePost server action"
```

---

## Implementation Strategy

### MVP First (User Story 1 + 4 Only)

1. Complete Phase 1: Setup
2. Complete Phase 2: Foundational (CRITICAL - blocks all stories)
3. Complete Phase 3: User Story 1 (post creation/publishing)
4. Complete Phase 4: User Story 4 (homepage timeline)
5. **STOP and VALIDATE**: Test US1 + US4 independently
6. Deploy/demo if ready (MVP complete!)

### Incremental Delivery (Recommended)

1. Complete Setup + Foundational → Foundation ready
2. Add User Story 1 → Test independently (authors can create/publish posts)
3. Add User Story 4 → Test independently (readers can browse timeline) → **MVP COMPLETE** 🎯
4. Add User Story 2 → Test independently (tag organization) → Deploy/Demo
5. Add User Story 3 → Test independently (comment engagement) → Deploy/Demo
6. Complete Polish phase → Final deployment
7. Each story adds value without breaking previous stories

### Parallel Team Strategy

With multiple developers:

1. Team completes Setup + Foundational together
2. Once Foundational is done:
   - Developer A: User Story 1 (post management)
   - Developer B: User Story 2 (tag system) - starts after US1 components ready
   - Developer C: User Story 3 (comments) - starts after US1 post view ready
   - Developer D: User Story 4 (homepage) - starts after US1 PostCard ready
3. Stories complete and integrate independently

---

## Notes

- [P] tasks = different files, no dependencies, can run in parallel
- [Story] label maps task to specific user story (US1, US2, US3, US4) for traceability
- Each user story should be independently completable and testable
- No test framework - manual QA per acceptance scenarios in spec.md
- Commit after each task or logical group (e.g., all server actions for one story)
- Stop at each checkpoint to validate story independently
- Revalidate paths after mutations to update Next.js cache
- Follow AGENTS.md security checklist for all database operations
- Use `make gen-types` after migration to update TypeScript types

---

## Success Criteria Validation

Before marking feature complete, verify all success criteria from spec.md:

- [ ] **SC-001**: Authors can create and publish a post in under 2 minutes
- [ ] **SC-002**: Homepage loads 10 posts in under 2 seconds
- [ ] **SC-003**: Tag filtering shows results in under 1 second
- [ ] **SC-004**: Comment submission provides feedback within 1 second
- [ ] **SC-005**: 95% of first-time authors successfully publish without assistance
- [ ] **SC-006**: Navigate homepage → post → related posts in under 3 clicks
- [ ] **SC-007**: Authors can moderate 10 comments in under 1 minute
- [ ] **SC-008**: Zero broken links or navigation errors

---

**Status**: Ready for implementation  
**Next Step**: Begin Phase 1 (Setup) → Phase 2 (Foundational) → Phase 3 (User Story 1)
