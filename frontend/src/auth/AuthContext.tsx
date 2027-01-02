import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import * as authApi from '../api/auth';
import { USE_GAS, USE_MOCKS, registerTokenRefresher } from '../api/client';
import { getToken as getGasToken, setToken as setGasToken } from '../api/gasClient';
import type { AuthUser, LoginRequest, RegisterRequest, Role, UpdateProfileRequest } from '../types/api';

const AUTH_STORAGE_KEY = 'hireflow_auth';

interface StoredAuth {
  accessToken: string;
  user: AuthUser;
}

interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (payload: LoginRequest) => Promise<AuthUser>;
  register: (payload: RegisterRequest) => Promise<void>;
  updateProfile: (payload: UpdateProfileRequest) => Promise<AuthUser>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function roleHomePath(role: Role): string {
  if (role === 'HR') return '/hr';
  if (role === 'INT') return '/interviewer';
  return '/candidate';
}

export function roleLabel(role: Role): string {
  if (role === 'HR') return 'HR / Admin';
  if (role === 'INT') return 'Interviewer';
  return 'Candidate';
}

function readStoredMockAuth(): StoredAuth | null {
  if (!USE_MOCKS) return null;
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredAuth;
    if (!parsed?.accessToken || !parsed?.user?.role) return null;
    return parsed;
  } catch {
    return null;
  }
}

async function resolveFullUser(accessToken: string, fallback: AuthUser): Promise<AuthUser> {
  try {
    return await authApi.getMe(accessToken);
  } catch {
    return fallback;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const initial = useMemo(() => readStoredMockAuth(), []);
  const initialGasToken = useMemo(() => (USE_GAS ? getGasToken() : null), []);
  const [token, setToken] = useState<string | null>(
    USE_GAS ? initialGasToken : (initial?.accessToken ?? null),
  );
  const [user, setUser] = useState<AuthUser | null>(USE_GAS ? null : (initial?.user ?? null));
  const [isLoading, setIsLoading] = useState<boolean>(
    USE_GAS ? Boolean(initialGasToken) : USE_MOCKS ? Boolean(initial?.accessToken) : true,
  );

  useEffect(() => {
    if (USE_GAS) {
      registerTokenRefresher(null);
      const onUnauthorized = () => {
        setGasToken(null);
        setToken(null);
        setUser(null);
      };
      window.addEventListener('hf-unauthorized', onUnauthorized);
      return () => window.removeEventListener('hf-unauthorized', onUnauthorized);
    }

    if (USE_MOCKS) {
      registerTokenRefresher(null);
      return;
    }

    registerTokenRefresher(async () => {
      try {
        const refreshed = await authApi.refresh();
        const fullUser = await resolveFullUser(refreshed.accessToken, refreshed.user);
        setToken(refreshed.accessToken);
        setUser(fullUser);
        return refreshed.accessToken;
      } catch {
        setToken(null);
        setUser(null);
        return null;
      }
    });

    return () => registerTokenRefresher(null);
  }, []);

  useEffect(() => {
    let active = true;

    if (USE_GAS) {
      const existingToken = getGasToken();
      if (!existingToken) {
        setIsLoading(false);
        return;
      }
      authApi
        .getMe(existingToken)
        .then((freshUser) => {
          if (!active) return;
          setToken(existingToken);
          setUser(freshUser);
        })
        .catch(() => {
          if (!active) return;
          setGasToken(null);
          setToken(null);
          setUser(null);
        })
        .finally(() => {
          if (active) setIsLoading(false);
        });
      return () => {
        active = false;
      };
    }

    if (USE_MOCKS) {
      if (!token) {
        setIsLoading(false);
        return;
      }
      authApi
        .getMe(token)
        .then((freshUser) => {
          if (!active) return;
          setUser(freshUser);
          localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify({ accessToken: token, user: freshUser }));
        })
        .catch(() => {
          if (!active) return;
          setToken(null);
          setUser(null);
          localStorage.removeItem(AUTH_STORAGE_KEY);
        })
        .finally(() => {
          if (active) setIsLoading(false);
        });
      return () => {
        active = false;
      };
    }

    authApi
      .refresh()
      .then(async (res) => {
        if (!active) return;
        const fullUser = await resolveFullUser(res.accessToken, res.user);
        if (!active) return;
        setToken(res.accessToken);
        setUser(fullUser);
      })
      .catch(() => {
        if (!active) return;
        setToken(null);
        setUser(null);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(async (payload: LoginRequest) => {
    const res = await authApi.login(payload);
    const fullUser = USE_MOCKS ? res.user : await resolveFullUser(res.accessToken, res.user);
    if (USE_MOCKS) {
      localStorage.setItem(
        AUTH_STORAGE_KEY,
        JSON.stringify({ accessToken: res.accessToken, user: fullUser }),
      );
    }
    setToken(res.accessToken);
    setUser(fullUser);
    return fullUser;
  }, []);

  const register = useCallback(async (payload: RegisterRequest) => {
    await authApi.register(payload);
  }, []);

  const updateProfile = useCallback(
    async (payload: UpdateProfileRequest) => {
      if (!token) throw new Error('Not authenticated');
      const updated = await authApi.updateMe(payload, token);
      setUser(updated);
      if (USE_MOCKS) {
        localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify({ accessToken: token, user: updated }));
      }
      return updated;
    },
    [token],
  );

  const logout = useCallback(async () => {
    if (token) {
      await authApi.logout(token).catch(() => undefined);
    }
    if (USE_GAS) {
      setGasToken(null);
    }
    localStorage.removeItem(AUTH_STORAGE_KEY);
    setToken(null);
    setUser(null);
  }, [token]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      token,
      isLoading,
      isAuthenticated: Boolean(token && user),
      login,
      register,
      updateProfile,
      logout,
    }),
    [user, token, isLoading, login, register, updateProfile, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
