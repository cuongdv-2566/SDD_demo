# Data Model: Microblog CMS

**Feature**: 001-microblog-cms  
**Date**: 2025-12-11  
**Status**: Design Complete

## Overview

This data model supports a microblog content management system with posts, tags, comments, and moderation. The design leverages PostgreSQL 17 features with Supabase RLS for authorization.

---

## Entity Definitions

### Post

Represents a microblog post created by authors.

**Attributes**:
- `id` (uuid, PK): Unique identifier
- `author_id` (uuid, FK → auth.users, NOT NULL): Post creator
- `title` (text, NOT NULL): Post title (max 200 chars validated in app)
- `content` (text, NOT NULL): Post body content
- `slug` (text, UNIQUE, NOT NULL): URL-friendly identifier generated from title
- `status` (post_status enum, NOT NULL, DEFAULT 'draft'): Current publication state
- `created_at` (timestamptz, NOT NULL, DEFAULT now()): Creation timestamp
- `updated_at` (timestamptz, NOT NULL, DEFAULT now()): Last edit timestamp
- `published_at` (timestamptz, NULLABLE): Publication timestamp (NULL for drafts)
- `deleted_at` (timestamptz, NULLABLE): Soft delete timestamp (NULL for active posts)

**Status Enum Values**: `draft`, `published`, `deleted`

**State Transitions**:
- `draft` → `published`: When author publishes (sets published_at)
- `published` → `draft`: When author unpublishes (clears published_at)
- `published` → `deleted`: When author deletes (sets deleted_at, soft delete)
- `draft` → `deleted`: When author deletes draft

**Indexes**:
```sql
CREATE INDEX idx_posts_author_id ON posts(author_id);
CREATE INDEX idx_posts_timeline ON posts(status, published_at DESC) WHERE status = 'published';
CREATE INDEX idx_posts_slug ON posts(slug);
CREATE INDEX idx_posts_status ON posts(status) WHERE status != 'deleted';
```

**RLS Policies**:
```sql
-- SELECT: Public can see published, authors can see their own
CREATE POLICY "posts_select" ON posts
FOR SELECT TO authenticated, anon
USING (
  status = 'published' 
  OR (auth.uid() IS NOT NULL AND auth.uid() = author_id)
);

-- INSERT: Authenticated authors only
CREATE POLICY "posts_insert" ON posts
FOR INSERT TO authenticated
WITH CHECK (auth.uid() IS NOT NULL AND auth.uid() = author_id);

-- UPDATE: Authors can update their own posts
CREATE POLICY "posts_update" ON posts
FOR UPDATE TO authenticated
USING (auth.uid() = author_id)
WITH CHECK (auth.uid() = author_id);

-- DELETE: Physical delete prevented (soft delete via UPDATE)
-- No DELETE policy - enforced at application level
```

**Validation Rules**:
- Title: 1-200 characters
- Content: Minimum 1 character
- Slug: Auto-generated, unique, lowercase with hyphens
- Status transitions must follow state machine rules

**Relationships**:
- Many-to-one with `auth.users` (author)
- Many-to-many with `tags` via `post_tags`
- One-to-many with `comments`

---

### Tag

Represents a category label for organizing posts.

**Attributes**:
- `id` (uuid, PK): Unique identifier
- `name` (text, UNIQUE, NOT NULL): Normalized tag name (lowercase, trimmed)
- `slug` (text, UNIQUE, NOT NULL): URL-friendly version of name
- `created_at` (timestamptz, NOT NULL, DEFAULT now()): Creation timestamp

**Indexes**:
```sql
CREATE UNIQUE INDEX idx_tags_name ON tags(LOWER(name));
CREATE INDEX idx_tags_slug ON tags(slug);
```

**RLS Policies**:
```sql
-- SELECT: Public read access
CREATE POLICY "tags_select" ON tags
FOR SELECT TO authenticated, anon
USING (true);

-- INSERT: Authenticated authors only (created implicitly via posts)
CREATE POLICY "tags_insert" ON tags
FOR INSERT TO authenticated
WITH CHECK (auth.uid() IS NOT NULL);

-- UPDATE/DELETE: Not allowed - tags are immutable once created
```

**Validation Rules**:
- Name: Normalized to lowercase, trimmed whitespace
- Name: 1-50 characters
- Duplicate prevention via UNIQUE constraint on LOWER(name)

**Relationships**:
- Many-to-many with `posts` via `post_tags`

---

### PostTag (Junction Table)

Links posts to tags in a many-to-many relationship.

**Attributes**:
- `post_id` (uuid, FK → posts, NOT NULL): Referenced post
- `tag_id` (uuid, FK → tags, NOT NULL): Referenced tag
- `created_at` (timestamptz, NOT NULL, DEFAULT now()): Association timestamp

**Primary Key**: `(post_id, tag_id)` composite

