# Server Actions Contract: Post Management

**Feature**: 001-microblog-cms  
**Module**: Post CRUD Operations  
**File Location**: `web/app/posts/actions.ts`

## Type Definitions

```typescript
// Zod schemas for validation
import { z } from 'zod'

export const createPostSchema = z.object({
  title: z.string().min(1, 'Title is required').max(200, 'Title must be 200 characters or less'),
  content: z.string().min(1, 'Content is required'),
  tags: z.array(z.string().min(1).max(50)).max(10, 'Maximum 10 tags allowed').optional()
})

export const updatePostSchema = z.object({
  id: z.string().uuid('Invalid post ID'),
  title: z.string().min(1).max(200).optional(),
  content: z.string().min(1).optional(),
  tags: z.array(z.string().min(1).max(50)).max(10).optional()
})

export const publishPostSchema = z.object({
  id: z.string().uuid('Invalid post ID')
})

export const deletePostSchema = z.object({
  id: z.string().uuid('Invalid post ID')
})

// Inferred types
export type CreatePostInput = z.infer<typeof createPostSchema>
export type UpdatePostInput = z.infer<typeof updatePostSchema>
export type PublishPostInput = z.infer<typeof publishPostSchema>
export type DeletePostInput = z.infer<typeof deletePostSchema>

// Response types
export type ActionSuccess<T> = { success: true; data: T }
export type ActionError = { error: string }
export type ActionResult<T> = ActionSuccess<T> | ActionError

export type Post = {
  id: string
  author_id: string
  title: string
  content: string
  slug: string
  status: 'draft' | 'published' | 'deleted'
  created_at: string
  updated_at: string
  published_at: string | null
  deleted_at: string | null
}

export type PostWithTags = Post & {
  tags: string[]
}
```

---

## Server Actions

### createPost

**Purpose**: Create new draft post with optional tags (FR-001, FR-002, FR-007)

**Signature**:
```typescript
export async function createPost(
  input: unknown
): Promise<ActionResult<PostWithTags>>
```

**Input Validation**: `createPostSchema`

**Authorization**: Authenticated authors only (FR-024)

**Process**:
1. Validate input with Zod schema
2. Check authentication (`auth.getUser()`)
3. Generate slug from title (lowercase, hyphens, unique)
4. Insert post with status='draft', author_id from auth
5. If tags provided: normalize (lowercase, trim), find or create tags, link via post_tags
6. Return created post with tags

**Success Response**:
```typescript
{
  success: true,
  data: {
    id: "uuid",
    author_id: "uuid",
    title: "Post Title",
    content: "Post content...",
    slug: "post-title",
    status: "draft",
    created_at: "2025-12-11T10:00:00Z",
    updated_at: "2025-12-11T10:00:00Z",
    published_at: null,
    deleted_at: null,
    tags: ["tag1", "tag2"]
  }
}
```

**Error Responses**:
- `{ error: "Unauthorized" }` - Not authenticated
- `{ error: "Invalid data" }` - Validation failed
- `{ error: "Slug already exists" }` - Duplicate slug (rare)

**Side Effects**:
- Revalidate `/posts` path (draft list for author)

---

### updatePost

**Purpose**: Edit draft or published post (FR-003)

**Signature**:
```typescript
export async function updatePost(
  input: unknown
): Promise<ActionResult<PostWithTags>>
```

**Input Validation**: `updatePostSchema`

**Authorization**: Post author only (verify `author_id = auth.uid()`)

**Process**:
1. Validate input with Zod schema
2. Check authentication
3. Verify post ownership
4. If title changed: regenerate slug (check uniqueness)
5. Update post fields (set updated_at)
6. If tags changed: remove old post_tags links, create new ones
7. Return updated post with tags

**Success Response**: Same as `createPost`

**Error Responses**:
- `{ error: "Unauthorized" }` - Not authenticated
- `{ error: "Forbidden" }` - Not post author
- `{ error: "Post not found" }` - Invalid post ID
- `{ error: "Invalid data" }` - Validation failed

**Side Effects**:
- Revalidate `/posts/[slug]` path
- Revalidate homepage if published post edited

---

### publishPost

**Purpose**: Change post status from draft to published (FR-004)

**Signature**:
```typescript
export async function publishPost(
  input: unknown
): Promise<ActionResult<Post>>
```

**Input Validation**: `publishPostSchema`

**Authorization**: Post author only

