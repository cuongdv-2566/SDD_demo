import { z } from 'zod'

/**
 * Validation schemas for post management operations
 * Feature: 001-microblog-cms
 */

// Create post schema - for new draft posts
export const createPostSchema = z.object({
  title: z
    .string()
    .min(1, 'Title is required')
    .max(200, 'Title must be 200 characters or less')
    .trim(),
  content: z.string().min(1, 'Content is required'),
  tags: z
    .array(z.string().min(1).max(50).trim())
    .max(10, 'Maximum 10 tags allowed')
    .optional(),
})

// Update post schema - partial updates allowed
export const updatePostSchema = z.object({
  id: z.string().uuid('Invalid post ID'),
  title: z
    .string()
    .min(1, 'Title is required')
    .max(200, 'Title must be 200 characters or less')
    .trim()
    .optional(),
  content: z.string().min(1, 'Content is required').optional(),
  tags: z
    .array(z.string().min(1).max(50).trim())
    .max(10, 'Maximum 10 tags allowed')
    .optional(),
})

// Publish post schema - transition draft → published
export const publishPostSchema = z.object({
  id: z.string().uuid('Invalid post ID'),
})

// Unpublish post schema - transition published → draft
export const unpublishPostSchema = z.object({
  id: z.string().uuid('Invalid post ID'),
})

// Delete post schema - soft delete (sets deleted_at timestamp)
export const deletePostSchema = z.object({
  id: z.string().uuid('Invalid post ID'),
})

// Inferred types for use in components and server actions
export type CreatePostInput = z.infer<typeof createPostSchema>
export type UpdatePostInput = z.infer<typeof updatePostSchema>
export type PublishPostInput = z.infer<typeof publishPostSchema>
export type UnpublishPostInput = z.infer<typeof unpublishPostSchema>
export type DeletePostInput = z.infer<typeof deletePostSchema>
