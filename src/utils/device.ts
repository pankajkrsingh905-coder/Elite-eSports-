import type { Timestamp } from 'firebase/firestore';

const DEVICE_STORAGE_KEY = 'elite_esports_device_id';

/**
 * Generates or retrieves the persistent unique device identifier stored on this device.
 * Used to enforce the "One Device, One Account" policy.
 */
export function getOrCreateDeviceId(): string {
  try {
    const existing = localStorage.getItem(DEVICE_STORAGE_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,64}$/.test(existing)) {
      return existing;
    }
    const randomPart =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID().replace(/-/g, '')
        : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
    const newId = `dev_${randomPart}`.slice(0, 48);
    localStorage.setItem(DEVICE_STORAGE_KEY, newId);
    return newId;
  } catch {
    return `dev_${Date.now().toString(36)}`;
  }
}

export function generateId(prefix = 'id'): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 12)
      : Math.random().toString(36).slice(2, 12);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function generateReferralCode(uid: string): string {
  const clean = uid.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 4);
  const rand = Math.random().toString(36).replace(/[^a-z0-9]/g, '').toUpperCase().slice(0, 4);
  return `EE${clean}${rand}`.slice(0, 10);
}

export function getCurrentWeekKey(date = new Date()): string {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function formatCoins(amount: number | undefined | null): string {
  const val = Number(amount || 0);
  return `₹${val.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

export function formatDateTime(ts?: Timestamp | Date | null): string {
  if (!ts) return '—';
  const date = ts instanceof Date ? ts : ts.toDate();
  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

export function formatDateOnly(ts?: Timestamp | Date | null): string {
  if (!ts) return '—';
  const date = ts instanceof Date ? ts : ts.toDate();
  return date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function sanitizeUtr(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
}
