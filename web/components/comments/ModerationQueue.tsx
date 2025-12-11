/** Moderation queue for post authors - Feature: 001-microblog-cms */

'use client'

import { useState } from 'react'
import { moderateComment } from '@/app/comments/actions'

type PendingComment = {
  id: string
  commenter_name: string
  comment_text: string
  created_at: string
  post_id: string
  posts: {
    id: string
    title: string
    slug: string
  }
}

type ModerationQueueProps = {
  comments: PendingComment[]
}

export function ModerationQueue({ comments: initialComments }: ModerationQueueProps) {
  const [comments, setComments] = useState(initialComments)
  const [moderating, setModerating] = useState<string | null>(null)
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  const handleModerate = async (commentId: string, action: 'approve' | 'reject') => {
    setModerating(commentId)
    setMessage(null)

    const result = await moderateComment({ comment_id: commentId, action })

    if (result.error) {
      setMessage({ type: 'error', text: result.error })
    } else {
      setMessage({
        type: 'success',
        text: `Comment ${action === 'approve' ? 'approved' : 'rejected'} successfully!`,
      })
      // Remove comment from local state
      setComments((prev) => prev.filter((c) => c.id !== commentId))
    }

    setModerating(null)
  }

  if (comments.length === 0) {
    return (
      <div className="rounded-lg border border-gray-200 bg-gray-50 p-12 text-center">
        <p className="text-gray-600">No pending comments to moderate.</p>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {message && (
        <div
          className={`rounded-md p-3 ${
            message.type === 'success' ? 'bg-green-50 text-green-800' : 'bg-red-50 text-red-800'
          }`}
        >
          {message.text}
        </div>
      )}

      <div className="space-y-4">
        {comments.map((comment) => (
          <div key={comment.id} className="rounded-lg border border-gray-200 bg-white p-6">
            {/* Comment metadata */}
            <div className="mb-4 border-b border-gray-200 pb-3">
              <h4 className="text-sm font-medium text-gray-900">
                On: <span className="text-blue-600">{comment.posts.title}</span>
              </h4>
              <div className="mt-1 flex items-center gap-4 text-sm text-gray-500">
                <span>By: {comment.commenter_name}</span>
                <span>
                  {new Date(comment.created_at).toLocaleDateString('en-US', {
                    year: 'numeric',
                    month: 'short',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </div>
            </div>

            {/* Comment text */}
            <p className="mb-4 whitespace-pre-wrap text-gray-700">{comment.comment_text}</p>

            {/* Action buttons */}
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => handleModerate(comment.id, 'approve')}
                disabled={moderating === comment.id}
                className="rounded-md bg-green-600 px-4 py-2 text-sm font-medium text-white hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-green-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {moderating === comment.id ? 'Processing...' : 'Approve'}
              </button>
              <button
                type="button"
                onClick={() => handleModerate(comment.id, 'reject')}
                disabled={moderating === comment.id}
                className="rounded-md bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-red-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {moderating === comment.id ? 'Processing...' : 'Reject'}
              </button>
            </div>
          </div>
        ))}
      </div>

      <p className="text-sm text-gray-500">
        {comments.length} pending {comments.length === 1 ? 'comment' : 'comments'}
      </p>
    </div>
  )
}
