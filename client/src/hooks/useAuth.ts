// client/src/hooks/useAuth.ts
import { useState, useCallback, useEffect } from 'react';
import { STORAGE_KEYS } from '../config/constants';

interface AuthState {
  token: string | null;
  isAuthenticated: boolean;
}

function decodeToken(token: string): { exp: number; username: string } | null {
  try {
    const payload = token.split('.')[1];
    return JSON.parse(atob(payload));
  } catch {
    return null;
  }
}

function isTokenValid(token: string): boolean {
  const decoded = decodeToken(token);
  if (!decoded) return false;
  return decoded.exp * 1000 > Date.now();
}

export function useAuth() {
  const [authState, setAuthState] = useState<AuthState>(() => {
    const token = localStorage.getItem(STORAGE_KEYS.token);
    if (token && isTokenValid(token)) {
      return { token, isAuthenticated: true };
    }
    // Clean up invalid token
    if (token) localStorage.removeItem(STORAGE_KEYS.token);
    return { token: null, isAuthenticated: false };
  });

  const login = useCallback(async (username: string, password: string): Promise<{ success: boolean; error?: string }> => {
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });

      if (res.ok) {
        const data = await res.json();
        localStorage.setItem(STORAGE_KEYS.token, data.token);
        setAuthState({ token: data.token, isAuthenticated: true });
        return { success: true };
      }

      const data = await res.json();
      return { success: false, error: data.error || 'Login failed' };
    } catch {
      return { success: false, error: 'Network error' };
    }
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem(STORAGE_KEYS.token);
    setAuthState({ token: null, isAuthenticated: false });
  }, []);

  // Check token expiry on interval
  useEffect(() => {
    const interval = setInterval(() => {
      if (authState.token && !isTokenValid(authState.token)) {
        logout();
      }
    }, 60000); // Check every minute
    return () => clearInterval(interval);
  }, [authState.token, logout]);

  return {
    token: authState.token,
    isAuthenticated: authState.isAuthenticated,
    login,
    logout,
  };
}
