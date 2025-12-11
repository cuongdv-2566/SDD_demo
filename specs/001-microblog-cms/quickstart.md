# Quickstart: Microblog CMS Development

**Feature**: 001-microblog-cms  
**For**: Developers implementing this feature  
**Last Updated**: 2025-12-11

## Prerequisites

Before starting development:

- [x] Next.js 16 + React 19 project setup complete
- [x] Supabase project configured (PostgreSQL 17)
- [x] TypeScript environment working
- [x] Tailwind CSS 4 configured
- [x] Supabase client utilities available at `@/utils/supabase/`
- [x] Authentication system functional (Supabase GoTrue)

## 10-Minute Overview

**What you're building**: A microblog CMS with post management, tagging, comments, and moderation.

**4 User Stories** (implement in order):
1. **P1**: Authors write/publish posts (MVP core)
2. **P1**: Timeline homepage (content discovery)
3. **P2**: Tag organization (categorization)
4. **P3**: Comments with moderation (engagement)

**Tech Stack**: Next.js 16 (App Router) + Supabase (PostgreSQL + RLS) + TypeScript + Tailwind

**Key Patterns**:
- Server Actions for mutations (`'use server'`)
- Server Components for initial page loads
- Client Components for forms/interactivity
- RLS for authorization (no app-level auth checks needed)

---

## Quick Start: 5 Steps

### Step 1: Run Database Migration (5 minutes)

Create migration file:

```bash
make migration-new name="microblog_cms_schema"
```

Copy schema from `specs/001-microblog-cms/data-model.md` into the migration file:

```sql
-- supabase/migrations/YYYYMMDDHHMMSS_microblog_cms_schema.sql

-- Create enums
CREATE TYPE post_status AS ENUM ('draft', 'published', 'deleted');
CREATE TYPE comment_status AS ENUM ('pending', 'approved', 'rejected');

-- Create posts table
CREATE TABLE posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id UUID NOT NULL REFERENCES auth.users(id),
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  status post_status NOT NULL DEFAULT 'draft',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  published_at TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ,
  
  -- Constraints
  CONSTRAINT check_published_not_deleted 
    CHECK (NOT (status = 'published' AND deleted_at IS NOT NULL)),
  CONSTRAINT check_deleted_has_timestamp 
    CHECK (NOT (status = 'deleted' AND deleted_at IS NULL)),
  CONSTRAINT check_published_has_timestamp 
    CHECK (NOT (status = 'published' AND published_at IS NULL))
);

-- Create tags table
CREATE TABLE tags (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT UNIQUE NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Create post_tags junction table
CREATE TABLE post_tags (
  post_id UUID NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  tag_id UUID NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (post_id, tag_id)
);

-- Create comments table
CREATE TABLE comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id UUID NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  commenter_name TEXT NOT NULL,
  comment_text TEXT NOT NULL,
  status comment_status NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  moderated_at TIMESTAMPTZ,
  moderated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  
  -- Constraint
  CONSTRAINT check_moderated_has_metadata
    CHECK (
      (status = 'pending' AND moderated_at IS NULL AND moderated_by IS NULL)
      OR
      (status IN ('approved', 'rejected') AND moderated_at IS NOT NULL AND moderated_by IS NOT NULL)
    )
);

-- Create indexes (see data-model.md for full list)
CREATE INDEX idx_posts_author_id ON posts(author_id);
CREATE INDEX idx_posts_timeline ON posts(status, published_at DESC) WHERE status = 'published';
CREATE INDEX idx_posts_slug ON posts(slug);
CREATE INDEX idx_tags_name ON tags(LOWER(name));
CREATE INDEX idx_post_tags_post_id ON post_tags(post_id);
CREATE INDEX idx_post_tags_tag_id ON post_tags(tag_id);
CREATE INDEX idx_comments_post_id ON comments(post_id);
CREATE INDEX idx_comments_post_status ON comments(post_id, status);

-- Enable RLS
ALTER TABLE posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE posts FORCE ROW LEVEL SECURITY;
ALTER TABLE tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE tags FORCE ROW LEVEL SECURITY;
ALTER TABLE post_tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE post_tags FORCE ROW LEVEL SECURITY;
ALTER TABLE comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE comments FORCE ROW LEVEL SECURITY;

-- RLS Policies (see data-model.md for complete policies)
-- Posts: Public read published, authors CRUD their own
-- Tags: Public read, authors create
-- Comments: Public submit, post authors moderate
```

Apply migration:

```bash
make db-reset  # Local development
# OR
supabase db push  # Push to remote
```

Generate TypeScript types:

```bash
make gen-types
```

---

### Step 2: Create Server Actions (30 minutes)

Create `web/app/posts/actions.ts`:

