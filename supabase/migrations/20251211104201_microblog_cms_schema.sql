-- =====================================================================
-- Migration: Microblog CMS Schema
-- Feature: 001-microblog-cms
-- Created: 2025-12-11
-- Description: Complete schema for microblog content management system
--              with posts, tags, comments, and moderation support.
-- =====================================================================

-- =====================================================================
-- ENUMS
-- =====================================================================

-- Post status enum (draft → published → deleted)
CREATE TYPE post_status AS ENUM ('draft', 'published', 'deleted');

-- Comment moderation status enum (pending → approved/rejected)
CREATE TYPE comment_status AS ENUM ('pending', 'approved', 'rejected');

-- =====================================================================
-- TABLES
-- =====================================================================

-- ---------------------------------------------------------------------
-- Posts Table
-- ---------------------------------------------------------------------
CREATE TABLE posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  status post_status NOT NULL DEFAULT 'draft',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  published_at TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ
);

-- Enable RLS
ALTER TABLE posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE posts FORCE ROW LEVEL SECURITY;

-- Data integrity constraints
ALTER TABLE posts ADD CONSTRAINT check_published_has_timestamp
  CHECK (NOT (status = 'published' AND published_at IS NULL));

ALTER TABLE posts ADD CONSTRAINT check_deleted_has_timestamp
  CHECK (NOT (status = 'deleted' AND deleted_at IS NULL));

ALTER TABLE posts ADD CONSTRAINT check_published_not_deleted
  CHECK (NOT (status = 'published' AND deleted_at IS NOT NULL));

-- ---------------------------------------------------------------------
-- Tags Table
-- ---------------------------------------------------------------------
CREATE TABLE tags (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE tags FORCE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------------
-- Post-Tag Junction Table
-- ---------------------------------------------------------------------
CREATE TABLE post_tags (
  post_id UUID NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  tag_id UUID NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (post_id, tag_id)
);

-- Enable RLS
ALTER TABLE post_tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE post_tags FORCE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------------
-- Comments Table
-- ---------------------------------------------------------------------
CREATE TABLE comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id UUID NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  commenter_name TEXT NOT NULL,
  comment_text TEXT NOT NULL,
  status comment_status NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  moderated_at TIMESTAMPTZ,
  moderated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL
);

-- Enable RLS
ALTER TABLE comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE comments FORCE ROW LEVEL SECURITY;

-- Data integrity constraints
ALTER TABLE comments ADD CONSTRAINT check_moderated_has_metadata
  CHECK (
    (status = 'pending' AND moderated_at IS NULL AND moderated_by IS NULL)
    OR
    (status IN ('approved', 'rejected') AND moderated_at IS NOT NULL AND moderated_by IS NOT NULL)
  );

-- =====================================================================
-- INDEXES
-- =====================================================================

-- Posts indexes
CREATE INDEX idx_posts_author_id ON posts(author_id);
CREATE INDEX idx_posts_timeline ON posts(status, published_at DESC) WHERE status = 'published';
CREATE INDEX idx_posts_slug ON posts(slug);
CREATE INDEX idx_posts_status ON posts(status) WHERE status != 'deleted';

-- Tags indexes
CREATE UNIQUE INDEX idx_tags_name_lower ON tags(LOWER(name));
CREATE INDEX idx_tags_slug ON tags(slug);

-- Post-Tags indexes
CREATE INDEX idx_post_tags_post_id ON post_tags(post_id);
CREATE INDEX idx_post_tags_tag_id ON post_tags(tag_id);

-- Comments indexes
CREATE INDEX idx_comments_post_id ON comments(post_id);
CREATE INDEX idx_comments_post_status ON comments(post_id, status);
CREATE INDEX idx_comments_status ON comments(status);

-- =====================================================================
-- ROW LEVEL SECURITY POLICIES
-- =====================================================================

-- ---------------------------------------------------------------------
-- Posts Policies
-- ---------------------------------------------------------------------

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
USING (auth.uid() IS NOT NULL AND auth.uid() = author_id)
WITH CHECK (auth.uid() IS NOT NULL AND auth.uid() = author_id);

-- DELETE: No physical delete policy (soft delete via UPDATE enforced at app level)

-- ---------------------------------------------------------------------
-- Tags Policies
-- ---------------------------------------------------------------------

-- SELECT: Public read access
CREATE POLICY "tags_select" ON tags
FOR SELECT TO authenticated, anon
USING (true);

-- INSERT: Authenticated authors only (created implicitly via posts)
CREATE POLICY "tags_insert" ON tags
FOR INSERT TO authenticated
WITH CHECK (auth.uid() IS NOT NULL);

-- UPDATE/DELETE: Not allowed - tags are immutable once created

-- ---------------------------------------------------------------------
-- Post-Tags Policies
-- ---------------------------------------------------------------------

-- SELECT: Public can see tags for published posts, authors see their own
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
  auth.uid() IS NOT NULL
  AND EXISTS (
    SELECT 1 FROM posts 
    WHERE posts.id = post_id 
    AND posts.author_id = auth.uid()
  )
);

-- ---------------------------------------------------------------------
-- Comments Policies
-- ---------------------------------------------------------------------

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

-- =====================================================================
-- GRANTS
-- =====================================================================

-- Posts grants
GRANT SELECT, INSERT, UPDATE ON posts TO authenticated;
GRANT SELECT ON posts TO anon;

-- Tags grants
GRANT SELECT, INSERT ON tags TO authenticated;
GRANT SELECT ON tags TO anon;

-- Post-Tags grants
GRANT SELECT, INSERT, DELETE ON post_tags TO authenticated;
GRANT SELECT ON post_tags TO anon;

-- Comments grants
GRANT SELECT, INSERT, UPDATE, DELETE ON comments TO authenticated;
GRANT SELECT, INSERT ON comments TO anon;

-- =====================================================================
-- FUNCTIONS (Optional - for future enhancements)
-- =====================================================================

-- Function to auto-update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger for posts updated_at
CREATE TRIGGER update_posts_updated_at
BEFORE UPDATE ON posts
FOR EACH ROW
EXECUTE FUNCTION update_updated_at_column();

-- =====================================================================
-- COMMENTS
-- =====================================================================

COMMENT ON TABLE posts IS 'Microblog posts with draft/publish workflow and soft delete';
COMMENT ON TABLE tags IS 'Category labels for organizing posts (normalized names)';
COMMENT ON TABLE post_tags IS 'Many-to-many junction table linking posts and tags';
COMMENT ON TABLE comments IS 'Reader feedback on published posts with moderation workflow';

COMMENT ON COLUMN posts.status IS 'Publication state: draft → published → deleted';
COMMENT ON COLUMN posts.deleted_at IS 'Soft delete timestamp (preserves data integrity)';
COMMENT ON COLUMN posts.published_at IS 'Publication timestamp (NULL for drafts)';
COMMENT ON COLUMN comments.status IS 'Moderation state: pending → approved/rejected';
COMMENT ON COLUMN comments.moderated_by IS 'Post author who performed moderation';

-- =====================================================================
-- END OF MIGRATION
-- =====================================================================
