import { api, USE_GAS } from './client';
import { call, login as gasLogin, logout as gasLogout } from './gasClient';
import {
  normalizeRole,
  type AuthUser,
  type LoginRequest,
  type LoginResponse,
  type RegisterRequest,
  type RegisterResponse,
  type UpdateProfileRequest,
} from '../types/api';

function normalizeUser(user: Omit<AuthUser, 'role'> & { role: string }): AuthUser {
  return { ...user, role: normalizeRole(user.role) };
}

export async function login(payload: LoginRequest): Promise<LoginResponse> {
  if (USE_GAS) {
    const res = await gasLogin(payload.email, payload.password);
    return {
      accessToken: res.token,
      expiresIn: res.expiresIn,
      user: normalizeUser(res.user),
    };
  }
  const res = await api<LoginResponse>('/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return { ...res, user: normalizeUser(res.user) };
}

export async function refresh(): Promise<LoginResponse> {
  if (USE_GAS) {
    throw { status: 401, code: 'UNAUTHENTICATED', message: 'Session expired' };
  }
  const res = await api<LoginResponse>('/auth/refresh', { method: 'POST' });
  return { ...res, user: normalizeUser(res.user) };
}

export function register(payload: RegisterRequest): Promise<RegisterResponse> {
  if (USE_GAS) {
    return call<RegisterResponse>('auth.register', { ...payload });
  }
  return api<RegisterResponse>('/auth/register', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function verifyEmail(token: string): Promise<void> {
  if (USE_GAS) {
    return Promise.resolve();
  }
  return api<void>('/auth/verify-email', {
    method: 'POST',
    body: JSON.stringify({ token }),
  });
}

export function setPassword(token: string, password: string): Promise<void> {
  if (USE_GAS) {
    return call<void>('auth.setPassword', { token, password });
  }
  return api<void>('/auth/set-password', {
    method: 'POST',
    body: JSON.stringify({ token, password }),
  });
}

export function forgotPassword(email: string): Promise<void> {
  if (USE_GAS) {
    return call<void>('auth.forgotPassword', { email });
  }
  return api<void>('/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
}

export async function logout(token: string): Promise<void> {
  if (USE_GAS) {
    await gasLogout();
    return;
  }
  return api<void>('/auth/logout', { method: 'POST' }, token);
}

export async function getMe(token: string): Promise<AuthUser> {
  if (USE_GAS) {
    const user = await call<AuthUser & { role: string }>('auth.me');
    return normalizeUser(user);
  }
  const user = await api<AuthUser & { role: string }>('/auth/me', {}, token);
  return normalizeUser(user);
}

export async function updateMe(payload: UpdateProfileRequest, token: string): Promise<AuthUser> {
  if (USE_GAS) {
    const user = await call<AuthUser & { role: string }>('auth.updateMe', { ...payload });
    return normalizeUser(user);
  }
  const user = await api<AuthUser & { role: string }>(
    '/auth/me',
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    },
    token,
  );
  return normalizeUser(user);
}
