const GAS_URL = ((import.meta.env.VITE_GAS_URL as string | undefined) ?? '').trim();
const TOKEN_KEY = 'hireflow.token';

export const USE_GAS = GAS_URL.length > 0;

export interface GasApiError {
  status: number;
  code: string;
  message: string;
  title?: string;
  details: { field: string; message: string }[];
  errors?: { field: string; message: string }[];
}

type Envelope<T> =
  | { ok: true; data: T }
  | { ok: false; error: { status: number; code: string; message: string; details?: { field: string; message: string }[] } };

let token: string | null = typeof sessionStorage !== 'undefined' ? sessionStorage.getItem(TOKEN_KEY) : null;

export function getToken(): string | null {
  return token;
}

export function setToken(value: string | null): void {
  token = value;
  if (typeof sessionStorage === 'undefined') return;
  if (value) sessionStorage.setItem(TOKEN_KEY, value);
  else sessionStorage.removeItem(TOKEN_KEY);
}

export function isSignedIn(): boolean {
  return token !== null;
}

export async function call<T = unknown>(action: string, data: Record<string, unknown> = {}): Promise<T> {
  if (!USE_GAS) {
    throw { status: 0, code: 'NOT_CONFIGURED', message: 'VITE_GAS_URL is not set', details: [] } as GasApiError;
  }

  let res: Response;
  try {
    res = await fetch(GAS_URL, {
      method: 'POST',
      body: JSON.stringify({ action, token, data }),
    });
  } catch {
    throw { status: 0, code: 'NETWORK', message: 'Cannot reach the server', details: [] } as GasApiError;
  }

  let body: Envelope<T>;
  try {
    body = (await res.json()) as Envelope<T>;
  } catch {
    throw { status: res.status || 500, code: 'INVALID_RESPONSE', message: 'Invalid response from server', details: [] } as GasApiError;
  }

  if (body.ok) return body.data;

  const details = body.error.details ?? [];
  const normalized: GasApiError = {
    status: body.error.status,
    code: body.error.code,
    message: body.error.message,
    title: body.error.message,
    details,
    errors: details,
  };

  if (normalized.status === 401 && token && action !== 'auth.login') {
    setToken(null);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('hf-unauthorized'));
    }
  }

  throw normalized;
}

export interface GasLoginResult {
  token: string;
  expiresIn: number;
  user: { id: string; name: string; role: 'ADMIN' | 'INTERVIEWER' | 'CANDIDATE' };
}

export async function login(email: string, password: string): Promise<GasLoginResult> {
  const result = await call<GasLoginResult>('auth.login', { email, password });
  setToken(result.token);
  return result;
}

export async function logout(): Promise<void> {
  try {
    await call('auth.logout');
  } finally {
    setToken(null);
  }
}

export function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}
