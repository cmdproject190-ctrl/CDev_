// ทดสอบ backend บน Supabase จริงด้วยบัญชีทดสอบ (Phase 10)
// ใช้: node --env-file=.env scripts/verify-backend.mjs
// สคริปต์จะสร้างเคสทดสอบที่ขึ้นต้นด้วย "[TEST]" และให้ Admin ลบทิ้งตอนจบ
import { createClient } from '@supabase/supabase-js';
import assert from 'node:assert/strict';

const url = process.env.VITE_SUPABASE_URL;
const anonKey = process.env.VITE_SUPABASE_ANON_KEY;
if (!url || !anonKey) throw new Error('set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY');

const client = () => createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });

async function login(prefix) {
  const c = client();
  const { data, error } = await c.auth.signInWithPassword({
    email: process.env[`${prefix}_EMAIL`],
    password: process.env[`${prefix}_PASSWORD`],
  });
  if (error) throw new Error(`${prefix} login failed: ${error.message}`);
  return { c, id: data.user.id };
}

const results = [];
async function step(name, fn) {
  try {
    await fn();
    results.push(['PASS', name]);
    console.log(`✔ ${name}`);
  } catch (e) {
    results.push(['FAIL', name]);
    console.log(`✖ ${name}\n    ${e.message}`);
  }
}

const ids = (rows) => rows.map((r) => r.id).sort().join();
const created = [];
let admin, s1, s2, catId;

await step('1-2. Admin and staff log in', async () => {
  admin = await login('TEST_ADMIN');
  s1 = await login('TEST_STAFF1');
  s2 = await login('TEST_STAFF2');
  const { data } = await admin.c.from('profiles').select('role').eq('id', admin.id).single();
  assert.equal(data.role, 'admin');
});
if (!admin || !s1 || !s2) process.exit(1);

catId = (await s1.c.from('case_categories').select('id').eq('is_active', true).limit(1).single()).data?.id;

await step('15. anonymous caller gets no data', async () => {
  const { data, error } = await client().from('cases').select('id').limit(1);
  assert.ok(error || data.length === 0, 'anon must not read cases');
});

await step('4-5. Admin and staff add cases; DB assigns case number', async () => {
  for (const u of [admin, s1]) {
    const { data, error } = await u.c.from('cases')
      .insert({ title: '[TEST] เพิ่มเคส', category_id: catId, reporter_name: 'ผู้ทดสอบ' })
      .select().single();
    if (error) throw error;
    assert.match(data.case_number, /^[A-Z]{2,10}-\d{4}-\d{5}$/);
    assert.equal(data.created_by, u.id);
    created.push(data.id);
  }
});

await step('3. all accounts see the same cases', async () => {
  const sets = await Promise.all([admin, s1, s2].map(async (u) =>
    ids((await u.c.from('cases').select('id').like('title', '[TEST]%')).data)));
  assert.equal(new Set(sets).size, 1);
});

await step('6-7. staff edits another member\'s case; others see it', async () => {
  const { error } = await s2.c.from('cases').update({ title: '[TEST] แก้โดย staff2' }).eq('id', created[0]);
  if (error) throw error;
  const { data } = await s1.c.from('cases').select('title, updated_by').eq('id', created[0]).single();
  assert.equal(data.title, '[TEST] แก้โดย staff2');
  assert.equal(data.updated_by, s2.id);
});

await step('12. status change is recorded in history', async () => {
  const { error } = await s1.c.rpc('change_case_status', { p_case_id: created[0], p_status: 'in_progress', p_note: 'ทดสอบ' });
  if (error) throw error;
  const { data } = await admin.c.from('case_history').select('action, changed_by, note')
    .eq('case_id', created[0]).eq('action', 'status_changed');
  assert.equal(data.length, 1);
  assert.equal(data[0].changed_by, s1.id);
});

await step('8. staff cannot delete a case', async () => {
  await s1.c.from('cases').delete().eq('id', created[0]);
  const { data } = await admin.c.from('cases').select('id').eq('id', created[0]);
  assert.equal(data.length, 1);
});

await step('10. staff cannot change own role', async () => {
  await s1.c.from('profiles').update({ role: 'admin' }).eq('id', s1.id);
  const { data } = await admin.c.from('profiles').select('role').eq('id', s1.id).single();
  assert.equal(data.role, 'staff');
});

await step('16. 30 concurrent inserts from 3 accounts get unique case numbers', async () => {
  const users = [admin, s1, s2];
  const res = await Promise.all(Array.from({ length: 30 }, (_, i) =>
    users[i % 3].c.from('cases')
      .insert({ title: `[TEST] พร้อมกัน ${i}`, category_id: catId, reporter_name: 'ผู้ทดสอบ' })
      .select('id, case_number').single()));
  const errors = res.filter((r) => r.error);
  assert.equal(errors.length, 0, errors[0]?.error?.message);
  res.forEach((r) => created.push(r.data.id));
  assert.equal(new Set(res.map((r) => r.data.case_number)).size, 30);
});

await step('13. attachment upload and signed URL', async () => {
  const { data: k } = await s1.c.from('cases').select('case_number').eq('id', created[1]).single();
  const path = `${k.case_number}/${crypto.randomUUID()}-test.txt`;
  const up = await s1.c.storage.from('case-attachments').upload(path, new Blob(['hello'], { type: 'text/plain' }), { contentType: 'text/plain' });
  if (up.error) throw up.error;
  const row = await s1.c.from('case_attachments').insert({ case_id: created[1], file_name: 'test.txt', file_path: path, file_type: 'text/plain', file_size: 5 });
  if (row.error) throw row.error;
  const signed = await s2.c.storage.from('case-attachments').createSignedUrl(path, 60);
  if (signed.error) throw signed.error;
  assert.equal(await (await fetch(signed.data.signedUrl)).text(), 'hello');
  const anon = await client().storage.from('case-attachments').createSignedUrl(path, 60);
  assert.ok(anon.error, 'anon must not get a signed URL');
});

await step('11. admin-users function: staff rejected, admin can list', async () => {
  const denied = await s1.c.functions.invoke('admin-users', { body: { action: 'list' } });
  assert.ok(denied.error, 'staff must be rejected');
  const { data, error } = await admin.c.functions.invoke('admin-users', { body: { action: 'list' } });
  if (error) throw error;
  assert.ok(data.users.length >= 3);
});

await step('9. admin deletes cases via delete-case (cleanup)', async () => {
  for (const id of created) {
    const { data, error } = await admin.c.functions.invoke('delete-case', { body: { case_id: id } });
    if (error) throw error;
    assert.deepEqual(data.files_failed, []);
  }
  const { data } = await admin.c.from('cases').select('id').in('id', created);
  assert.equal(data.length, 0);
});

const failed = results.filter((r) => r[0] === 'FAIL').length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
