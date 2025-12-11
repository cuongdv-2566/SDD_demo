'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useRouter } from 'next/navigation'
import { useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import {
  updatePostSchema,
  type UpdatePostInput,
} from '@/lib/validations/post'

/**
 * EditPostForm - Client component for editing existing posts
 * Feature: 001-microblog-cms / User Story 1
 */

interface EditPostFormProps {
  post: {
    id: string
    title: string
    content: string
    tags?: string[]
  }
}

export function EditPostForm({ post }: EditPostFormProps) {
  const router = useRouter()
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const tagsInputRef = useRef<HTMLInputElement>(null)

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<Omit<UpdatePostInput, 'tags'> & { id: string }>({
    resolver: zodResolver(updatePostSchema.omit({ tags: true })),
    defaultValues: {
      id: post.id,
      title: post.title,
      content: post.content,
    },
  })

  const onSubmit = async (data: Omit<UpdatePostInput, 'tags'> & { id: string }) => {
    setIsSubmitting(true)
    setError(null)

    try {
      // Parse tags from comma-separated string
      const tagsInput = tagsInputRef.current?.value || ''
      const tagsArray = tagsInput
        .split(',')
        .map((tag) => tag.trim())
        .filter((tag) => tag.length > 0)

      const payload: UpdatePostInput = {
        ...data,
        tags: tagsArray.length > 0 ? tagsArray : undefined,
      }

      // Import server action dynamically to avoid bundling in client
      const { updatePost } = await import('@/app/posts/actions')
      const result = await updatePost(payload)

      if ('error' in result) {
        setError(result.error)
      } else {
        // Success - navigate back to the post view
        router.push(`/posts/${result.data.slug}`)
      }
    } catch (err) {
      setError('Failed to update post. Please try again.')
      console.error('Update post error:', err)
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
      {/* Error message */}
      {error && (
        <div className="rounded-md bg-red-50 p-4 text-sm text-red-800">
          {error}
        </div>
      )}

      {/* Hidden ID field */}
      <input type="hidden" {...register('id')} />

      {/* Title field */}
      <div>
        <label
          htmlFor="title"
          className="block text-sm font-medium text-gray-700"
        >
          Title <span className="text-red-500">*</span>
        </label>
        <input
          type="text"
          id="title"
          {...register('title')}
          className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-blue-500"
          placeholder="Enter post title (max 200 characters)"
        />
        {errors.title && (
          <p className="mt-1 text-sm text-red-600">{errors.title.message}</p>
        )}
      </div>

      {/* Content field */}
      <div>
        <label
          htmlFor="content"
          className="block text-sm font-medium text-gray-700"
        >
          Content <span className="text-red-500">*</span>
        </label>
        <textarea
          id="content"
          {...register('content')}
          rows={10}
          className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-blue-500"
          placeholder="Write your post content..."
        />
        {errors.content && (
          <p className="mt-1 text-sm text-red-600">{errors.content.message}</p>
        )}
      </div>

      {/* Tags field */}
      <div>
        <label
          htmlFor="tags"
          className="block text-sm font-medium text-gray-700"
        >
          Tags <span className="text-gray-500 text-xs">(optional)</span>
        </label>
        <input
          type="text"
          id="tags"
          ref={tagsInputRef}
          defaultValue={post.tags?.join(', ') || ''}
          className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-blue-500"
          placeholder="Enter tags separated by commas (e.g., typescript, nextjs, supabase)"
        />
        <p className="mt-1 text-xs text-gray-500">
          Maximum 10 tags, each up to 50 characters
        </p>
      </div>

      {/* Submit buttons */}
      <div className="flex justify-end space-x-3">
        <button
          type="button"
          onClick={() => router.back()}
          className="rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
          disabled={isSubmitting}
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={isSubmitting}
          className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:bg-gray-400"
        >
          {isSubmitting ? 'Saving...' : 'Save Changes'}
        </button>
      </div>
    </form>
  )
}
