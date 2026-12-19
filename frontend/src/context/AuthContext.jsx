import { createContext, useCallback, useEffect, useMemo, useState } from 'react';
import {
  registerUnauthorizedHandler,
  TOKEN_STORAGE_KEY,
  USER_STORAGE_KEY,
} from '../services/api';
import {
  fetchCurrentUser,
  loginUser,
  logoutUser,
  registerStudent,
  updateProfile,
} from '../services/authService';
import { getRoleHomePath } from '../utils/formatters';

export const AuthContext = createContext(null);

function readStoredUser() {
  try {
    const raw = localStorage.getItem(USER_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_STORAGE_KEY));
  const [user, setUser] = useState(() => readStoredUser());
  const [isLoading, setIsLoading] = useState(() => Boolean(localStorage.getItem(TOKEN_STORAGE_KEY)));
  const [sessionMessage, setSessionMessage] = useState('');

  const clearSession = useCallback((message = '') => {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    localStorage.removeItem(USER_STORAGE_KEY);
    setToken(null);
    setUser(null);
    if (message) {
      setSessionMessage(message);
    }
  }, []);

  const persistSession = useCallback((nextToken, nextUser) => {
    localStorage.setItem(TOKEN_STORAGE_KEY, nextToken);
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(nextUser));
    setToken(nextToken);
    setUser(nextUser);
    setSessionMessage('');
  }, []);

  useEffect(() => {
    registerUnauthorizedHandler((reason) => {
      clearSession(reason || 'Your session has expired. Please log in again.');
    });
    return () => registerUnauthorizedHandler(null);
  }, [clearSession]);

  useEffect(() => {
    let active = true;
    async function hydrateSession() {
      const storedToken = localStorage.getItem(TOKEN_STORAGE_KEY);
      if (!storedToken) {
        if (active) setIsLoading(false);
        return;
      }
      try {
        const freshUser = await fetchCurrentUser();
        if (active) {
          localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(freshUser));
          setUser(freshUser);
          setToken(storedToken);
        }
      } catch (err) {
        if (active) {
          const status = err?.response?.status;
          if (status === 401 || status === 403) {
            clearSession('Your session has expired or is no longer valid. Please log in again.');
          }
        }
      } finally {
        if (active) setIsLoading(false);
      }
    }

    hydrateSession();
    return () => {
      active = false;
    };
  }, [clearSession]);

  const login = useCallback(
    async (credentials) => {
      const data = await loginUser(credentials);
      persistSession(data.access_token, data.user);
      return data.user;
    },
    [persistSession]
  );

  const register = useCallback(
    async (payload) => {
      const data = await registerStudent(payload);
      persistSession(data.access_token, data.user);
      return data.user;
    },
    [persistSession]
  );

  const logout = useCallback(async () => {
    try {
      if (localStorage.getItem(TOKEN_STORAGE_KEY)) {
        await logoutUser();
      }
    } catch {
      // Clear local session even if server token already expired
    } finally {
      clearSession('');
    }
  }, [clearSession]);

  const refreshUser = useCallback(async () => {
    const freshUser = await fetchCurrentUser();
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(freshUser));
    setUser(freshUser);
    return freshUser;
  }, []);

  const updateUserProfile = useCallback(async (payload) => {
    const updatedUser = await updateProfile(payload);
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(updatedUser));
    setUser(updatedUser);
    return updatedUser;
  }, []);

  const clearSessionMessage = useCallback(() => {
    setSessionMessage('');
  }, []);

  const value = useMemo(
    () => ({
      user,
      token,
      isAuthenticated: Boolean(token && user),
      isLoading,
      sessionMessage,
      clearSessionMessage,
      login,
      register,
      logout,
      refreshUser,
      updateUserProfile,
      getRoleHomePath,
    }),
    [
      user,
      token,
      isLoading,
      sessionMessage,
      clearSessionMessage,
      login,
      register,
      logout,
      refreshUser,
      updateUserProfile,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
