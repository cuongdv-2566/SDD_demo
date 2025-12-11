/** Tags listing page - Display all tags with post counts */

import Link from 'next/link'
import { createClient } from '@/utils/supabase/server'

export default async function TagsPage() {
  const supabase = await createClient()

  // Fetch all tags with their post counts
  // Join with post_tags to count posts, and only count published posts
  const { data: tags, error } = await supabase
    .from('tags')
    .select(`
      id,
      name,
      slug,
      post_tags!inner (
        post_id,
        posts!inner (
          status
        )
      )
    `)
    .eq('post_tags.posts.status', 'published')

  if (error) {
    console.error('Failed to fetch tags:', error)
    return (
      <div className="mx-auto max-w-4xl px-4 py-16">
        <p className="text-red-600">Failed to load tags. Please try again later.</p>
      </div>
    )
  }

  // Aggregate post counts per tag
  const tagCounts = new Map<string, { id: string; name: string; slug: string; count: number }>()
  
  if (tags) {
    for (const tag of tags) {
      const tagData = tagCounts.get(tag.id) || {
        id: tag.id,
        name: tag.name,
        slug: tag.slug,
        count: 0,
      }
      tagData.count += 1
      tagCounts.set(tag.id, tagData)
    }
  }

  // Convert to array and sort by post count (descending)
  const sortedTags = Array.from(tagCounts.values()).sort((a, b) => b.count - a.count)

  return (
    <div className="mx-auto max-w-4xl px-4 py-16">
      <div className="mb-12">
        <h1 className="text-4xl font-bold tracking-tight text-gray-900">
          All Tags
        </h1>
        <p className="mt-2 text-lg text-gray-600">
          Explore posts by topic
        </p>
      </div>

      {/* Tags Grid */}
      {sortedTags.length === 0 ? (
        <div className="rounded-lg border border-gray-200 bg-gray-50 p-12 text-center">
          <p className="text-gray-600">
            No tags yet. Tags will appear here once posts are published with tags.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {sortedTags.map((tag) => (
            <Link
              key={tag.id}
              href={`/tags/${tag.slug}`}
              className="group rounded-lg border border-gray-200 bg-white p-6 transition-all hover:border-blue-500 hover:shadow-md"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-semibold text-gray-900 group-hover:text-blue-600">
                  {tag.name}
                </h3>
                <span className="rounded-full bg-gray-100 px-3 py-1 text-sm font-medium text-gray-700 group-hover:bg-blue-100 group-hover:text-blue-700">
                  {tag.count} {tag.count === 1 ? 'post' : 'posts'}
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
