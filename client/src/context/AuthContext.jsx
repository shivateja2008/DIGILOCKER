import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { supabase, isSupabaseConfigured, signOutSupabase } from '../utils/supabaseClient';
import { api } from '../utils/api';

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [token, setToken] = useState(localStorage.getItem('sdl_token') || null);
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem('sdl_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [isLoading, setIsLoading] = useState(true);

  // Sync Supabase session with backend or fallback directly to Supabase session
  const syncSupabaseSession = useCallback(async (session) => {
    if (!session || !session.user) return;
    const authUser = session.user;
    const defaultUser = {
      id: authUser.id,
      supabaseId: authUser.id,
      email: authUser.email,
      name: authUser.user_metadata?.full_name || authUser.user_metadata?.name || authUser.email?.split('@')[0] || 'Student',
      avatar: authUser.user_metadata?.avatar_url || authUser.user_metadata?.picture || '',
      plan: 'free',
      createdAt: authUser.created_at || new Date().toISOString(),
      lastLoginAt: authUser.last_sign_in_at || new Date().toISOString(),
      settings: {
        theme: 'system',
        language: 'en',
        vaultAutoLockMinutes: 10,
        expiryAlertNotifications: true
      }
    };

    // GitHub Pages has no backend API; avoid sending POST requests that return 405
    const isStaticHost = typeof window !== 'undefined' && window.location.hostname.endsWith('github.io');

    if (!isStaticHost) {
      try {
        const res = await api.post('/api/google-auth', {
          email: authUser.email,
          name: authUser.user_metadata?.full_name || authUser.user_metadata?.name || authUser.email?.split('@')[0],
          avatar: authUser.user_metadata?.avatar_url || authUser.user_metadata?.picture || '',
          supabaseId: authUser.id
        });

        if (res && res.success && res.token && res.user) {
          setToken(res.token);
          setUser(res.user);
          localStorage.setItem('sdl_token', res.token);
          localStorage.setItem('sdl_user', JSON.stringify(res.user));
          return;
        }
      } catch (err) {
        console.warn('[Supabase Auth Sync Warning]: Backend sync skipped or unavailable:', err.message || err);
      }
    }

    // Direct Supabase session fallback (used on GitHub Pages static deployment or when backend is offline)
    const sessionToken = session.access_token;
    setToken(sessionToken);
    setUser(prev => (prev && prev.email === authUser.email ? { ...defaultUser, ...prev } : defaultUser));
    localStorage.setItem('sdl_token', sessionToken);
    localStorage.setItem('sdl_user', JSON.stringify(defaultUser));
  }, []);

  // Supabase Auth State Listener
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setIsLoading(false);
      return;
    }

    let isMounted = true;

    // Check existing Supabase session (e.g. from OAuth redirect callback or page refresh)
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!isMounted) return;
      if (session) {
        const storedUser = localStorage.getItem('sdl_user');
        let parsed = null;
        try {
          parsed = storedUser ? JSON.parse(storedUser) : null;
        } catch {
          parsed = null;
        }

        if (!token || !parsed || parsed.email !== session.user?.email) {
          syncSupabaseSession(session);
        }
      }
      setIsLoading(false);
    }).catch((err) => {
      console.warn('[Supabase] getSession warning:', err?.message || err);
      if (isMounted) setIsLoading(false);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (!isMounted) return;

      if (event === 'SIGNED_IN' && session) {
        await syncSupabaseSession(session);
      } else if (event === 'SIGNED_OUT') {
        setToken(null);
        setUser(null);
        localStorage.removeItem('sdl_token');
        localStorage.removeItem('sdl_user');
        sessionStorage.removeItem('sdl_vault_token');
      }
    });

    return () => {
      isMounted = false;
      subscription?.unsubscribe();
    };
  }, [syncSupabaseSession, token]);

  useEffect(() => {
    if (token) {
      localStorage.setItem('sdl_token', token);
    } else {
      localStorage.removeItem('sdl_token');
    }
  }, [token]);

  useEffect(() => {
    if (user) {
      localStorage.setItem('sdl_user', JSON.stringify(user));
    } else {
      localStorage.removeItem('sdl_user');
    }
    setIsLoading(false);
  }, [user]);

  const login = (newToken, newUser) => {
    setToken(newToken);
    setUser(newUser);
  };

  const logout = async () => {
    setToken(null);
    setUser(null);
    localStorage.removeItem('sdl_token');
    localStorage.removeItem('sdl_user');
    sessionStorage.removeItem('sdl_vault_token');
    await signOutSupabase();
  };

  const updateUser = (updatedFields) => {
    setUser(prev => ({ ...prev, ...updatedFields }));
  };

  return (
    <AuthContext.Provider
      value={{
        token,
        user,
        isAuthenticated: !!token && !!user,
        isLoading,
        login,
        logout,
        updateUser
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
