/** Tag detail page - Display posts filtered by tag */

import Link from 'next/link'
import { notFound } from 'next/navigation'
import { PostCard } from '@/components/posts/PostCard'
import { createClient } from '@/utils/supabase/server'

type TagPageProps = {
  params: Promise<{ slug: string }>
}

export default async function TagPage({ params }: TagPageProps) {
  const { slug } = await params
  const supabase = await createClient()

  // Fetch tag by slug
  const { data: tag, error: tagError } = await supabase
    .from('tags')
    .select('id, name, slug')
    .eq('slug', slug)
    .single()

  if (tagError || !tag) {
    notFound()
  }

  // Fetch published posts with this tag
  // Start from posts table (allows direct ordering), filter by tag via junction
  const { data: posts, error: postsError } = await supabase
    .from('posts')
    .select(`
      id,
      title,
      slug,
      content,
      published_at,
      author_id,
      post_tags!inner(
        tag_id,
        tags(id, name)
      )
    `)
    .eq('post_tags.tag_id', tag.id)
    .eq('status', 'published')
    .order('published_at', { ascending: false })

  if (postsError) {
    console.error('Failed to fetch posts for tag:', postsError)
    return (
      <div className="mx-auto max-w-4xl px-4 py-16">
        <p className="text-red-600">Failed to load posts. Please try again later.</p>
      </div>
    )
  }

  // Transform data to match PostCard props
  const transformedPosts = (posts || []).map((post) => {
    const authorDisplay = `Author-${post.author_id.substring(0, 8)}`
    
    // Extract tag names from post_tags array
    const tagNames = Array.isArray(post.post_tags)
      ? post.post_tags
          .map((pt: { tags: { name: string } | null }) => pt.tags?.name)
          .filter((name): name is string => Boolean(name))
      : []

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
      {/* Breadcrumb Navigation */}
      <nav className="mb-8 flex items-center space-x-2 text-sm text-gray-600">
        <Link href="/" className="hover:text-gray-900">
          Home
        </Link>
        <span>→</span>
        <Link href="/tags" className="hover:text-gray-900">
          Tags
        </Link>
        <span>→</span>
        <span className="font-medium text-gray-900">{tag.name}</span>
      </nav>

      {/* Header */}
      <div className="mb-12">
        <h1 className="text-4xl font-bold tracking-tight text-gray-900">
          Posts tagged "{tag.name}"
        </h1>
        <p className="mt-2 text-lg text-gray-600">
          {transformedPosts.length} {transformedPosts.length === 1 ? 'post' : 'posts'} found
        </p>
      </div>

      {/* Posts List */}
      {transformedPosts.length === 0 ? (
        <div className="rounded-lg border border-gray-200 bg-gray-50 p-12 text-center">
          <p className="text-gray-600">
            No published posts with this tag yet.{' '}
            <Link href="/tags" className="font-medium text-gray-900 underline">
              Browse all tags
            </Link>
          </p>
        </div>
      ) : (
        <div className="space-y-8">
          {transformedPosts.map((post) => (
            <PostCard key={post.id} post={post} />
          ))}
        </div>
      )}

      {/* Back to Tags Link */}
      <div className="mt-12 border-t border-gray-200 pt-8">
        <Link
          href="/tags"
          className="inline-flex items-center text-sm font-medium text-blue-600 hover:text-blue-800"
        >
          ← Back to all tags
        </Link>
      </div>
    </div>
  )
}
