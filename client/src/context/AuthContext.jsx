import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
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
  const tokenRef = useRef(token);
  tokenRef.current = token;

  // Clear local auth state cleanly
  const clearSession = useCallback(() => {
    setToken(null);
    setUser(null);
    localStorage.removeItem('sdl_token');
    localStorage.removeItem('sdl_user');
    sessionStorage.removeItem('sdl_vault_token');
  }, []);

  // Listen for global 401 invalid/expired token responses
  useEffect(() => {
    const handleUnauthorized = () => {
      clearSession();
    };
    window.addEventListener('sdl:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('sdl:unauthorized', handleUnauthorized);
  }, [clearSession]);

  // Verify existing local token against backend on startup to refresh user data (e.g. hasVaultSetup)
  useEffect(() => {
    let active = true;
    const isStaticHost = typeof window !== 'undefined' && window.location.hostname.endsWith('github.io');

    if (!token || isStaticHost) {
      if (!isSupabaseConfigured || !supabase) {
        setIsLoading(false);
      }
      return;
    }

    api.get('/api/profile')
      .then((res) => {
        if (!active) return;
        if (res && res.success && res.user) {
          setUser(res.user);
          localStorage.setItem('sdl_user', JSON.stringify(res.user));
        }
      })
      .catch((err) => {
        if (!active) return;
        if (err.status === 401) {
          clearSession();
        }
      })
      .finally(() => {
        if (active && (!isSupabaseConfigured || !supabase)) {
          setIsLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, []); // Run once on initial mount

  // Sync Supabase session with backend or fallback directly to Supabase session on static host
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
        console.warn('[Supabase Auth Sync Warning]: Backend sync failed:', err.message || err);
        return;
      }
    }

    // Direct Supabase session fallback (used only on GitHub Pages static deployment)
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
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      if (!isMounted) return;
      if (session) {
        const storedUser = localStorage.getItem('sdl_user');
        let parsed = null;
        try {
          parsed = storedUser ? JSON.parse(storedUser) : null;
        } catch {
          parsed = null;
        }

        if (!tokenRef.current || !parsed || parsed.email !== session.user?.email) {
          await syncSupabaseSession(session);
        }
      }
      if (isMounted) setIsLoading(false);
    }).catch((err) => {
      console.warn('[Supabase] getSession warning:', err?.message || err);
      if (isMounted) setIsLoading(false);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (!isMounted) return;

      if (event === 'SIGNED_IN' && session) {
        await syncSupabaseSession(session);
      } else if (event === 'SIGNED_OUT') {
        clearSession();
      }
    });

    return () => {
      isMounted = false;
      subscription?.unsubscribe();
    };
  }, [syncSupabaseSession, clearSession]);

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
  }, [user]);

  const login = (newToken, newUser) => {
    setToken(newToken);
    setUser(newUser);
    if (newToken) localStorage.setItem('sdl_token', newToken);
    if (newUser) localStorage.setItem('sdl_user', JSON.stringify(newUser));
  };

  const logout = async () => {
    clearSession();
    await signOutSupabase();
  };

  const updateUser = (updatedFields) => {
    setUser(prev => {
      const next = { ...prev, ...updatedFields };
      localStorage.setItem('sdl_user', JSON.stringify(next));
      return next;
    });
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
