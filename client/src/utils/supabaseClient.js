import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  import.meta.env.VITE_SUPABASE_ANON_KEY;

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
  supabaseAnonKey &&
  !supabaseUrl.includes('YOUR_SUPABASE') &&
  !supabaseAnonKey.includes('YOUR_SUPABASE') &&
  supabaseUrl.trim().length > 0 &&
  supabaseAnonKey.trim().length > 0
);

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl.trim(), supabaseAnonKey.trim(), {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      }
    })
  : null;

/**
 * Initiates Supabase Google OAuth sign-in safely.
 * Returns { data, error } or throws user-friendly error without exposing secrets.
 */
export async function signInWithGoogle() {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error(
      'Supabase is not configured yet. Please configure VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in client/.env.'
    );
  }

  try {
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/`,
        queryParams: {
          access_type: 'offline',
          prompt: 'consent'
        }
      }
    });

    if (error) {
      throw error;
    }

    return data;
  } catch (err) {
    // Standardize user-friendly error messages
    if (err.message?.includes('popup') || err.message?.includes('closed')) {
      throw new Error('Google sign-in was cancelled or closed.');
    }
    if (err.message?.includes('network') || err.message?.includes('Failed to fetch')) {
      throw new Error('Network error connecting to Supabase. Please check your internet connection.');
    }
    throw new Error(err.message || 'Failed to authenticate with Google. Please try again.');
  }
}

/**
 * Signs out of Supabase if configured.
 */
export async function signOutSupabase() {
  if (isSupabaseConfigured && supabase) {
    try {
      await supabase.auth.signOut();
    } catch (err) {
      console.warn('[Supabase] Sign-out warning:', err?.message || err);
    }
  }
}