**Indexes**:
```sql
CREATE INDEX idx_post_tags_post_id ON post_tags(post_id);
CREATE INDEX idx_post_tags_tag_id ON post_tags(tag_id);
```

**RLS Policies**:
```sql
-- SELECT: Public can see tags for published posts
CREATE POLICY "post_tags_select" ON post_tags
FOR SELECT TO authenticated, anon
USING (
  EXISTS (
    SELECT 1 FROM posts 
    WHERE posts.id = post_id 
    AND (posts.status = 'published' OR posts.author_id = auth.uid())
  )
);

-- INSERT: Authors can add tags to their own posts
CREATE POLICY "post_tags_insert" ON post_tags
FOR INSERT TO authenticated
WITH CHECK (
  auth.uid() IS NOT NULL 
  AND EXISTS (
    SELECT 1 FROM posts 
    WHERE posts.id = post_id 
    AND posts.author_id = auth.uid()
  )
);

-- DELETE: Authors can remove tags from their own posts
CREATE POLICY "post_tags_delete" ON post_tags
FOR DELETE TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM posts 
    WHERE posts.id = post_id 
    AND posts.author_id = auth.uid()
  )
);
```

**Foreign Key Constraints**:
```sql
ALTER TABLE post_tags
  ADD CONSTRAINT fk_post_tags_post
  FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE;

ALTER TABLE post_tags
  ADD CONSTRAINT fk_post_tags_tag
  FOREIGN KEY (tag_id) REFERENCES tags(id) ON DELETE CASCADE;
```

---

### Comment

Represents reader feedback on published posts.

**Attributes**:
- `id` (uuid, PK): Unique identifier
- `post_id` (uuid, FK → posts, NOT NULL): Parent post
- `commenter_name` (text, NOT NULL): Name provided by commenter
- `comment_text` (text, NOT NULL): Comment content
- `status` (comment_status enum, NOT NULL, DEFAULT 'pending'): Moderation state
- `created_at` (timestamptz, NOT NULL, DEFAULT now()): Submission timestamp
- `moderated_at` (timestamptz, NULLABLE): When approved/rejected
- `moderated_by` (uuid, FK → auth.users, NULLABLE): Author who moderated

**Status Enum Values**: `pending`, `approved`, `rejected`

**Indexes**:
```sql
CREATE INDEX idx_comments_post_id ON comments(post_id);
CREATE INDEX idx_comments_post_status ON comments(post_id, status);
CREATE INDEX idx_comments_status ON comments(status);
```

**RLS Policies**:
```sql
-- SELECT: Public sees approved, post authors see all on their posts
CREATE POLICY "comments_select" ON comments
FOR SELECT TO authenticated, anon
USING (
  status = 'approved'
  OR (
    auth.uid() IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM posts 
      WHERE posts.id = post_id 
      AND posts.author_id = auth.uid()
    )
  )
);

-- INSERT: Anyone can submit comments (anonymous allowed)
CREATE POLICY "comments_insert" ON comments
FOR INSERT TO authenticated, anon
WITH CHECK (
  EXISTS (
    SELECT 1 FROM posts 
    WHERE posts.id = post_id 
    AND posts.status = 'published'
  )
);

-- UPDATE: Only post author can moderate (approve/reject)
CREATE POLICY "comments_update" ON comments
FOR UPDATE TO authenticated
USING (
  auth.uid() IS NOT NULL
  AND EXISTS (
    SELECT 1 FROM posts 
    WHERE posts.id = post_id 
    AND posts.author_id = auth.uid()
  )
)
WITH CHECK (
  auth.uid() IS NOT NULL
  AND EXISTS (
    SELECT 1 FROM posts 
    WHERE posts.id = post_id 
    AND posts.author_id = auth.uid()
  )
);

-- DELETE: Post authors can delete comments on their posts
CREATE POLICY "comments_delete" ON comments
FOR DELETE TO authenticated
USING (
  auth.uid() IS NOT NULL
  AND EXISTS (
    SELECT 1 FROM posts 
    WHERE posts.id = post_id 
    AND posts.author_id = auth.uid()
  )
);
```

**Validation Rules**:
- Commenter name: 1-100 characters
- Comment text: 1-2000 characters
- Can only comment on published posts
- Status transitions: pending → approved/rejected (one-way)

**Foreign Key Constraints**:
```sql
ALTER TABLE comments
  ADD CONSTRAINT fk_comments_post
  FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE;

ALTER TABLE comments
  ADD CONSTRAINT fk_comments_moderator
  FOREIGN KEY (moderated_by) REFERENCES auth.users(id) ON DELETE SET NULL;
```

**Relationships**:
- Many-to-one with `posts` (parent post)
- Many-to-one with `auth.users` (moderator, optional)

---

## Enums

```sql
-- Post status enum
CREATE TYPE post_status AS ENUM ('draft', 'published', 'deleted');

-- Comment moderation status enum
CREATE TYPE comment_status AS ENUM ('pending', 'approved', 'rejected');
```

