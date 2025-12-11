/** Authentication server actions */
'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '@/utils/supabase/server'

/**
 * Sign up new user with email and password
 */
export async function signup(formData: FormData) {
  const supabase = await createClient()

  const email = formData.get('email') as string
  const password = formData.get('password') as string
  const confirmPassword = formData.get('confirmPassword') as string

  // Validate passwords match
  if (password !== confirmPassword) {
    return { error: 'Passwords do not match' }
  }

  // Validate password length
  if (password.length < 6) {
    return { error: 'Password must be at least 6 characters' }
  }

  // Sign up with Supabase Auth
  const { error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: `${process.env.NEXT_PUBLIC_SUPABASE_URL || 'http://localhost:3000'}/auth/callback`,
    },
  })

  if (error) {
    console.error('Signup error:', error)
    return { error: error.message }
  }

  // Revalidate and redirect
  revalidatePath('/', 'layout')
  redirect('/')
}

/**
 * Sign in existing user with email and password
 */
export async function login(formData: FormData) {
  const supabase = await createClient()

  const email = formData.get('email') as string
  const password = formData.get('password') as string

  // Sign in with Supabase Auth
  const { error } = await supabase.auth.signInWithPassword({
    email,
    password,
  })

  if (error) {
    console.error('Login error:', error)
    return { error: error.message }
  }

  // Revalidate and redirect
  revalidatePath('/', 'layout')
  redirect('/')
}

/**
 * Sign out current user
 */
export async function logout() {
  const supabase = await createClient()

  const { error } = await supabase.auth.signOut()

  if (error) {
    console.error('Logout error:', error)
    return { error: error.message }
  }

  // Revalidate and redirect
  revalidatePath('/', 'layout')
  redirect('/login')
}
