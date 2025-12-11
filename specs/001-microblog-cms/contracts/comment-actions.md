# Server Actions Contract: Comment Management

**Feature**: 001-microblog-cms  
**Module**: Comment Submission & Moderation  
**File Location**: `web/app/comments/actions.ts`

## Type Definitions

```typescript
import { z } from 'zod'

export const submitCommentSchema = z.object({
  post_id: z.string().uuid('Invalid post ID'),
  commenter_name: z.string().min(1, 'Name is required').max(100, 'Name must be 100 characters or less'),
  comment_text: z.string().min(1, 'Comment is required').max(2000, 'Comment must be 2000 characters or less')
})

export const moderateCommentSchema = z.object({
  comment_id: z.string().uuid('Invalid comment ID'),
  action: z.enum(['approve', 'reject'], { errorMap: () => ({ message: 'Action must be approve or reject' }) })
})

export const deleteCommentSchema = z.object({
  comment_id: z.string().uuid('Invalid comment ID')
})

// Inferred types
export type SubmitCommentInput = z.infer<typeof submitCommentSchema>
export type ModerateCommentInput = z.infer<typeof moderateCommentSchema>
export type DeleteCommentInput = z.infer<typeof deleteCommentSchema>

// Response types
export type Comment = {
  id: string
  post_id: string
  commenter_name: string
  comment_text: string
  status: 'pending' | 'approved' | 'rejected'
  created_at: string
  moderated_at: string | null
  moderated_by: string | null
}

export type CommentWithPost = Comment & {
  post_title: string
  post_slug: string
  post_author_id: string
}

export type ActionResult<T> = 
  | { success: true; data: T }
  | { error: string }
```

---

## Server Actions

### submitComment

**Purpose**: Submit comment on published post (FR-012, FR-013)

**Signature**:
```typescript
export async function submitComment(
  input: unknown
): Promise<ActionResult<Comment>>
```

**Input Validation**: `submitCommentSchema`

**Authorization**: Public (no authentication required per FR-026)

**Process**:
1. Validate input with Zod schema
2. Verify post exists and is published (status='published')
3. Insert comment with status='pending', created_at=now()
4. Return created comment

**Success Response**:
```typescript
{
  success: true,
  data: {
    id: "uuid",
    post_id: "uuid",
    commenter_name: "John Doe",
    comment_text: "Great post!",
    status: "pending",
    created_at: "2025-12-11T10:00:00Z",
    moderated_at: null,
    moderated_by: null
  }
}
```

**Error Responses**:
- `{ error: "Invalid data" }` - Validation failed
- `{ error: "Post not found or not published" }` - Invalid post or not public
- `{ error: "Comment submission failed" }` - Database error

**Side Effects**:
- No cache revalidation (pending comments not public)
- Optional: Send notification to post author (future enhancement)

**SC-004 Compliance**: Return response within 1 second

---

### moderateComment

**Purpose**: Approve or reject pending comment (FR-015)

**Signature**:
```typescript
export async function moderateComment(
  input: unknown
): Promise<ActionResult<Comment>>
```

**Input Validation**: `moderateCommentSchema`

**Authorization**: Post author only (FR-025 - decentralized moderation)

**Process**:
1. Validate input with Zod schema
2. Check authentication (`auth.getUser()`)
3. Verify comment exists
4. Verify post ownership: `SELECT author_id FROM posts WHERE id = (SELECT post_id FROM comments WHERE id = ?)`
5. Check `author_id = auth.uid()`
6. Update comment: status=action, moderated_at=now(), moderated_by=auth.uid()
7. Return updated comment

**Success Response**:
```typescript
{
  success: true,
  data: {
    id: "uuid",
    post_id: "uuid",
    commenter_name: "John Doe",
    comment_text: "Great post!",
    status: "approved", // or "rejected"
    created_at: "2025-12-11T10:00:00Z",
    moderated_at: "2025-12-11T10:05:00Z",
    moderated_by: "author-uuid"
  }
}
```

**Error Responses**:
- `{ error: "Unauthorized" }` - Not authenticated
- `{ error: "Forbidden" }` - Not the post author
- `{ error: "Comment not found" }` - Invalid comment ID
- `{ error: "Comment already moderated" }` - Not in pending status
- `{ error: "Invalid data" }` - Validation failed

**Side Effects**:
- If approved: Revalidate `/posts/[slug]` (comment now visible)
- If rejected: No revalidation (comment stays hidden)

**SC-007 Compliance**: Batch moderation possible (call 10x in <1 minute)

---

### deleteComment

**Purpose**: Delete comment from post (post author only)

**Signature**:
```typescript
export async function deleteComment(
  input: unknown
): Promise<ActionResult<{ id: string }>>
```

**Input Validation**: `deleteCommentSchema`

**Authorization**: Post author only

**Process**:
1. Validate input with Zod schema
2. Check authentication
3. Verify comment exists
4. Verify post ownership (same as moderateComment)
5. DELETE comment (physical delete, not soft delete)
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
- `{ error: "Forbidden" }` - Not the post author
- `{ error: "Comment not found" }` - Invalid comment ID

**Side Effects**:
- If comment was approved: Revalidate `/posts/[slug]`
- Update comment count on post (if tracked)

---

## Query Actions (for UI)

### getPendingComments

**Purpose**: Fetch moderation queue for author (FR-014)

**Signature**:
```typescript
export async function getPendingComments(): Promise<ActionResult<CommentWithPost[]>>
```

**Authorization**: Authenticated authors only

**Process**:
1. Check authentication
2. Query comments WHERE status='pending' AND post.author_id=auth.uid()
3. JOIN with posts to get post title/slug
4. ORDER BY created_at ASC (oldest first)
5. Return list

