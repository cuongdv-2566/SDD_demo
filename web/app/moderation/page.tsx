/** Moderation Queue Page - Authors moderate comments on their posts */

import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getPendingComments } from '@/app/comments/actions'
import { ModerationQueue } from '@/components/comments/ModerationQueue'
import { createClient } from '@/utils/supabase/server'

/**
 * Moderation Queue Page
 * Feature: 001-microblog-cms / User Story 3
 * Route: /moderation
 * Access: Authenticated authors only
 */

export default async function ModerationPage() {
  const supabase = await createClient()

  // Check authentication
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  // Fetch pending comments for author's posts
  const result = await getPendingComments()

  if (result.error) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-16">
        <p className="text-red-600">Failed to load pending comments. Please try again later.</p>
      </div>
    )
  }

  const comments = result.comments || []

  return (
    <div className="mx-auto max-w-4xl px-4 py-16">
      {/* Header */}
      <div className="mb-12">
        <h1 className="text-4xl font-bold tracking-tight text-gray-900">Comment Moderation</h1>
        <p className="mt-2 text-lg text-gray-600">
          Review and moderate comments on your posts
        </p>
      </div>

      {/* Moderation Queue */}
      <ModerationQueue comments={comments} />

      {/* Back to Home Link */}
      <div className="mt-12 border-t border-gray-200 pt-8">
        <Link
          href="/"
          className="inline-flex items-center text-sm font-medium text-blue-600 hover:text-blue-800"
        >
          ← Back to homepage
        </Link>
      </div>
    </div>
  )
}
