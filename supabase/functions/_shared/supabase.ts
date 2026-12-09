import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { HttpError } from './http.ts';

const url = Deno.env.get('SUPABASE_URL')!;
const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

/** Client acting as the caller: RLS applies and audit triggers see auth.uid(). */
export function userClient(req: Request): SupabaseClient {
  const authorization = req.headers.get('Authorization');
  if (!authorization?.startsWith('Bearer ')) throw new HttpError(401, 'missing bearer token');
  return createClient(url, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** Service-role client: bypasses RLS. Server-side only, never sent to the browser. */
export function adminClient(): SupabaseClient {
  return createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
}

export interface Caller {
  id: string;
  email: string;
  role: 'admin' | 'staff';
  client: SupabaseClient;
}

/** Verifies the JWT and loads the caller's role from the database (never from the request body). */
export async function requireAdmin(req: Request): Promise<Caller> {
  const client = userClient(req);
  const { data: userData, error: userErr } = await client.auth.getUser();
  if (userErr || !userData.user) throw new HttpError(401, 'invalid or expired session');

  const { data: profile, error } = await adminClient()
    .from('profiles')
    .select('id, email, role, is_active')
    .eq('id', userData.user.id)
    .maybeSingle();
  if (error) throw error;
  if (!profile || !profile.is_active) throw new HttpError(403, 'account is not active');
  if (profile.role !== 'admin') throw new HttpError(403, 'admin only');
  return { id: profile.id, email: profile.email, role: profile.role, client };
}