**Success Response**:
```typescript
{
  success: true,
  data: [
    {
      id: "uuid",
      post_id: "uuid",
      post_title: "My Post",
      post_slug: "my-post",
      post_author_id: "author-uuid",
      commenter_name: "Jane Smith",
      comment_text: "Interesting perspective!",
      status: "pending",
      created_at: "2025-12-11T09:00:00Z",
      moderated_at: null,
      moderated_by: null
    },
    // ... more comments
  ]
}
```

**Error Responses**:
- `{ error: "Unauthorized" }` - Not authenticated

**Usage**: Display in `/moderation` page

---

### getApprovedComments

**Purpose**: Fetch approved comments for post display (FR-016, FR-017)

**Signature**:
```typescript
export async function getApprovedComments(
  postId: string
): Promise<ActionResult<Comment[]>>
```

**Authorization**: Public (no auth required)

**Process**:
1. Validate postId is UUID
2. Query comments WHERE post_id=? AND status='approved'
3. ORDER BY created_at ASC (chronological per FR-017)
4. Return list

**Success Response**:
```typescript
{
  success: true,
  data: [
    {
      id: "uuid",
      post_id: "uuid",
      commenter_name: "Alice",
      comment_text: "First!",
      status: "approved",
      created_at: "2025-12-11T08:00:00Z",
      moderated_at: "2025-12-11T08:05:00Z",
      moderated_by: "author-uuid"
    },
    {
      id: "uuid",
      post_id: "uuid",
      commenter_name: "Bob",
      comment_text: "Great insights!",
      status: "approved",
      created_at: "2025-12-11T09:00:00Z",
      moderated_at: "2025-12-11T09:02:00Z",
      moderated_by: "author-uuid"
    }
  ]
}
```

**Error Responses**:
- `{ error: "Invalid post ID" }` - Not a valid UUID
- `{ error: "Post not found" }` - Invalid post ID

**Usage**: Display in `/posts/[slug]` page (User Story 3)

---

## Usage Example: Comment Submission

```typescript
'use client'

import { useState } from 'react'
import { submitComment } from './actions'

export function CommentForm({ postId }: { postId: string }) {
  const [formData, setFormData] = useState({
    commenter_name: '',
    comment_text: ''
  })
  const [submitted, setSubmitted] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    
    const result = await submitComment({
      post_id: postId,
      ...formData
    })
    
    if ('error' in result) {
      alert(result.error)
      return
    }
    
    setSubmitted(true)
    setFormData({ commenter_name: '', comment_text: '' })
  }

  if (submitted) {
    return (
      <div className="success-message">
        Thank you for your comment! It will appear after moderation.
      </div>
    )
  }

  return (
    <form onSubmit={handleSubmit}>
      <input
        type="text"
        placeholder="Your name"
        value={formData.commenter_name}
        onChange={(e) => setFormData({ ...formData, commenter_name: e.target.value })}
        required
        maxLength={100}
      />
      <textarea
        placeholder="Your comment"
        value={formData.comment_text}
        onChange={(e) => setFormData({ ...formData, comment_text: e.target.value })}
        required
        maxLength={2000}
      />
      <button type="submit">Submit Comment</button>
    </form>
  )
}
```

---

## Usage Example: Moderation Queue

```typescript
'use client'

import { useState, useEffect } from 'react'
import { getPendingComments, moderateComment } from './actions'

export function ModerationQueue() {
  const [comments, setComments] = useState<CommentWithPost[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    loadComments()
  }, [])

  const loadComments = async () => {
    const result = await getPendingComments()
    if ('error' in result) {
      alert(result.error)
      return
    }
    setComments(result.data)
    setLoading(false)
  }

  const handleModerate = async (commentId: string, action: 'approve' | 'reject') => {
    const result = await moderateComment({ comment_id: commentId, action })
    
    if ('error' in result) {
      alert(result.error)
      return
    }
    
    // Remove from list
    setComments(prev => prev.filter(c => c.id !== commentId))
  }

  if (loading) return <div>Loading...</div>

  return (
    <div className="moderation-queue">
      <h2>Pending Comments ({comments.length})</h2>
      {comments.map(comment => (
        <div key={comment.id} className="comment-card">
          <p><strong>{comment.commenter_name}</strong> on <a href={`/posts/${comment.post_slug}`}>{comment.post_title}</a></p>
          <p>{comment.comment_text}</p>
          <p className="timestamp">{new Date(comment.created_at).toLocaleString()}</p>
          <div className="actions">
            <button onClick={() => handleModerate(comment.id, 'approve')}>Approve</button>
            <button onClick={() => handleModerate(comment.id, 'reject')}>Reject</button>
          </div>
        </div>
      ))}
      {comments.length === 0 && <p>No pending comments</p>}
    </div>
  )
}
```

---

## Security Checklist

- [x] `submitComment`: No auth required (public per FR-026)
- [x] `submitComment`: Validates post is published before allowing comment
- [x] `moderateComment`: Auth check + post ownership verification (FR-025)
- [x] `deleteComment`: Auth check + post ownership verification
- [x] All inputs validated with Zod schemas
- [x] Errors sanitized (no database details exposed)
- [x] RLS policies as backup defense layer
- [x] No SERVICE_ROLE_KEY used

---

## Performance Considerations

- **getPendingComments**: Index on `(status, created_at)` for fast filtering
- **getApprovedComments**: Index on `(post_id, status, created_at)` composite
- **Moderation Batch**: SC-007 requires 10 moderations in <1 minute - each call <6 seconds
- **Comment Count**: Consider caching approved comment count per post
