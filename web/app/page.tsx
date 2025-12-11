/** Homepage displaying timeline of published posts with pagination */

import Link from 'next/link'
import { PostCard } from '@/components/posts/PostCard'
import { createClient } from '@/utils/supabase/server'

type PageProps = {
  searchParams: Promise<{ page?: string }>
}

export default async function Home({ searchParams }: PageProps) {
  const params = await searchParams
  const page = Number(params.page) || 1
  const postsPerPage = 10
  const offset = (page - 1) * postsPerPage

  const supabase = await createClient()

  // Fetch published posts with author info and tags
  const { data: posts, error } = await supabase
    .from('posts')
    .select(`
      id,
      title,
      slug,
      content,
      published_at,
      author_id,
      post_tags (
        tag:tag_id (
          id,
          name
        )
      )
    `)
    .eq('status', 'published')
    .order('published_at', { ascending: false })
    .range(offset, offset + postsPerPage - 1)

  // Count total published posts for pagination
  const { count: totalPosts } = await supabase
    .from('posts')
    .select('*', { count: 'exact', head: true })
    .eq('status', 'published')

  const totalPages = totalPosts ? Math.ceil(totalPosts / postsPerPage) : 0
  const hasPrevious = page > 1
  const hasNext = page < totalPages

  if (error) {
    console.error('Failed to fetch posts:', error)
    return (
      <div className="mx-auto max-w-4xl px-4 py-16">
        <p className="text-red-600">Failed to load posts. Please try again later.</p>
      </div>
    )
  }

  // Transform data to match PostCard props
  // Note: Author email display is simplified (using author_id) since auth.users is not directly queryable
  // TODO: Create user_profiles table for public author info (User Story 2 or later phase)
  const transformedPosts = (posts || []).map((post) => {
    // Simplified author display (use first 8 chars of UUID for now)
    const authorDisplay = `Author-${post.author_id.substring(0, 8)}`
    
    // Extract tag names from nested relations (using unknown cast for complex types)
    const postTags = post.post_tags as unknown as Array<{ tag: { id: string; name: string } | null }> | null
    const tagNames = postTags
      ?.map((pt) => pt.tag?.name)
      .filter((name): name is string => Boolean(name)) || []

    return {
      id: post.id,
      title: post.title,
      slug: post.slug,
      content: post.content,
      published_at: post.published_at,
      author_id: post.author_id,
      author: { email: authorDisplay },
      tags: tagNames,
    }
  })

  return (
    <div className="mx-auto max-w-4xl px-4 py-16">
      <div className="mb-12">
        <h1 className="text-4xl font-bold tracking-tight text-gray-900">
          Latest Posts
        </h1>
        <p className="mt-2 text-lg text-gray-600">
          Discover stories, thinking, and expertise from writers on any topic.
        </p>
      </div>

      {/* Posts List */}
      {transformedPosts.length === 0 ? (
        <div className="rounded-lg border border-gray-200 bg-gray-50 p-12 text-center">
          <p className="text-gray-600">
            No posts published yet. Be the first to{' '}
            <Link href="/posts/new" className="font-medium text-gray-900 underline">
              write a post
            </Link>
            !
          </p>
        </div>
      ) : (
        <div className="space-y-8">
          {transformedPosts.map((post) => (
            <PostCard key={post.id} post={post} />
          ))}
        </div>
      )}

      {/* Pagination Controls */}
      {totalPages > 1 && (
        <div className="mt-12 flex items-center justify-between border-t border-gray-200 pt-8">
          <div className="flex flex-1 justify-start">
            {hasPrevious ? (
              <Link
                href={`/?page=${page - 1}`}
                className="inline-flex items-center rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                ← Previous
              </Link>
            ) : (
              <span className="inline-flex items-center rounded-md border border-gray-200 bg-gray-100 px-4 py-2 text-sm font-medium text-gray-400">
                ← Previous
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <span className="text-sm text-gray-600">
              Page {page} of {totalPages}
            </span>
          </div>

          <div className="flex flex-1 justify-end">
            {hasNext ? (
              <Link
                href={`/?page=${page + 1}`}
                className="inline-flex items-center rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                Next →
              </Link>
            ) : (
              <span className="inline-flex items-center rounded-md border border-gray-200 bg-gray-100 px-4 py-2 text-sm font-medium text-gray-400">
                Next →
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
