/** Server actions for comment management - Feature: 001-microblog-cms */

'use server'

import { revalidatePath } from 'next/cache'
import {
  deleteCommentSchema,
  getApprovedCommentsSchema,
  getPendingCommentsSchema,
  moderateCommentSchema,
  submitCommentSchema,
} from '@/lib/validations/comment'
import { createClient } from '@/utils/supabase/server'

/**
 * Submit a new comment on a published post
 * Public action - no authentication required
 * Comments start in 'pending' status
 */
export async function submitComment(data: unknown) {
  const supabase = await createClient()

  // Validate input
  const validation = submitCommentSchema.safeParse(data)
  if (!validation.success) {
    return { error: 'Invalid comment data. Please check your input.' }
  }

  const { post_id, commenter_name, comment_text } = validation.data

  // Verify post exists and is published (RLS will enforce this)
  const { data: post } = await supabase
    .from('posts')
    .select('id, slug')
    .eq('id', post_id)
    .eq('status', 'published')
    .single()

  if (!post) {
    return { error: 'Post not found or not published' }
  }

  // Insert comment with pending status
  const { error: insertError } = await supabase.from('comments').insert({
    post_id,
    commenter_name,
    comment_text,
    status: 'pending',
  })

  if (insertError) {
    console.error('Failed to submit comment:', insertError)
    return { error: 'Failed to submit comment. Please try again.' }
  }

  // Revalidate post page to show comment count update
  revalidatePath(`/posts/${post.slug}`)

  return { success: true }
}

/**
 * Moderate a comment (approve or reject)
 * Requires authentication and post ownership
 */
export async function moderateComment(data: unknown) {
  const supabase = await createClient()

  // Check authentication
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return { error: 'Unauthorized. Please log in.' }
  }

  // Validate input
  const validation = moderateCommentSchema.safeParse(data)
  if (!validation.success) {
    return { error: 'Invalid moderation data' }
  }

  const { comment_id, action } = validation.data

  // Fetch comment with post author check
  const { data: comment } = await supabase
    .from('comments')
    .select('id, post_id, posts!inner(author_id, slug)')
    .eq('id', comment_id)
    .single()

  if (!comment) {
    return { error: 'Comment not found' }
  }

  // Verify ownership (post author only)
  const post = comment.posts as unknown as { author_id: string; slug: string }
  if (post.author_id !== user.id) {
    return { error: 'Forbidden. You can only moderate comments on your own posts.' }
  }

  // Update comment status
  const newStatus = action === 'approve' ? 'approved' : 'rejected'
  const { error: updateError } = await supabase
    .from('comments')
    .update({
      status: newStatus,
      moderated_at: new Date().toISOString(),
      moderated_by: user.id,
    })
    .eq('id', comment_id)

  if (updateError) {
    console.error('Failed to moderate comment:', updateError)
    return { error: 'Failed to moderate comment. Please try again.' }
  }

  // Revalidate paths
  revalidatePath('/moderation')
  revalidatePath(`/posts/${post.slug}`)

  return { success: true, action }
}

/**
 * Delete a comment
 * Requires authentication and post ownership
 */
export async function deleteComment(data: unknown) {
  const supabase = await createClient()

  // Check authentication
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return { error: 'Unauthorized. Please log in.' }
  }

  // Validate input
  const validation = deleteCommentSchema.safeParse(data)
  if (!validation.success) {
    return { error: 'Invalid comment ID' }
  }

  const { comment_id } = validation.data

  // Fetch comment with post author check
  const { data: comment } = await supabase
    .from('comments')
    .select('id, post_id, posts!inner(author_id, slug)')
    .eq('id', comment_id)
    .single()

  if (!comment) {
    return { error: 'Comment not found' }
  }

  // Verify ownership (post author only)
  const post = comment.posts as unknown as { author_id: string; slug: string }
  if (post.author_id !== user.id) {
    return { error: 'Forbidden. You can only delete comments on your own posts.' }
  }

  // Delete comment (RLS enforces ownership)
  const { error: deleteError } = await supabase
    .from('comments')
    .delete()
    .eq('id', comment_id)

  if (deleteError) {
    console.error('Failed to delete comment:', deleteError)
    return { error: 'Failed to delete comment. Please try again.' }
  }

  // Revalidate paths
  revalidatePath('/moderation')
  revalidatePath(`/posts/${post.slug}`)

  return { success: true }
}

/**
 * Get pending comments for author's posts
 * Requires authentication
 * Returns comments on posts authored by current user
 */
export async function getPendingComments(data?: unknown) {
  const supabase = await createClient()

  // Check authentication
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return { error: 'Unauthorized. Please log in.' }
  }

  // Validate input (optional post_id filter)
  const validation = getPendingCommentsSchema.safeParse(data || {})
  if (!validation.success) {
    return { error: 'Invalid parameters' }
  }

  const { post_id } = validation.data

  // Build query for pending comments on author's posts
  let query = supabase
    .from('comments')
    .select(
      `
      id,
      commenter_name,
      comment_text,
      created_at,
      post_id,
      posts!inner(id, title, slug, author_id)
    `
    )
    .eq('status', 'pending')
    .eq('posts.author_id', user.id)
    .order('created_at', { ascending: true })

  // Filter by specific post if provided
  if (post_id) {
    query = query.eq('post_id', post_id)
  }

  const { data: comments, error } = await query

  if (error) {
    console.error('Failed to fetch pending comments:', error)
    return { error: 'Failed to fetch pending comments' }
  }

  return { success: true, comments }
}

/**
 * Get approved comments for a specific post
 * Public function - no authentication required
 */
export async function getApprovedComments(data: unknown) {
  const supabase = await createClient()

  // Validate input
  const validation = getApprovedCommentsSchema.safeParse(data)
  if (!validation.success) {
    return { error: 'Invalid post ID' }
  }

  const { post_id } = validation.data

  // Fetch approved comments for post
  const { data: comments, error } = await supabase
    .from('comments')
    .select('id, commenter_name, comment_text, created_at')
    .eq('post_id', post_id)
    .eq('status', 'approved')
    .order('created_at', { ascending: true }) // Oldest first

  if (error) {
    console.error('Failed to fetch comments:', error)
    return { error: 'Failed to load comments' }
  }

  return { success: true, comments }
}
