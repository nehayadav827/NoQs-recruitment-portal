import type { ApiError } from '../types/api';

export function formatErrorMessage(err: unknown, fallback = 'Something went wrong'): string {
  if (typeof err === 'object' && err !== null) {
    const apiErr = err as Partial<ApiError> & {
      detail?: string;
      details?: { field: string; message: string }[];
    };
    const fieldErrors =
      apiErr.errors && apiErr.errors.length > 0 ? apiErr.errors : apiErr.details;
    if (fieldErrors && fieldErrors.length > 0) {
      return fieldErrors.map((e) => `${e.field}: ${e.message}`).join(', ');
    }
    if (apiErr.detail) return apiErr.detail;
    if (apiErr.title) return apiErr.title;
    if (apiErr.message) return apiErr.message;
  }
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

export function formatDate(isoDate: string): string {
  if (!isoDate) return '—';
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

export function formatDateTime(isoDate: string): string {
  if (!isoDate) return '—';
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatTime(isoDate: string): string {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}

export function formatJobType(type: string): string {
  return type === 'FULL_TIME' ? 'Full-Time' : 'Internship';
}

export function isWithin24Hours(isoDate: string): boolean {
  const diff = new Date(isoDate).getTime() - Date.now();
  return diff < 24 * 3600_000;
}

export function sanitizePhoneInput(raw: string): string {
  const cleaned = raw.replace(/[^0-9+()\-\s]/g, '');
  const trimmed = cleaned.trimStart();
  const hasPlus = trimmed.startsWith('+');
  const isIndiaCode = trimmed.startsWith('+91');
  const maxDigits = isIndiaCode ? 12 : hasPlus ? 13 : 10;
  let digitCount = 0;
  let result = '';
  for (const ch of cleaned) {
    if (ch === '+' && result.length > 0) continue;
    if (ch >= '0' && ch <= '9') {
      if (digitCount >= maxDigits) continue;
      digitCount += 1;
    }
    result += ch;
  }
  return result.slice(0, 16);
}

export function isValidPhone(raw: string): boolean {
  const trimmed = raw.trim();
  if (!/^[0-9+()\-\s]+$/.test(trimmed)) return false;
  const digits = trimmed.replace(/\D/g, '');
  if (trimmed.startsWith('+91')) {
    return digits.length === 12;
  }
  if (trimmed.startsWith('+')) {
    return digits.length >= 11 && digits.length <= 13;
  }
  return digits.length === 10;
}
