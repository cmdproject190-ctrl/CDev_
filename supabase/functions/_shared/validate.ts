import { HttpError } from './http.ts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function str(body: Record<string, unknown>, key: string, opts: { min?: number; max: number; optional?: boolean }) {
  const v = body[key];
  if (v === undefined || v === null || v === '') {
    if (opts.optional) return undefined;
    throw new HttpError(400, `${key} is required`);
  }
  if (typeof v !== 'string') throw new HttpError(400, `${key} must be a string`);
  const t = v.trim();
  if (t.length < (opts.min ?? 1) || t.length > opts.max) {
    throw new HttpError(400, `${key} must be ${opts.min ?? 1}-${opts.max} characters`);
  }
  return t;
}

export function uuid(body: Record<string, unknown>, key: string): string {
  const v = body[key];
  if (typeof v !== 'string' || !UUID.test(v)) throw new HttpError(400, `${key} must be a UUID`);
  return v;
}

export function email(body: Record<string, unknown>, key = 'email'): string {
  const v = str(body, key, { max: 254 })!.toLowerCase();
  if (!EMAIL.test(v)) throw new HttpError(400, 'invalid email');
  return v;
}

export function password(body: Record<string, unknown>, key = 'password'): string {
  const v = body[key];
  if (typeof v !== 'string' || v.length < 8 || v.length > 72) {
    throw new HttpError(400, 'password must be 8-72 characters');
  }
  if (!/[A-Za-z]/.test(v) || !/[0-9]/.test(v)) {
    throw new HttpError(400, 'password must contain letters and numbers');
  }
  return v;
}

export function role(body: Record<string, unknown>, key = 'role', optional = false): 'admin' | 'staff' | undefined {
  const v = body[key];
  if (v === undefined && optional) return undefined;
  if (v !== 'admin' && v !== 'staff') throw new HttpError(400, 'role must be admin or staff');
  return v;
}

export function bool(body: Record<string, unknown>, key: string): boolean {
  const v = body[key];
  if (typeof v !== 'boolean') throw new HttpError(400, `${key} must be true or false`);
  return v;
}
