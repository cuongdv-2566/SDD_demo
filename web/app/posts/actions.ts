'use server'

import { revalidatePath } from 'next/cache'
import {
  createPostSchema,
  deletePostSchema,
  publishPostSchema,
  unpublishPostSchema,
  updatePostSchema,
} from '@/lib/validations/post'
import { createClient } from '@/utils/supabase/server'

/**
 * Server Actions for Post Management
 * Feature: 001-microblog-cms / User Story 1
 */

type ActionSuccess<T> = { success: true; data: T }
type ActionError = { error: string }
type ActionResult<T> = ActionSuccess<T> | ActionError

interface Post {
  id: string
  author_id: string
  title: string
  content: string
  slug: string
  status: string
  created_at: string
  updated_at: string
  published_at: string | null
  deleted_at: string | null
}

interface PostWithTags extends Post {
  tags: string[]
}

/**
 * Generate URL-friendly slug from title
 */
function generateSlug(title: string): string {
  return title
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '') // Remove special chars
    .replace(/\s+/g, '-') // Replace spaces with hyphens
    .replace(/-+/g, '-') // Replace multiple hyphens with single
    .slice(0, 200) // Limit length
}

/**
 * T015: Create new draft post with optional tags
 */
export async function createPost(
  input: unknown,
): Promise<ActionResult<PostWithTags>> {
  const supabase = await createClient()

  // 1. Validate input
  const validation = createPostSchema.safeParse(input)
  if (!validation.success) {
    return { error: 'Invalid data' }
  }

  const { title, content, tags } = validation.data

  // 2. Check authentication
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()
  if (authError || !user) {
    return { error: 'Unauthorized' }
  }

  try {
    // 3. Generate slug
    const slug = generateSlug(title)

    // 4. Insert post
    const { data: post, error: postError } = await supabase
      .from('posts')
      .insert({
        author_id: user.id,
        title,
        content,
        slug,
        status: 'draft',
      })
      .select()
      .single()

    if (postError) {
      console.error('Create post error:', postError)
      if (postError.code === '23505') {
        // Unique constraint violation on slug
        return { error: 'Slug already exists. Please try a different title.' }
      }
      return { error: 'Failed to create post' }
    }

    // 5. Handle tags if provided
    const tagNames: string[] = []
    if (tags && tags.length > 0) {
      // Normalize tags (lowercase, trim) and remove duplicates
      const normalizedTags = [...new Set(tags.map((tag) => tag.toLowerCase().trim()))]

      for (const tagName of normalizedTags) {
        const tagSlug = generateSlug(tagName)

        // Find or create tag
        const { data: existingTag } = await supabase
          .from('tags')
          .select('id')
          .eq('slug', tagSlug)
          .single()

        let tagId: string
        if (existingTag) {
          tagId = existingTag.id
        } else {
          // Create new tag
          const { data: newTag, error: tagError } = await supabase
            .from('tags')
            .insert({ name: tagName, slug: tagSlug })
            .select('id')
            .single()

          if (tagError || !newTag) {
            console.error('Tag creation error:', tagError)
            continue // Skip this tag
          }
          tagId = newTag.id
        }

        // Link tag to post
        await supabase.from('post_tags').insert({
          post_id: post.id,
          tag_id: tagId,
        })

        tagNames.push(tagName)
      }
    }

    // 6. Revalidate paths
    revalidatePath('/posts')

    // 7. Return created post with tags
    return {
      success: true,
      data: {
        ...post,
        tags: tagNames,
      },
    }
  } catch (err) {
    console.error('Unexpected error in createPost:', err)
    return { error: 'Failed to create post' }
  }
}

/**
 * T016: Update existing post
 */