```typescript
'use server'

import { z } from 'zod'
import { createClient } from '@/utils/supabase/server'
import { revalidatePath } from 'next/cache'

// Schema from contracts/post-actions.md
export const createPostSchema = z.object({
  title: z.string().min(1).max(200),
  content: z.string().min(1),
  tags: z.array(z.string().min(1).max(50)).max(10).optional()
})

export type CreatePostInput = z.infer<typeof createPostSchema>

export async function createPost(input: unknown) {
  const supabase = createClient()
  
  // 1. Auth check
  const { data: { user }, error: authError } = await supabase.auth.getUser()
  if (authError || !user) return { error: 'Unauthorized' }
  
  // 2. Validation
  const validation = createPostSchema.safeParse(input)
  if (!validation.success) return { error: 'Invalid data' }
  
  const { title, content, tags } = validation.data
  
  // 3. Generate slug
  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')
  
  // 4. Insert post
  const { data: post, error: postError } = await supabase
    .from('posts')
    .insert({
      author_id: user.id,
      title,
      content,
      slug,
      status: 'draft'
    })
    .select()
    .single()
  
  if (postError) return { error: 'Failed to create post' }
  
  // 5. Handle tags (if provided)
  if (tags && tags.length > 0) {
    // Normalize and find/create tags
    const normalizedTags = tags.map(t => t.toLowerCase().trim())
    
    // Insert tags (ignore duplicates)
    await supabase
      .from('tags')
      .upsert(
        normalizedTags.map(name => ({
          name,
          slug: name.replace(/[^a-z0-9]+/g, '-')
        })),
        { onConflict: 'name', ignoreDuplicates: true }
      )
    
    // Get tag IDs
    const { data: tagRecords } = await supabase
      .from('tags')
      .select('id, name')
      .in('name', normalizedTags)
    
    if (tagRecords) {
      // Link post to tags
      await supabase
        .from('post_tags')
        .insert(tagRecords.map(tag => ({
          post_id: post.id,
          tag_id: tag.id
        })))
    }
  }
  
  // 6. Revalidate
  revalidatePath('/posts')
  
  return { success: true, data: post }
}

// Implement other actions: updatePost, publishPost, unpublishPost, deletePost
// See contracts/post-actions.md for complete signatures
```

Create `web/app/comments/actions.ts` following `contracts/comment-actions.md`.

---

### Step 3: Create UI Pages (60 minutes)

**Homepage (Timeline)**:

```typescript
// web/app/page.tsx
import { createClient } from '@/utils/supabase/server'
import Link from 'next/link'

export default async function HomePage() {
  const supabase = createClient()
  
  const { data: posts } = await supabase
    .from('posts')
    .select(`
      id,
      title,
      slug,
      content,
      published_at,
      author:author_id (email),
      post_tags (
        tag:tags (name)
      )
    `)
    .eq('status', 'published')
    .order('published_at', { ascending: false })
    .limit(10)
  
  return (
    <main>
      <h1>Microblog</h1>
      <div className="posts-list">
        {posts?.map(post => (
          <article key={post.id}>
            <h2><Link href={`/posts/${post.slug}`}>{post.title}</Link></h2>
            <p>{post.content.slice(0, 150)}...</p>
            <div className="meta">
              <span>{new Date(post.published_at).toLocaleDateString()}</span>
              <div className="tags">
                {post.post_tags.map(pt => (
                  <Link key={pt.tag.name} href={`/tags/${pt.tag.name}`}>
                    {pt.tag.name}
                  </Link>
                ))}
              </div>
            </div>
          </article>
        ))}
      </div>
    </main>
  )
}
```

**Create Post Form**:

```typescript
// web/app/posts/new/page.tsx
import { NewPostForm } from '@/components/posts/NewPostForm'

export default function NewPostPage() {
  return (
    <main>
      <h1>Create New Post</h1>
      <NewPostForm />
    </main>
  )
}
```

```typescript
// web/components/posts/NewPostForm.tsx
'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createPost, publishPost } from '@/app/posts/actions'

export function NewPostForm() {
  const router = useRouter()
  const [formData, setFormData] = useState({
    title: '',
    content: '',
    tags: [] as string[]
  })

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    
    const result = await createPost(formData)
    if ('error' in result) {
      alert(result.error)
      return
    }
    
    // Optionally publish immediately
    await publishPost({ id: result.data.id })
    
    router.push(`/posts/${result.data.slug}`)
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label htmlFor="title">Title</label>
        <input
          id="title"
          type="text"
          value={formData.title}
          onChange={(e) => setFormData({ ...formData, title: e.target.value })}
          required
          maxLength={200}
        />
      </div>
      
      <div>
        <label htmlFor="content">Content</label>
        <textarea
          id="content"
          value={formData.content}
          onChange={(e) => setFormData({ ...formData, content: e.target.value })}
          required
          rows={10}
        />
      </div>
      
      <div>
        <label htmlFor="tags">Tags (comma-separated)</label>
        <input
          id="tags"
          type="text"
          placeholder="react, typescript, nextjs"
          onChange={(e) => setFormData({
            ...formData,
            tags: e.target.value.split(',').map(t => t.trim()).filter(Boolean)
          })}
        />
      </div>
      
      <button type="submit">Create & Publish Post</button>
    </form>
  )
}
```

