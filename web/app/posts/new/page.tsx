import { redirect } from 'next/navigation'
import { createClient } from '@/utils/supabase/server'
import { NewPostForm } from '@/components/posts/NewPostForm'

/**
 * New Post Page - Create new draft posts
 * Feature: 001-microblog-cms / User Story 1
 * Route: /posts/new
 */

export default async function NewPostPage() {
  const supabase = await createClient()

  // Check authentication
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser()

  if (error || !user) {
    redirect('/login')
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-gray-900">Create New Post</h1>
        <p className="mt-2 text-gray-600">
          Write your post content. It will be saved as a draft until you publish
          it.
        </p>
      </div>

      <div className="rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
        <NewPostForm />
      </div>
    </div>
  )
}