export async function updatePost(
  input: unknown,
): Promise<ActionResult<PostWithTags>> {
  const supabase = await createClient()

  // 1. Validate input
  const validation = updatePostSchema.safeParse(input)
  if (!validation.success) {
    return { error: 'Invalid data' }
  }

  const { id, title, content, tags } = validation.data

  // 2. Check authentication
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()
  if (authError || !user) {
    return { error: 'Unauthorized' }
  }

  try {
    // 3. Verify post ownership
    const { data: existingPost, error: fetchError } = await supabase
      .from('posts')
      .select('*')
      .eq('id', id)
      .single()

    if (fetchError || !existingPost) {
      return { error: 'Post not found' }
    }

    if (existingPost.author_id !== user.id) {
      return { error: 'Forbidden' }
    }

    // 4. Prepare update data
    const updateData: {
      title?: string
      content?: string
      slug?: string
      updated_at?: string
    } = {}

    if (title && title !== existingPost.title) {
      updateData.title = title
      updateData.slug = generateSlug(title)
    }

    if (content && content !== existingPost.content) {
      updateData.content = content
    }

    // 5. Update post
    const { data: updatedPost, error: updateError } = await supabase
      .from('posts')
      .update(updateData)
      .eq('id', id)
      .select()
      .single()

    if (updateError || !updatedPost) {
      console.error('Update post error:', updateError)
      return { error: 'Failed to update post' }
    }

    // 6. Handle tags if provided
    const tagNames: string[] = []
    if (tags !== undefined) {
      // Remove existing tag associations
      await supabase.from('post_tags').delete().eq('post_id', id)

      // Add new tags
      if (tags.length > 0) {
        // Normalize and deduplicate tags
        const normalizedTags = [...new Set(tags.map((tag) => tag.toLowerCase().trim()))]

        for (const tagName of normalizedTags) {
          const tagSlug = generateSlug(tagName)

          // Find or create tag
          const { data: existingTag } = await supabase
            .from('tags')
            .select('id')
            .eq('slug', tagSlug)
            .single()

          let tagId: string
          if (existingTag) {
            tagId = existingTag.id
          } else {
            const { data: newTag, error: tagError } = await supabase
              .from('tags')
              .insert({ name: tagName, slug: tagSlug })
              .select('id')
              .single()

            if (tagError || !newTag) {
              console.error('Tag creation error:', tagError)
              continue
            }
            tagId = newTag.id
          }

          await supabase.from('post_tags').insert({
            post_id: id,
            tag_id: tagId,
          })

          tagNames.push(tagName)
        }
      }
    }

    // 7. Revalidate paths
    revalidatePath(`/posts/${updatedPost.slug}`)
    if (updatedPost.status === 'published') {
      revalidatePath('/')
    }

    return {
      success: true,
      data: {
        ...updatedPost,
        tags: tagNames,
      },
    }
  } catch (err) {
    console.error('Unexpected error in updatePost:', err)
    return { error: 'Failed to update post' }
  }
}

/**
 * T017: Publish post (draft → published)
 */
export async function publishPost(
  input: unknown,
): Promise<ActionResult<Post>> {
  const supabase = await createClient()

  // 1. Validate input
  const validation = publishPostSchema.safeParse(input)
  if (!validation.success) {
    return { error: 'Invalid data' }
  }

  const { id } = validation.data

  // 2. Check authentication
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()
  if (authError || !user) {
    return { error: 'Unauthorized' }
  }

  try {
    // 3. Update post status
    const { data: post, error: updateError } = await supabase
      .from('posts')
      .update({
        status: 'published',
        published_at: new Date().toISOString(),
      })
      .eq('id', id)
      .eq('author_id', user.id) // RLS + explicit check
      .select()
      .single()

    if (updateError || !post) {
      console.error('Publish post error:', updateError)
      return { error: 'Failed to publish post' }
    }

    // 4. Revalidate paths
    revalidatePath('/')
    revalidatePath(`/posts/${post.slug}`)

    return {
      success: true,
      data: post,
    }
  } catch (err) {
    console.error('Unexpected error in publishPost:', err)
    return { error: 'Failed to publish post' }
  }
}

/**
 * T018: Unpublish post (published → draft)
 */
export async function unpublishPost(
  input: unknown,
): Promise<ActionResult<Post>> {
  const supabase = await createClient()

  // 1. Validate input
  const validation = unpublishPostSchema.safeParse(input)
  if (!validation.success) {
    return { error: 'Invalid data' }
  }

  const { id } = validation.data

  // 2. Check authentication
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()
  if (authError || !user) {
    return { error: 'Unauthorized' }
  }

  try {
    // 3. Update post status
    const { data: post, error: updateError } = await supabase
      .from('posts')
      .update({
        status: 'draft',
        published_at: null,
      })
      .eq('id', id)
      .eq('author_id', user.id) // RLS + explicit check
      .select()
      .single()

    if (updateError || !post) {
      console.error('Unpublish post error:', updateError)
      return { error: 'Failed to unpublish post' }
    }

    // 4. Revalidate paths
    revalidatePath('/')
    revalidatePath(`/posts/${post.slug}`)

    return {
      success: true,
      data: post,
    }
  } catch (err) {
    console.error('Unexpected error in unpublishPost:', err)
    return { error: 'Failed to unpublish post' }
  }
}

/**
 * T019: Delete post (soft delete with deleted_at timestamp)
 */
export async function deletePost(
  input: unknown,
): Promise<ActionResult<{ id: string }>> {
  const supabase = await createClient()

  // 1. Validate input
  const validation = deletePostSchema.safeParse(input)
  if (!validation.success) {
    return { error: 'Invalid data' }
  }

  const { id } = validation.data

  // 2. Check authentication
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()
  if (authError || !user) {
    return { error: 'Unauthorized' }
  }

  try {
    // 3. Soft delete post
    const { data: post, error: deleteError } = await supabase
      .from('posts')
      .update({
        status: 'deleted',
        deleted_at: new Date().toISOString(),
      })
      .eq('id', id)
      .eq('author_id', user.id) // RLS + explicit check
      .select('id')
      .single()

    if (deleteError || !post) {
      console.error('Delete post error:', deleteError)
      return { error: 'Failed to delete post' }
    }

    // 4. Revalidate paths
    revalidatePath('/')
    revalidatePath('/posts')

    return {
      success: true,
      data: { id: post.id },
    }
  } catch (err) {
    console.error('Unexpected error in deletePost:', err)
    return { error: 'Failed to delete post' }
  }
}
