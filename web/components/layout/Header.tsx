import Link from 'next/link'
import { getPendingComments } from '@/app/comments/actions'
import { createClient } from '@/utils/supabase/server'

/**
 * Header - Main navigation component
 * Feature: 001-microblog-cms / User Story 1 & 3
 */

export async function Header() {
  const supabase = await createClient()

  // Check authentication status
  const {
    data: { user },
  } = await supabase.auth.getUser()

  // Get pending comments count for badge
  let pendingCount = 0
  if (user) {
    const result = await getPendingComments()
    if (result.success && result.comments) {
      pendingCount = result.comments.length
    }
  }

  return (
    <header className="border-b border-gray-200 bg-white">
      <nav className="mx-auto max-w-7xl px-4 py-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between">
          {/* Logo / Home Link */}
          <Link href="/" className="text-xl font-bold text-gray-900">
            Microblog
          </Link>

          {/* Navigation Links */}
          <div className="flex items-center space-x-6">
            <Link
              href="/"
              className="text-sm font-medium text-gray-700 hover:text-gray-900"
            >
              Home
            </Link>

            <Link
              href="/tags"
              className="text-sm font-medium text-gray-700 hover:text-gray-900"
            >
              Tags
            </Link>

            {user && (
              <>
                <Link
                  href="/posts/new"
                  className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
                >
                  New Post
                </Link>

                <Link
                  href="/moderation"
                  className="relative text-sm font-medium text-gray-700 hover:text-gray-900"
                >
                  Moderation
                  {pendingCount > 0 && (
                    <span className="absolute -right-2 -top-2 flex h-5 w-5 items-center justify-center rounded-full bg-red-600 text-xs font-bold text-white">
                      {pendingCount}
                    </span>
                  )}
                </Link>

                <span className="text-sm text-gray-600">{user.email}</span>

                <form action={async () => {
                  'use server'
                  const { logout } = await import('@/app/(auth)/actions')
                  await logout()
                }}>
                  <button
                    type="submit"
                    className="text-sm font-medium text-gray-700 hover:text-gray-900"
                  >
                    Logout
                  </button>
                </form>
              </>
            )}

            {!user && (
              <Link
                href="/login"
                className="text-sm font-medium text-blue-600 hover:text-blue-800"
              >
                Login
              </Link>
            )}
          </div>
        </div>
      </nav>
    </header>
  )
}