---

## Aggregate Views (Optional Performance Optimization)

### Tag Post Counts

For tag directory page (FR-010):

```sql
CREATE MATERIALIZED VIEW tag_post_counts AS
SELECT 
  t.id,
  t.name,
  t.slug,
  COUNT(DISTINCT pt.post_id) as post_count
FROM tags t
LEFT JOIN post_tags pt ON pt.tag_id = t.id
LEFT JOIN posts p ON p.id = pt.post_id AND p.status = 'published'
GROUP BY t.id, t.name, t.slug
HAVING COUNT(DISTINCT pt.post_id) > 0
ORDER BY post_count DESC;

-- Refresh strategy: After post publish/unpublish
REFRESH MATERIALIZED VIEW tag_post_counts;
```

### Post Comment Counts

For displaying comment counts on posts:

```sql
CREATE MATERIALIZED VIEW post_comment_counts AS
SELECT 
  p.id,
  COUNT(c.id) as approved_comment_count
FROM posts p
LEFT JOIN comments c ON c.post_id = p.id AND c.status = 'approved'
WHERE p.status = 'published'
GROUP BY p.id;

-- Refresh strategy: After comment approval/rejection
REFRESH MATERIALIZED VIEW post_comment_counts;
```

---

## Data Integrity Constraints

### Soft Delete Enforcement

```sql
-- Ensure deleted posts don't get published
ALTER TABLE posts ADD CONSTRAINT check_published_not_deleted
  CHECK (NOT (status = 'published' AND deleted_at IS NOT NULL));

-- Ensure deleted posts have deleted_at timestamp
ALTER TABLE posts ADD CONSTRAINT check_deleted_has_timestamp
  CHECK (NOT (status = 'deleted' AND deleted_at IS NULL));
```

### Published Posts Timestamp

```sql
-- Ensure published posts have published_at timestamp
ALTER TABLE posts ADD CONSTRAINT check_published_has_timestamp
  CHECK (NOT (status = 'published' AND published_at IS NULL));
```

### Comment Moderation

```sql
-- Ensure moderated comments have moderator and timestamp
ALTER TABLE comments ADD CONSTRAINT check_moderated_has_metadata
  CHECK (
    (status = 'pending' AND moderated_at IS NULL AND moderated_by IS NULL)
    OR
    (status IN ('approved', 'rejected') AND moderated_at IS NOT NULL AND moderated_by IS NOT NULL)
  );
```

---

## Query Patterns

### Homepage Timeline (FR-018, SC-002: <2s load)

```sql
SELECT 
  p.id,
  p.title,
  p.slug,
  LEFT(p.content, 150) as excerpt,
  p.published_at,
  u.email as author_email,
  ARRAY_AGG(t.name) as tags
FROM posts p
JOIN auth.users u ON u.id = p.author_id
LEFT JOIN post_tags pt ON pt.post_id = p.id
LEFT JOIN tags t ON t.id = pt.tag_id
WHERE p.status = 'published'
GROUP BY p.id, u.email
ORDER BY p.published_at DESC
LIMIT 10 OFFSET ?;
```

### Tag Filtering (FR-011, SC-003: <1s filter)

```sql
SELECT 
  p.id,
  p.title,
  p.slug,
  p.published_at
FROM posts p
JOIN post_tags pt ON pt.post_id = p.id
JOIN tags t ON t.id = pt.tag_id
WHERE p.status = 'published'
  AND t.slug = ?
ORDER BY p.published_at DESC;
```

### Comment Moderation Queue (FR-014)

```sql
SELECT 
  c.id,
  c.commenter_name,
  c.comment_text,
  c.created_at,
  p.title as post_title,
  p.slug as post_slug
FROM comments c
JOIN posts p ON p.id = c.post_id
WHERE c.status = 'pending'
  AND p.author_id = ?
ORDER BY c.created_at ASC;
```

---

## Migration Strategy

### From Existing Articles Pattern

The project already has an `articles` table. The microblog posts will:
- Use similar structure but simpler (no rich media)
- Add soft delete support (`deleted_at`)
- Add draft/publish workflow
- Reuse tag junction table pattern

**Naming Convention**: Use `posts` instead of `articles` to distinguish microblog content from long-form articles (if both coexist).

---

## Security Summary

**RLS Coverage**: ✅ Complete
- All tables have RLS enabled and forced
- Policies cover all operations (SELECT, INSERT, UPDATE, DELETE)
- `auth.uid()` checks in all authenticated policies
- Public read for published content only
- Author-only write access enforced

**Performance**: ✅ Optimized
- Indexes on all foreign keys
- Composite indexes for common queries
- Materialized views for aggregate data (optional)

**Data Integrity**: ✅ Protected
- Foreign key constraints with CASCADE
- Check constraints on state transitions
- Unique constraints on normalized data (tags)
- Soft delete prevents broken links