**Process**:
1. Validate input with Zod schema
2. Check authentication
3. Verify post ownership
4. Check post is in draft status
5. Update: status='published', published_at=now()
6. Return updated post

**Success Response**:
```typescript
{
  success: true,
  data: {
    id: "uuid",
    status: "published",
    published_at: "2025-12-11T10:30:00Z",
    // ... other fields
  }
}
```

**Error Responses**:
- `{ error: "Unauthorized" }` - Not authenticated
- `{ error: "Forbidden" }` - Not post author
- `{ error: "Post not found" }` - Invalid post ID
- `{ error: "Post is not a draft" }` - Already published or deleted

**Side Effects**:
- Revalidate `/` (homepage)
- Revalidate `/posts/[slug]`
- Revalidate `/tags/[slug]` for all post tags

---

### unpublishPost

**Purpose**: Change post status from published back to draft (FR-005)

**Signature**:
```typescript
export async function unpublishPost(
  input: unknown
): Promise<ActionResult<Post>>
```

**Input Validation**: `publishPostSchema` (same input structure)

**Authorization**: Post author only

**Process**:
1. Validate input with Zod schema
2. Check authentication
3. Verify post ownership
4. Check post is published
5. Update: status='draft', published_at=null
6. Return updated post

**Success Response**: Same structure as `publishPost` with status='draft'

**Error Responses**:
- `{ error: "Unauthorized" }` - Not authenticated
- `{ error: "Forbidden" }` - Not post author
- `{ error: "Post not found" }` - Invalid post ID
- `{ error: "Post is not published" }` - Already draft or deleted

**Side Effects**:
- Revalidate `/` (homepage)
- Revalidate `/posts/[slug]`
- Revalidate `/tags/[slug]` for all post tags

---

### deletePost

**Purpose**: Soft delete post (FR-006)

**Signature**:
```typescript
export async function deletePost(
  input: unknown
): Promise<ActionResult<{ id: string }>>
```

**Input Validation**: `deletePostSchema`

**Authorization**: Post author only

**Process**:
1. Validate input with Zod schema
2. Check authentication
3. Verify post ownership
4. Update: status='deleted', deleted_at=now()
5. Cascade: Comments remain (for recovery) but hidden by RLS
6. Return confirmation

**Success Response**:
```typescript
{
  success: true,
  data: { id: "uuid" }
}
```

**Error Responses**:
- `{ error: "Unauthorized" }` - Not authenticated
- `{ error: "Forbidden" }` - Not post author
- `{ error: "Post not found" }` - Invalid post ID
- `{ error: "Post already deleted" }` - Already soft deleted

**Side Effects**:
- Revalidate `/` (homepage if was published)
- Revalidate `/posts/[slug]` (will 404)
- Revalidate `/tags/[slug]` for all post tags

---

## Usage Example

```typescript
'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createPost, publishPost } from './actions'

export function NewPostForm() {
  const router = useRouter()
  const [formData, setFormData] = useState({
    title: '',
    content: '',
    tags: [] as string[]
  })

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    
    // Create draft
    const result = await createPost(formData)
    
    if ('error' in result) {
      alert(result.error)
      return
    }
    
    // Optionally publish immediately
    const publishResult = await publishPost({ id: result.data.id })
    
    if ('error' in publishResult) {
      alert(publishResult.error)
      return
    }
    
    // Navigate to published post
    router.push(`/posts/${result.data.slug}`)
  }

  return (
    <form onSubmit={handleSubmit}>
      {/* Form fields */}
    </form>
  )
}
```

---

## Security Checklist

- [x] All actions call `auth.getUser()` before operations
- [x] Ownership verified via `author_id = auth.uid()` check
- [x] All inputs validated with Zod schemas
- [x] Errors sanitized (no database details exposed)
- [x] RLS policies as backup (even if app logic bypassed)
- [x] No SERVICE_ROLE_KEY used (anon key + JWT only)

---

## Performance Considerations

- **Slug Generation**: Check uniqueness with `SELECT slug FROM posts WHERE slug LIKE ?` then append number if needed
- **Tag Bulk Insert**: Use `INSERT INTO tags ... ON CONFLICT (name) DO NOTHING` then `SELECT id FROM tags WHERE name IN (?)`
- **Revalidation**: Only revalidate specific paths (not entire cache)
- **Query Optimization**: Use indexes on author_id, status, published_at