---

### Step 4: Test User Stories (30 minutes)

**User Story 1: Create & Publish Post**

1. Navigate to `/posts/new`
2. Fill in title, content, tags
3. Submit form
4. Verify redirect to post page
5. Check homepage shows new post

**User Story 4: View Timeline**

1. Navigate to `/`
2. Verify 10 most recent posts displayed
3. Check post previews show title, excerpt, author, date, tags
4. Click post title → navigates to full post

**User Story 2: Tag Filtering**

1. Create posts with overlapping tags
2. Click tag on homepage
3. Verify filtered view shows only posts with that tag
4. Visit `/tags` → verify tag directory shows all tags with counts

**User Story 3: Comment & Moderate**

1. View published post (not logged in)
2. Submit comment → verify "pending moderation" message
3. Login as post author
4. Navigate to `/moderation`
5. Approve comment → verify appears on post
6. Submit another comment → reject it → verify stays hidden

---

### Step 5: Verify Security (15 minutes)

Run security audit:

```bash
# Check RLS is enabled
psql $DATABASE_URL -c "
SELECT tablename, rowsecurity 
FROM pg_tables 
WHERE schemaname = 'public' 
AND tablename IN ('posts', 'tags', 'post_tags', 'comments');
"

# Should show rowsecurity = t for all tables
```

**Manual tests**:

- [ ] Try to edit another user's post → blocked
- [ ] Try to moderate comment on another user's post → blocked
- [ ] Try to view draft post (not logged in) → hidden
- [ ] Try to view deleted post → 404

---

## Development Workflow

### Daily Development

```bash
# Start local Supabase + Next.js
make dev

# OR separately:
supabase start
cd web && pnpm dev
```

### Adding New Endpoints

1. Define Server Action in `web/app/*/actions.ts`
2. Add Zod schema for validation
3. Check auth with `auth.getUser()`
4. Verify ownership if modifying data
5. Use `revalidatePath()` for cache invalidation
6. Return `{ success: true, data }` or `{ error: string }`

### Common Patterns

**Server Component (data fetching)**:
```typescript
import { createClient } from '@/utils/supabase/server'

export default async function MyPage() {
  const supabase = createClient()
  const { data } = await supabase.from('posts').select('*')
  return <div>{/* render data */}</div>
}
```

**Client Component (interactive form)**:
```typescript
'use client'

import { myAction } from './actions'

export function MyForm() {
  const handleSubmit = async () => {
    const result = await myAction(data)
    if ('error' in result) alert(result.error)
  }
  
  return <form onSubmit={handleSubmit}>...</form>
}
```

---

## Troubleshooting

**Issue**: "Unauthorized" error when creating post  
**Fix**: Verify `auth.getUser()` returns user, check Supabase session cookie

**Issue**: RLS blocks read access  
**Fix**: Check RLS policy includes `TO anon` for public reads, verify `status = 'published'` condition

**Issue**: Tags not appearing on post  
**Fix**: Check `post_tags` junction table has entries, verify JOIN in query

**Issue**: Comments not visible  
**Fix**: Check comment `status = 'approved'`, verify RLS policy allows read

**Issue**: Slow homepage load  
**Fix**: Check `idx_posts_timeline` index exists, use `EXPLAIN ANALYZE` on query

---

## Next Steps After Implementation

1. **Pagination**: Implement `?page=N` on homepage (currently shows first 10)
2. **Search**: Add full-text search on post title/content
3. **Draft Management**: Create `/posts/drafts` page for authors
4. **Comment Threading**: Add reply-to functionality (requires schema change)
5. **Email Notifications**: Notify authors of new comments
6. **Rich Text Editor**: Replace textarea with WYSIWYG editor
7. **Images**: Add image upload support (Supabase Storage)
8. **SEO**: Add meta tags, sitemap, RSS feed

---

## Reference Documents

- **Spec**: `specs/001-microblog-cms/spec.md` - User stories and requirements
- **Research**: `specs/001-microblog-cms/research.md` - Technical decisions
- **Data Model**: `specs/001-microblog-cms/data-model.md` - Database schema
- **Contracts**: `specs/001-microblog-cms/contracts/` - API signatures
- **Project Guide**: `AGENTS.md` - Overall project conventions

---

## Success Criteria Checklist

Verify before marking feature complete:

- [ ] SC-001: Post creation to publication in <2 minutes
- [ ] SC-002: Homepage loads 10 posts in <2 seconds
- [ ] SC-003: Tag filtering returns results in <1 second
- [ ] SC-004: Comment submission shows feedback in <1 second
- [ ] SC-005: First-time authors can publish without assistance
- [ ] SC-006: Navigation from homepage → post → related posts in <3 clicks
- [ ] SC-007: Moderate 10 comments in <1 minute
- [ ] SC-008: Zero broken links during normal flows

If all checked, feature is complete! 🎉
