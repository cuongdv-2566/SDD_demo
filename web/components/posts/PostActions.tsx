'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'

/**
 * PostActions - Client component for post publish/unpublish/delete actions
 * Feature: 001-microblog-cms / User Story 1
 */

interface PostActionsProps {
  postId: string
  status: string
}

export function PostActions({ postId, status }: PostActionsProps) {
  const router = useRouter()
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handlePublish = async () => {
    setIsLoading(true)
    setError(null)

    try {
      const { publishPost } = await import('@/app/posts/actions')
      const result = await publishPost({ id: postId })

      if ('error' in result) {
        setError(result.error)
      } else {
        router.refresh()
      }
    } catch (err) {
      setError('Failed to publish post')
      console.error('Publish error:', err)
    } finally {
      setIsLoading(false)
    }
  }

  const handleUnpublish = async () => {
    setIsLoading(true)
    setError(null)

    try {
      const { unpublishPost } = await import('@/app/posts/actions')
      const result = await unpublishPost({ id: postId })

      if ('error' in result) {
        setError(result.error)
      } else {
        router.refresh()
      }
    } catch (err) {
      setError('Failed to unpublish post')
      console.error('Unpublish error:', err)
    } finally {
      setIsLoading(false)
    }
  }

  const handleDelete = async () => {
    if (
      !confirm(
        'Are you sure you want to delete this post? This action cannot be undone.',
      )
    ) {
      return
    }

    setIsLoading(true)
    setError(null)

    try {
      const { deletePost } = await import('@/app/posts/actions')
      const result = await deletePost({ id: postId })

      if ('error' in result) {
        setError(result.error)
      } else {
        router.push('/') // Redirect to homepage after deletion
      }
    } catch (err) {
      setError('Failed to delete post')
      console.error('Delete error:', err)
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div>
      {error && (
        <div className="mb-4 rounded-md bg-red-50 p-3 text-sm text-red-800">
          {error}
        </div>
      )}

      <div className="flex items-center space-x-4">
        {status === 'draft' && (
          <button
            type="button"
            onClick={handlePublish}
            disabled={isLoading}
            className="rounded-md bg-green-600 px-4 py-2 text-sm font-medium text-white hover:bg-green-700 disabled:bg-gray-400"
          >
            {isLoading ? 'Publishing...' : 'Publish'}
          </button>
        )}

        {status === 'published' && (
          <button
            type="button"
            onClick={handleUnpublish}
            disabled={isLoading}
            className="rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:bg-gray-100"
          >
            {isLoading ? 'Unpublishing...' : 'Unpublish'}
          </button>
        )}

        <button
          type="button"
          onClick={handleDelete}
          disabled={isLoading}
          className="rounded-md border border-red-300 bg-white px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-50 disabled:bg-gray-100"
        >
          {isLoading ? 'Deleting...' : 'Delete'}
        </button>
      </div>
    </div>
  )
}
