import { z } from 'zod'

/**
 * Validation schemas for comment management operations
 * Feature: 001-microblog-cms
 */

// Submit comment schema - public comment submission
export const submitCommentSchema = z.object({
  post_id: z.string().uuid('Invalid post ID'),
  commenter_name: z
    .string()
    .min(1, 'Name is required')
    .max(100, 'Name must be 100 characters or less')
    .trim(),
  comment_text: z
    .string()
    .min(1, 'Comment is required')
    .max(2000, 'Comment must be 2000 characters or less')
    .trim(),
})

// Moderate comment schema - approve or reject pending comments
export const moderateCommentSchema = z.object({
  comment_id: z.string().uuid('Invalid comment ID'),
  action: z.enum(['approve', 'reject'], {
    message: 'Action must be approve or reject',
  }),
})

// Delete comment schema - remove comment from post
export const deleteCommentSchema = z.object({
  comment_id: z.string().uuid('Invalid comment ID'),
})

// Get pending comments schema - fetch moderation queue
export const getPendingCommentsSchema = z.object({
  post_id: z.string().uuid('Invalid post ID').optional(),
})

// Get approved comments schema - fetch public comments
export const getApprovedCommentsSchema = z.object({
  post_id: z.string().uuid('Invalid post ID'),
})

// Inferred types for use in components and server actions
export type SubmitCommentInput = z.infer<typeof submitCommentSchema>
export type ModerateCommentInput = z.infer<typeof moderateCommentSchema>
export type DeleteCommentInput = z.infer<typeof deleteCommentSchema>
export type GetPendingCommentsInput = z.infer<typeof getPendingCommentsSchema>
export type GetApprovedCommentsInput = z.infer<typeof getApprovedCommentsSchema>
