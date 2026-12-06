import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  import.meta.env.VITE_SUPABASE_ANON_KEY;

function isKeyFormatValid(key) {
  if (!key || typeof key !== 'string') return false;
  const trimmed = key.trim();
  if (trimmed.length < 20) return false;
  if (
    trimmed.includes('YOUR_SUPABASE') ||
    trimmed.includes('placeholder') ||
    trimmed.includes('your_supabase')
  ) {
    return false;
  }
  // Check for truncated publishable keys ending with an underscore
  if (trimmed.startsWith('sb_publishable_') && trimmed.endsWith('_')) {
    return false;
  }
  return true;
}

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
  !supabaseUrl.includes('YOUR_SUPABASE') &&
  !supabaseUrl.includes('your_supabase') &&
  supabaseUrl.trim().length > 0 &&
  isKeyFormatValid(supabaseAnonKey)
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
      'Supabase Google Authentication is not configured yet. Please configure a valid VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY / VITE_SUPABASE_ANON_KEY in client/.env (or use Email/Password / OTP login).'
    );
  }

  try {
    const basePath = import.meta.env.BASE_URL || '/';
    const normalizedBase = basePath.endsWith('/') ? basePath : `${basePath}/`;
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}${normalizedBase}`,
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
    if (
      err.message?.toLowerCase().includes('invalid api key') ||
      err.message?.toLowerCase().includes('invalid_api_key')
    ) {
      throw new Error(
        'Invalid Supabase API key. Please check your Supabase Project Settings -> API to copy your complete public anon API key into client/.env.'
      );
    }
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
 * Initiates Supabase email/password sign-in safely.
 * Returns { data, error } or throws user-friendly error without exposing secrets.
 */
export async function signInWithEmailPassword({ email, password }) {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error(
      'Supabase is not configured yet. Please configure VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in client/.env.'
    );
  }

  try {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password
    });

    if (error) {
      throw error;
    }

    return data;
  } catch (err) {
    if (
      err.message?.toLowerCase().includes('invalid api key') ||
      err.message?.toLowerCase().includes('invalid_api_key')
    ) {
      throw new Error('Invalid Supabase API key. Please verify your Supabase API credentials in client/.env.');
    }
    if (err.message?.toLowerCase().includes('invalid login credentials')) {
      throw new Error('Invalid email or password. Please check your credentials and try again.');
    }
    if (err.message?.toLowerCase().includes('email not confirmed')) {
      throw new Error('Please verify your email address before logging in.');
    }
    if (err.message?.toLowerCase().includes('network') || err.message?.toLowerCase().includes('failed to fetch')) {
      throw new Error('Network error connecting to Supabase. Please check your internet connection.');
    }
    throw new Error(err.message || 'Failed to authenticate with Supabase. Please try again.');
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
