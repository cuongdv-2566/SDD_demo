import Link from 'next/link'

/**
 * PostCard - Display component for post previews
 * Feature: 001-microblog-cms / User Story 1 & 4
 * Used on homepage timeline and tag filter pages
 */

interface PostCardProps {
  post: {
    id: string
    title: string
    content: string
    slug: string
    published_at: string | null
    author: {
      email: string
    }
    tags?: string[]
  }
}

export function PostCard({ post }: PostCardProps) {
  // Generate excerpt (first 150 characters)
  const excerpt =
    post.content.length > 150
      ? `${post.content.substring(0, 150)}...`
      : post.content

  // Format published date
  const publishedDate = post.published_at
    ? new Date(post.published_at).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      })
    : 'Draft'

  return (
    <article className="border-b border-gray-200 py-6 last:border-b-0">
      {/* Title */}
      <h2 className="mb-2 text-2xl font-bold text-gray-900 hover:text-blue-600">
        <Link href={`/posts/${post.slug}`}>{post.title}</Link>
      </h2>

      {/* Metadata */}
      <div className="mb-3 flex items-center space-x-3 text-sm text-gray-600">
        <span>By {post.author.email}</span>
        <span>•</span>
        <time dateTime={post.published_at || undefined}>{publishedDate}</time>
      </div>

      {/* Excerpt */}
      <p className="mb-3 text-gray-700">{excerpt}</p>

      {/* Tags */}
      {post.tags && post.tags.length > 0 && (
        <div className="mb-3 flex flex-wrap gap-2">
          {post.tags.map((tag) => (
            <Link
              key={tag}
              href={`/tags/${tag.toLowerCase().replace(/\s+/g, '-')}`}
              className="rounded-full bg-gray-100 px-3 py-1 text-xs font-medium text-gray-700 hover:bg-gray-200"
            >
              {tag}
            </Link>
          ))}
        </div>
      )}

      {/* Read more link */}
      <Link
        href={`/posts/${post.slug}`}
        className="text-sm font-medium text-blue-600 hover:text-blue-800"
      >
        Read more →
      </Link>
    </article>
  )
}
