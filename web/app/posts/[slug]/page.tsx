import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getApprovedComments } from '@/app/comments/actions'
import { CommentForm } from '@/components/comments/CommentForm'
import { CommentList } from '@/components/comments/CommentList'
import { PostActions } from '@/components/posts/PostActions'
import { createClient } from '@/utils/supabase/server'

/**
 * Post View Page - Display full post content
 * Feature: 001-microblog-cms / User Story 1 & 3
 * Route: /posts/[slug]
 */

interface PostViewPageProps {
  params: Promise<{ slug: string }>
}

export default async function PostViewPage({ params }: PostViewPageProps) {
  const { slug } = await params
  const supabase = await createClient()

  // Get current user (for author actions)
  const {
    data: { user },
  } = await supabase.auth.getUser()

  // Fetch post by slug
  // Note: Author info simplified (auth.users not directly queryable via PostgREST)
  // TODO: Create user_profiles table for public author info (future enhancement)
  const { data: post, error } = await supabase
    .from('posts')
    .select('*')
    .eq('slug', slug)
    .single()

  if (error || !post) {
    notFound()
  }

  // Fetch tags for this post
  const { data: postTags } = await supabase
    .from('post_tags')
    .select('tag_id, tags:tag_id (name, slug)')
    .eq('post_id', post.id)

  const tags =
    postTags?.map((pt) => ({
      name: (pt.tags as { name: string }).name,
      slug: (pt.tags as { slug: string }).slug,
    })) || []

  // Format published date
  const publishedDate = post.published_at
    ? new Date(post.published_at).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      })
    : null

  const isAuthor = user?.id === post.author_id

  // Fetch approved comments for this post (only for published posts)
  let comments: Array<{
    id: string
    commenter_name: string
    comment_text: string
    created_at: string
  }> = []

  if (post.status === 'published') {
    const commentsResult = await getApprovedComments({ post_id: post.id })
    if (commentsResult.success && commentsResult.comments) {
      comments = commentsResult.comments
    }
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <article>
        {/* Post Header */}
        <header className="mb-8">
          <h1 className="mb-4 text-4xl font-bold text-gray-900">
            {post.title}
          </h1>

          {/* Metadata */}
          <div className="flex items-center space-x-4 text-sm text-gray-600">
            <span>
              By Author-{post.author_id.substring(0, 8)}
            </span>
            {publishedDate && (
              <>
                <span>•</span>
                <time dateTime={post.published_at || undefined}>
                  {publishedDate}
                </time>
              </>
            )}
            {post.status === 'draft' && (
              <>
                <span>•</span>
                <span className="rounded-full bg-yellow-100 px-3 py-1 text-xs font-medium text-yellow-800">
                  Draft
                </span>
              </>
            )}
          </div>

          {/* Tags */}
          {tags.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2">
              {tags.map((tag) => (
                <Link
                  key={tag.slug}
                  href={`/tags/${tag.slug}`}
                  className="rounded-full bg-gray-100 px-3 py-1 text-sm font-medium text-gray-700 hover:bg-gray-200"
                >
                  {tag.name}
                </Link>
              ))}
            </div>
          )}

          {/* Author Actions */}
          {isAuthor && (
            <div className="mt-6 space-y-4">
              <Link
                href={`/posts/${slug}/edit`}
                className="inline-block rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
              >
                Edit Post
              </Link>

              <PostActions postId={post.id} status={post.status} />
            </div>
          )}
        </header>

        {/* Post Content */}
        <div className="prose prose-lg max-w-none">
          <div className="whitespace-pre-wrap text-gray-800">{post.content}</div>
        </div>
      </article>

      {/* Comments Section */}
      {post.status === 'published' && (
        <div className="mt-12 border-t border-gray-200 pt-12">
          <div className="space-y-8">
            {/* Display approved comments */}
            <CommentList comments={comments} />

            {/* Comment submission form */}
            <CommentForm postId={post.id} />
          </div>
        </div>
      )}
    </div>
  )
}
