// Edge Function: admin-users
// จัดการบัญชีผู้ใช้ (Admin เท่านั้น) — งานที่ต้องใช้ service role key จึงต้องอยู่ฝั่ง server
//
// POST body: { action: 'list' | 'create' | 'update' | 'set_active' | 'reset_password', ... }
//   list                                                     -> { users: [...] }
//   create         { email, password, full_name, department?, role? }  -> { user }
//   update         { user_id, full_name?, department?, role? }          -> { user }
//   set_active     { user_id, is_active }                              -> { user }
//   reset_password { user_id, password }                              -> { ok: true }
import { handler, HttpError, json, readJson } from '../_shared/http.ts';
import { adminClient, requireAdmin, type Caller } from '../_shared/supabase.ts';
import * as v from '../_shared/validate.ts';

const BAN_FOREVER = '876000h'; // ~100 ปี

const PROFILE_COLS = 'id, full_name, email, role, department, is_active, created_at, updated_at';

Deno.serve(handler(async (req) => {
  const caller = await requireAdmin(req);
  const body = await readJson(req);

  switch (body.action) {
    case 'list':
      return json(req, { users: await listUsers() });
    case 'create':
      return json(req, { user: await createUser(body) }, 201);
    case 'update':
      return json(req, { user: await updateUser(caller, body) });
    case 'set_active':
      return json(req, { user: await setActive(caller, body) });
    case 'reset_password':
      await resetPassword(body);
      return json(req, { ok: true });
    default:
      throw new HttpError(400, 'unknown action');
  }
}));

async function listUsers() {
  const admin = adminClient();
  const { data: profiles, error } = await admin.from('profiles').select(PROFILE_COLS).order('created_at');
  if (error) throw error;

  const { data: authData, error: authErr } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
  if (authErr) throw authErr;
  const byId = new Map(authData.users.map((u) => [u.id, u]));

  return profiles.map((p) => {
    const u = byId.get(p.id);
    return {
      ...p,
      last_sign_in_at: u?.last_sign_in_at ?? null,
      banned_until: (u as { banned_until?: string } | undefined)?.banned_until ?? null,
    };
  });
}

async function createUser(body: Record<string, unknown>) {
  const email = v.email(body);
  const password = v.password(body);
  const full_name = v.str(body, 'full_name', { max: 120 })!;
  const department = v.str(body, 'department', { max: 120, optional: true }) ?? null;
  const role = v.role(body, 'role', true) ?? 'staff';

  const admin = adminClient();
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    // app_metadata แก้ได้เฉพาะ service role; trigger handle_new_user อ่าน role จากที่นี่
    app_metadata: { role },
    user_metadata: { full_name, department },
  });
  if (error) {
    if (/already (been )?registered|exists/i.test(error.message)) throw new HttpError(409, 'email already registered');
    throw new HttpError(400, error.message);
  }

  const { data: profile, error: pErr } = await admin.from('profiles').select(PROFILE_COLS).eq('id', data.user.id).single();
  if (pErr) {
    // ไม่ควรเกิด (trigger สร้างใน transaction เดียวกัน) แต่ถ้าเกิดให้ลบบัญชีเพื่อไม่ให้ค้าง
    await admin.auth.admin.deleteUser(data.user.id);
    throw pErr;
  }
  return profile;
}

async function updateUser(caller: Caller, body: Record<string, unknown>) {
  const userId = v.uuid(body, 'user_id');
  const patch: Record<string, unknown> = {};
  const full_name = v.str(body, 'full_name', { max: 120, optional: true });
  if (full_name !== undefined) patch.full_name = full_name;
  if ('department' in body) patch.department = v.str(body, 'department', { max: 120, optional: true }) ?? null;
  const role = v.role(body, 'role', true);
  if (role !== undefined) {
    if (userId === caller.id) throw new HttpError(400, 'you cannot change your own role');
    patch.role = role;
  }
  if (Object.keys(patch).length === 0) throw new HttpError(400, 'nothing to update');

  // ใช้ client ของผู้เรียก: RLS ตรวจว่าเป็น Admin และ trigger กันการลด Admin คนสุดท้าย
  const { data, error } = await caller.client.from('profiles').update(patch).eq('id', userId).select(PROFILE_COLS).maybeSingle();
  if (error) throw dbError(error);
  if (!data) throw new HttpError(404, 'user not found');

  if (role !== undefined) {
    const { error: aErr } = await adminClient().auth.admin.updateUserById(userId, { app_metadata: { role } });
    if (aErr) console.error('app_metadata sync failed', userId, aErr.message); // role จริงอยู่ใน profiles
  }
  return data;
}

async function setActive(caller: Caller, body: Record<string, unknown>) {
  const userId = v.uuid(body, 'user_id');
  const isActive = v.bool(body, 'is_active');
  if (userId === caller.id && !isActive) throw new HttpError(400, 'you cannot deactivate your own account');

  const { data, error } = await caller.client
    .from('profiles').update({ is_active: isActive }).eq('id', userId).select(PROFILE_COLS).maybeSingle();
  if (error) throw dbError(error);
  if (!data) throw new HttpError(404, 'user not found');

  // ระงับที่ Auth ด้วย เพื่อไม่ให้ login หรือ refresh token ได้อีก
  // (RLS ปิดการเข้าถึงข้อมูลทันทีอยู่แล้วจาก is_active = false)
  const { error: aErr } = await adminClient().auth.admin.updateUserById(userId, {
    ban_duration: isActive ? 'none' : BAN_FOREVER,
  });
  if (aErr) {
    await caller.client.from('profiles').update({ is_active: !isActive }).eq('id', userId);
    throw new HttpError(502, `auth update failed: ${aErr.message}`);
  }
  return data;
}

async function resetPassword(body: Record<string, unknown>) {
  const userId = v.uuid(body, 'user_id');
  const password = v.password(body);
  const { error } = await adminClient().auth.admin.updateUserById(userId, { password });
  if (error) throw new HttpError(/not found/i.test(error.message) ? 404 : 400, error.message);
}

function dbError(error: { message: string; code?: string }): Error {
  if (/last active admin/.test(error.message)) return new HttpError(409, 'cannot demote or deactivate the last active admin');
  if (error.code === '42501') return new HttpError(403, error.message);
  return new HttpError(400, error.message);
}
