import { notFound, redirect } from 'next/navigation'
import { createClient } from '@/utils/supabase/server'
import { EditPostForm } from '@/components/posts/EditPostForm'

/**
 * Edit Post Page - Edit existing posts
 * Feature: 001-microblog-cms / User Story 1
 * Route: /posts/[slug]/edit
 */

interface EditPostPageProps {
  params: Promise<{ slug: string }>
}

export default async function EditPostPage({ params }: EditPostPageProps) {
  const { slug } = await params
  const supabase = await createClient()

  // Check authentication
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError || !user) {
    redirect('/login')
  }

  // Fetch post by slug
  const { data: post, error } = await supabase
    .from('posts')
    .select('*')
    .eq('slug', slug)
    .single()

  if (error || !post) {
    notFound()
  }

  // Verify ownership
  if (post.author_id !== user.id) {
    redirect(`/posts/${slug}`)
  }

  // Fetch tags for this post
  const { data: postTags } = await supabase
    .from('post_tags')
    .select('tag_id, tags:tag_id (name)')
    .eq('post_id', post.id)

  const tags = postTags?.map((pt) => (pt.tags as { name: string }).name) || []

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-gray-900">Edit Post</h1>
        <p className="mt-2 text-gray-600">
          Update your post content. Changes will be saved immediately.
        </p>
        {post.status === 'published' && (
          <p className="mt-2 text-sm text-yellow-600">
            ⚠️ This post is published. Editing will update the live version.
          </p>
        )}
      </div>

      <div className="rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
        <EditPostForm
          post={{
            id: post.id,
            title: post.title,
            content: post.content,
            tags,
          }}
        />
      </div>
    </div>
  )
}
