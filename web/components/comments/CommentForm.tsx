/** Comment submission form for readers - Feature: 001-microblog-cms */

'use client'

import { useState } from 'react'
import type { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { submitComment } from '@/app/comments/actions'
import { submitCommentSchema } from '@/lib/validations/comment'

type CommentFormProps = {
  postId: string
}

type CommentFormData = z.infer<typeof submitCommentSchema>

export function CommentForm({ postId }: CommentFormProps) {
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<CommentFormData>({
    resolver: zodResolver(submitCommentSchema),
    defaultValues: {
      post_id: postId,
      commenter_name: '',
      comment_text: '',
    },
  })

  const onSubmit = async (data: CommentFormData) => {
    setIsSubmitting(true)
    setMessage(null)

    const result = await submitComment(data)

    if (result.error) {
      setMessage({ type: 'error', text: result.error })
    } else {
      setMessage({
        type: 'success',
        text: 'Comment submitted! It will appear after moderation.',
      })
      reset({ post_id: postId, commenter_name: '', comment_text: '' })
    }

    setIsSubmitting(false)
  }

  return (
    <div className="rounded-lg border border-gray-200 bg-white p-6">
      <h3 className="mb-4 text-xl font-semibold text-gray-900">Leave a Comment</h3>

      {message && (
        <div
          className={`mb-4 rounded-md p-3 ${
            message.type === 'success' ? 'bg-green-50 text-green-800' : 'bg-red-50 text-red-800'
          }`}
        >
          {message.text}
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        {/* Name field */}
        <div>
          <label htmlFor="commenter_name" className="block text-sm font-medium text-gray-700">
            Your Name
          </label>
          <input
            {...register('commenter_name')}
            id="commenter_name"
            type="text"
            className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            placeholder="Enter your name"
            disabled={isSubmitting}
          />
          {errors.commenter_name && (
            <p className="mt-1 text-sm text-red-600">{errors.commenter_name.message}</p>
          )}
        </div>

        {/* Comment text field */}
        <div>
          <label htmlFor="comment_text" className="block text-sm font-medium text-gray-700">
            Comment
          </label>
          <textarea
            {...register('comment_text')}
            id="comment_text"
            rows={4}
            className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            placeholder="Share your thoughts..."
            disabled={isSubmitting}
          />
          {errors.comment_text && (
            <p className="mt-1 text-sm text-red-600">{errors.comment_text.message}</p>
          )}
        </div>

        {/* Submit button */}
        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isSubmitting ? 'Submitting...' : 'Submit Comment'}
        </button>
      </form>
    </div>
  )
}
