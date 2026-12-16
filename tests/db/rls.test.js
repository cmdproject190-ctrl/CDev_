// Phase 3 tests: schema, triggers, RLS and storage policies.
// Run: npm run test:db
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { createDb, createUser, as } from './harness.js';

let db, admin, s1, s2, s3inactive, catId;
const q = async (tx, sql, params) => (await tx.query(sql, params)).rows;

before(async () => {
  db = await createDb();
  admin = await createUser(db, 'admin@test.local', { role: 'admin', fullName: 'Admin' });
  s1 = await createUser(db, 'staff1@test.local', { fullName: 'Staff One' });
  s2 = await createUser(db, 'staff2@test.local', { fullName: 'Staff Two' });
  s3inactive = await createUser(db, 'staff3@test.local', { fullName: 'Staff Three', active: false });
  catId = (await db.query(`select id from case_categories order by name limit 1`)).rows[0].id;
});

const newCase = (tx, extra = {}) =>
  tx.query(
    `insert into cases (title, category_id, reporter_name, department, priority, case_number, created_by)
     values ($1, $2, $3, $4, $5, $6, $7) returning *`,
    [extra.title ?? 'เครื่องพิมพ์เสีย', catId, 'คุณสมชาย', extra.department ?? 'Accounting', extra.priority ?? 'medium',
     extra.case_number ?? null, extra.created_by ?? null],
  ).then((r) => r.rows[0]);

test('profiles are created from auth.users with role from app_metadata only', async () => {
  const rows = await q(db, `select email, role, is_active from profiles order by email`);
  assert.deepEqual(rows.map((r) => r.role), ['admin', 'staff', 'staff', 'staff']);
  assert.equal(rows.find((r) => r.email === 'staff3@test.local').is_active, false);
});

test('self sign-up (no app_metadata.role) starts suspended and sees nothing', async () => {
  const { rows } = await db.query(
    `insert into auth.users (email, raw_app_meta_data) values ('stranger@x.io', '{"provider":"email"}') returning id`);
  const p = (await q(db, 'select role, is_active from profiles where id = $1', [rows[0].id]))[0];
  assert.deepEqual(p, { role: 'staff', is_active: false });
  assert.equal((await as(db, rows[0].id, (tx) => q(tx, 'select * from cases'))).length, 0);
  await assert.rejects(as(db, rows[0].id, (tx) => newCase(tx)), /row-level security/);
  await db.query('delete from auth.users where id = $1', [rows[0].id]);
});

test('15. anon cannot read or write any case data', async () => {
  await assert.rejects(as(db, null, (tx) => tx.query('select * from cases')), /permission denied/);
  await assert.rejects(as(db, null, (tx) => tx.query('select * from profiles')), /permission denied/);
  await assert.rejects(as(db, null, (tx) => newCase(tx)), /permission denied/);
});

test('4/5. admin and staff can add cases; DB assigns case_number and created_by', async () => {
  const a = await as(db, admin, (tx) => newCase(tx));
  const b = await as(db, s1, (tx) => newCase(tx, { case_number: 'HACK-1', created_by: admin }));
  assert.match(a.case_number, /^CASE-\d{4}-00001$/);
  assert.match(b.case_number, /^CASE-\d{4}-00002$/);
  assert.equal(a.created_by, admin);
  assert.equal(b.created_by, s1, 'client-supplied created_by is ignored');
  const h = await q(db, `select action, changed_by from case_history where case_id = $1`, [b.id]);
  assert.deepEqual(h, [{ action: 'created', changed_by: s1 }]);
});

test('3. every active member sees the same full set of cases', async () => {
  const counts = [];
  for (const u of [admin, s1, s2]) {
    counts.push((await as(db, u, (tx) => q(tx, 'select id from cases order by id'))).map((r) => r.id).join());
  }
  assert.equal(new Set(counts).size, 1);
  assert.equal(counts[0].split(',').length, 2);
});

test('suspended account sees nothing and cannot write', async () => {
  assert.equal((await as(db, s3inactive, (tx) => q(tx, 'select * from cases'))).length, 0);
  await assert.rejects(as(db, s3inactive, (tx) => newCase(tx)), /row-level security/);
});

test('6/7. staff edits a case created by someone else; everyone sees the update', async () => {
  const c = (await q(db, `select * from cases where created_by = $1`, [s1]))[0];
  const updated = await as(db, s2, (tx) =>
    q(tx, `update cases set title = 'เครื่องพิมพ์ชั้น 3 เสีย', case_number = 'X' where id = $1 returning *`, [c.id]));
  assert.equal(updated.length, 1);
  assert.equal(updated[0].updated_by, s2);
  assert.equal(updated[0].case_number, c.case_number, 'case_number is immutable');
  for (const u of [admin, s1]) {
    const seen = await as(db, u, (tx) => q(tx, 'select title from cases where id = $1', [c.id]));
    assert.equal(seen[0].title, 'เครื่องพิมพ์ชั้น 3 เสีย');
  }
  const h = await q(db, `select action, changed_by, old_value, new_value from case_history
                         where case_id = $1 and action = 'updated'`, [c.id]);
  assert.equal(h.length, 1);
  assert.equal(h[0].changed_by, s2);
  assert.deepEqual(Object.keys(h[0].new_value), ['title']);
});

test('12. status change and assignment via RPC are logged with note', async () => {
  const c = (await q(db, `select * from cases order by case_number limit 1`))[0];
  await as(db, s1, (tx) => tx.query(`select change_case_status($1, 'in_progress', 'เริ่มตรวจสอบ')`, [c.id]));
  await as(db, s1, (tx) => tx.query(`select assign_case($1, $2, 'มอบให้ Staff Two')`, [c.id, s2]));
  const h = await q(db, `select action, changed_by, old_value, new_value, note from case_history
                         where case_id = $1 and action in ('status_changed','assigned') order by created_at`, [c.id]);
  assert.deepEqual(h.map((r) => [r.action, r.note]), [['status_changed', 'เริ่มตรวจสอบ'], ['assigned', 'มอบให้ Staff Two']]);
  assert.deepEqual(h[0].old_value, { status: 'new' });
  assert.deepEqual(h[0].new_value, { status: 'in_progress' });
});

test('optimistic locking rejects a stale write', async () => {
  const c = (await q(db, `select * from cases order by case_number limit 1`))[0];
  await assert.rejects(
    as(db, s2, (tx) => tx.query(`select change_case_status($1, 'resolved', null, $2)`, [c.id, '2000-01-01T00:00:00Z'])),
    /modified by someone else/);
  await as(db, s2, (tx) => tx.query(`select change_case_status($1, 'resolved', null, $2)`, [c.id, c.updated_at]));
});

test('invalid data is rejected by the database', async () => {
  await assert.rejects(as(db, s1, (tx) => newCase(tx, { title: 'ab' })), /check constraint/);
  await assert.rejects(as(db, s1, (tx) => newCase(tx, { priority: 'extreme' })), /check constraint/);
  await assert.rejects(as(db, s1, (tx) => tx.query(
    `insert into cases (title, category_id, reporter_name, received_date, due_date)
     values ('ทดสอบวันที่', $1, 'x', '2026-12-09', '2026-12-01')`, [catId])), /cases_due_after_received/);
  const c = (await q(db, `select id from cases limit 1`))[0];
  await assert.rejects(as(db, s1, (tx) => tx.query(`select assign_case($1, $2)`, [c.id, s3inactive])),
    /assignee must be an active member/);
  await assert.rejects(as(db, s1, (tx) => tx.query(`select change_case_status($1, 'done')`, [c.id])), /invalid status/);
});

test('8. staff cannot delete a case', async () => {
  const before = (await q(db, 'select count(*)::int n from cases'))[0].n;
  const res = await as(db, s1, (tx) => tx.query('delete from cases'));
  assert.equal(res.affectedRows ?? 0, 0);
  assert.equal((await q(db, 'select count(*)::int n from cases'))[0].n, before);
});

test('10. staff cannot change own role or active flag', async () => {
  const r = await as(db, s1, (tx) => tx.query(`update profiles set role = 'admin' where id = $1`, [s1]));
  assert.equal(r.affectedRows ?? 0, 0);
  const r2 = await as(db, s1, (tx) => tx.query(`update profiles set is_active = false where id = $1`, [s2]));
  assert.equal(r2.affectedRows ?? 0, 0);
  await assert.rejects(as(db, s1, (tx) => tx.query(`insert into profiles (id, full_name, email, role)
    values (gen_random_uuid(), 'x', 'x@x', 'admin')`)), /row-level security|permission denied/);
  assert.equal((await q(db, 'select role from profiles where id = $1', [s1]))[0].role, 'staff');
});

test('11. admin manages members but cannot remove the last admin', async () => {
  await as(db, admin, (tx) => tx.query(`update profiles set department = 'IT', is_active = false where id = $1`, [s2]));
  assert.equal((await q(db, 'select is_active from profiles where id = $1', [s2]))[0].is_active, false);
  await as(db, admin, (tx) => tx.query(`update profiles set is_active = true where id = $1`, [s2]));
  await assert.rejects(as(db, admin, (tx) => tx.query(`update profiles set role = 'staff' where id = $1`, [admin])),
    /last active admin/);
  await assert.rejects(as(db, admin, (tx) => tx.query(`update profiles set email = 'new@x' where id = $1`, [s1])),
    /email must be changed/);
});

test('history is append-only for clients; staff may add notes only', async () => {
  const c = (await q(db, 'select id from cases limit 1'))[0];
  await assert.rejects(as(db, admin, (tx) => tx.query(`update case_history set note = 'tampered'`)), /permission denied/);
  await assert.rejects(as(db, s1, (tx) => tx.query(`delete from case_history`)), /permission denied/);
  await as(db, s1, (tx) => tx.query(
    `insert into case_history (case_id, action, note, changed_by) values ($1, 'note_added', 'โทรแจ้งผู้แจ้งแล้ว', $2)`, [c.id, s1]));
  await assert.rejects(as(db, s1, (tx) => tx.query(
    `insert into case_history (case_id, action, new_value) values ($1, 'status_changed', '{"status":"closed"}')`, [c.id])),
    /row-level security/);
  const note = await q(db, `select changed_by, case_number from case_history where action = 'note_added'`);
  assert.equal(note[0].changed_by, s1);
  assert.ok(note[0].case_number);
});

test('categories and settings: staff read-only, admin manages', async () => {
  assert.ok((await as(db, s1, (tx) => q(tx, 'select * from case_categories'))).length >= 5);
  await assert.rejects(as(db, s1, (tx) => tx.query(`insert into case_categories (name) values ('ใหม่')`)), /row-level security/);
  await as(db, admin, (tx) => tx.query(`insert into case_categories (name) values ('ใหม่')`));
  await assert.rejects(as(db, admin, (tx) => tx.query(`insert into case_categories (name) values (' ใหม่ ')`)), /duplicate key/);
  const r = await as(db, s1, (tx) => tx.query(`update system_settings set setting_value = '"HACK"'`));
  assert.equal(r.affectedRows ?? 0, 0);
  const s = await as(db, admin, (tx) => q(tx,
    `update system_settings set setting_value = '"IT"' where setting_key = 'case_number_prefix' returning updated_by`));
  assert.equal(s[0].updated_by, admin);
  const c = await as(db, s1, (tx) => newCase(tx));
  assert.match(c.case_number, /^IT-\d{4}-00003$/, 'prefix change keeps the yearly sequence');
  await as(db, admin, (tx) => tx.query(
    `update system_settings set setting_value = '"CASE"' where setting_key = 'case_number_prefix'`));
});

test('13. attachments: storage + metadata policies and history', async () => {
  const c = await as(db, s1, (tx) => newCase(tx, { title: 'เคสมีไฟล์แนบ' }));
  const path = `${c.case_number}/11111111-report.pdf`;
  await as(db, s1, (tx) => tx.query(`insert into storage.objects (bucket_id, name) values ('case-attachments', $1)`, [path]));
  await assert.rejects(as(db, s1, (tx) => tx.query(
    `insert into storage.objects (bucket_id, name) values ('case-attachments', 'NO-SUCH-CASE/x.pdf')`)), /row-level security/);
  await as(db, s1, (tx) => tx.query(
    `insert into case_attachments (case_id, file_name, file_path, file_type, file_size) values ($1, 'report.pdf', $2, 'application/pdf', 2048)`,
    [c.id, path]));
  await assert.rejects(as(db, s1, (tx) => tx.query(
    `insert into case_attachments (case_id, file_name, file_path, file_type, file_size) values ($1, 'a.exe', $2, 'application/x-msdownload', 10)`,
    [c.id, `${c.case_number}/a.exe`])), /check constraint/);
  await assert.rejects(as(db, s1, (tx) => tx.query(
    `insert into case_attachments (case_id, file_name, file_path, file_type, file_size) values ($1, 'big.pdf', $2, 'application/pdf', 20000000)`,
    [c.id, `${c.case_number}/big.pdf`])), /check constraint/);
  // everyone can see it
  assert.equal((await as(db, s2, (tx) => q(tx, 'select * from storage.objects where name = $1', [path]))).length, 1);
  assert.equal((await as(db, s2, (tx) => q(tx, 'select * from case_attachments where case_id = $1', [c.id]))).length, 1);
  // another staff cannot delete it; admin can
  const r = await as(db, s2, (tx) => tx.query('delete from case_attachments where case_id = $1', [c.id]));
  assert.equal(r.affectedRows ?? 0, 0);
  const r2 = await as(db, s2, (tx) => tx.query('delete from storage.objects where name = $1', [path]));
  assert.equal(r2.affectedRows ?? 0, 0);
  const h = await q(db, `select action, changed_by from case_history where case_id = $1 order by created_at`, [c.id]);
  assert.deepEqual(h.map((x) => x.action), ['created', 'attachment_added']);
  assert.equal(h[1].changed_by, s1);
});

test('9. admin deletes a case (with attachments); deletion history survives', async () => {
  const c = (await q(db, `select c.* from cases c join case_attachments a on a.case_id = c.id limit 1`))[0];
  const r = await as(db, admin, (tx) => tx.query('delete from cases where id = $1', [c.id]));
  assert.equal(r.affectedRows, 1);
  assert.equal((await q(db, 'select count(*)::int n from case_attachments where case_id = $1', [c.id]))[0].n, 0);
  const h = await q(db, `select action, case_id, changed_by, old_value from case_history where case_number = $1 order by created_at`,
    [c.case_number]);
  assert.deepEqual(h.map((x) => x.action), ['created', 'attachment_added', 'deleted']);
  assert.ok(h.every((x) => x.case_id === null), 'links are nulled, rows kept');
  assert.equal(h[2].changed_by, admin);
  assert.equal(h[2].old_value.attachments.length, 1);
});

test('16. case numbers stay unique under many inserts', async () => {
  for (let i = 0; i < 50; i++) await as(db, i % 2 ? s1 : s2, (tx) => newCase(tx, { title: `เคสทดสอบ ${i}` }));
  const r = await q(db, 'select count(*)::int n, count(distinct case_number)::int d from cases');
  assert.equal(r[0].n, r[0].d);
});

test('dashboard_summary and cases_report show the same overview to everyone', async () => {
  const a = await as(db, admin, (tx) => q(tx, `select dashboard_summary() d`));
  const b = await as(db, s1, (tx) => q(tx, `select dashboard_summary() d`));
  delete a[0].d.generated_at; delete b[0].d.generated_at;
  assert.deepEqual(a, b);
  const d = a[0].d;
  assert.equal(d.total, (await q(db, 'select count(*)::int n from cases'))[0].n);
  assert.ok(d.by_status.new > 0 && Array.isArray(d.by_category) && Array.isArray(d.timeline));
  const rep = await as(db, s2, (tx) => q(tx, 'select * from cases_report'));
  assert.equal(rep.length, d.total);
  assert.equal((await as(db, s3inactive, (tx) => q(tx, 'select * from cases_report'))).length, 0);
  await assert.rejects(as(db, null, (tx) => tx.query('select dashboard_summary()')), /permission denied/);
});

test('realtime publication includes the shared tables', async () => {
  const r = await q(db, `select tablename from pg_publication_tables where pubname = 'supabase_realtime' order by 1`);
  assert.deepEqual(r.map((x) => x.tablename), ['case_attachments', 'case_history', 'cases']);
});

test('service_role has table privileges needed by Edge Functions', async () => {
  const rows = await db.transaction(async (tx) => {
    await tx.query('set local role service_role');
    return q(tx, 'select id, role from profiles');
  });
  assert.ok(rows.length >= 4);
});

test('modules/functions: seeded from PDF, staff read-only, function must match module', async () => {
  const counts = await q(db, `select (select count(*)::int from case_modules) m, (select count(*)::int from case_functions) f`);
  assert.deepEqual(counts[0], { m: 8, f: 119 });
  assert.deepEqual((await q(db, 'select name from case_modules order by sort_order')).map((r) => r.name),
    ['Assets', 'Secretary', 'Accounting', 'Budget', 'Purchase', 'Finance', 'Expenses', 'Settings']);
  const acc = await q(db, `select m.id, count(f.*)::int n from case_modules m join case_functions f on f.module_id = m.id
                           where m.name = 'Accounting' group by m.id`);
  assert.equal(acc[0].n, 46);
  const accFn = (await q(db, `select id from case_functions where module_id = $1 limit 1`, [acc[0].id]))[0].id;
  const salesId = (await q(db, `select id from case_modules where name = 'Budget'`))[0].id;

  // staff เห็นแต่แก้ไม่ได้
  assert.equal((await as(db, s1, (tx) => q(tx, 'select * from case_functions'))).length, 119);
  await assert.rejects(as(db, s1, (tx) => tx.query(`insert into case_modules (name) values ('X')`)), /row-level security/);
  assert.equal((await as(db, s1, (tx) => q(tx, `update case_functions set name = 'x' where id = $1 returning id`, [accFn]))).length, 0);
  assert.equal((await as(db, s3inactive, (tx) => q(tx, 'select * from case_modules'))).length, 0);

  // เคสไม่บังคับ, ถ้าเลือกต้องตรงกัน
  const c = await as(db, s1, (tx) => newCase(tx));
  assert.equal(c.module_id, null);
  const ok = await as(db, s1, (tx) => q(tx, `update cases set module_id = $2, function_id = $3 where id = $1 returning module_id`, [c.id, acc[0].id, accFn]));
  assert.equal(ok[0].module_id, acc[0].id);
  await assert.rejects(as(db, s1, (tx) => tx.query(`update cases set module_id = $2 where id = $1`, [c.id, salesId])), /cases_function_fkey/);
  await assert.rejects(as(db, s1, (tx) => tx.query(`update cases set module_id = null where id = $1`, [c.id])), /cases_function_needs_module/);

  const r = await as(db, s2, (tx) => q(tx, 'select module_name, function_name from cases_report where id = $1', [c.id]));
  assert.equal(r[0].module_name, 'Accounting');
  assert.ok(r[0].function_name);

  // ปิดใช้งานแล้วเลือกใหม่ไม่ได้ แต่เคสเดิมยังแก้ field อื่นได้
  await as(db, admin, (tx) => tx.query(`update case_modules set is_active = false where id = $1`, [salesId]));
  await assert.rejects(as(db, s1, (tx) => tx.query(`update cases set module_id = $2, function_id = null where id = $1`, [c.id, salesId])), /module must be active/);
  await as(db, admin, (tx) => tx.query(`update case_modules set is_active = false where id = $1`, [acc[0].id]));
  await as(db, s1, (tx) => tx.query(`update cases set title = 'แก้หัวข้อ' where id = $1`, [c.id]));
  await as(db, admin, (tx) => tx.query(`update case_modules set is_active = true where id in ($1, $2)`, [salesId, acc[0].id]));

  // ลบ module ที่มีเคสใช้ไม่ได้; ประวัติบันทึกการเปลี่ยน module_id
  await assert.rejects(as(db, admin, (tx) => tx.query(`delete from case_modules where id = $1`, [acc[0].id])), /foreign key/);
  const h = await q(db, `select new_value from case_history where case_id = $1 and action = 'updated'`, [c.id]);
  assert.ok(h.some((x) => x.new_value.module_id === acc[0].id));
});

test('departments: seeded, staff read-only, new case value must be an active department', async () => {
  assert.deepEqual((await q(db, 'select name from departments order by sort_order')).length, 13);
  assert.equal((await as(db, s1, (tx) => q(tx, 'select * from departments'))).length, 13);
  assert.equal((await as(db, s3inactive, (tx) => q(tx, 'select * from departments'))).length, 0);
  await assert.rejects(as(db, s1, (tx) => tx.query(`insert into departments (name) values ('X')`)), /row-level security/);

  await assert.rejects(as(db, s1, (tx) => newCase(tx, { department: 'ไม่มีจริง' })), /department must be active/);
  const c = await as(db, s1, (tx) => newCase(tx, { department: 'legal' }));
  assert.equal(c.department, 'legal');

  // ปิดใช้งานแล้วเลือกใหม่ไม่ได้ แต่เคสเดิมยังแก้ field อื่นได้
  await as(db, admin, (tx) => tx.query(`update departments set is_active = false where name = 'Legal'`));
  await as(db, s1, (tx) => tx.query(`update cases set title = 'แก้หัวข้อ' where id = $1`, [c.id]));
  await assert.rejects(as(db, s1, (tx) => newCase(tx, { department: 'Legal' })), /department must be active/);
  // ลบได้ เพราะเคสเก็บเป็นข้อความ
  await as(db, admin, (tx) => tx.query(`delete from departments where name = 'Legal'`));
  assert.equal((await q(db, 'select department from cases where id = $1', [c.id]))[0].department, 'legal');
  await as(db, s1, (tx) => tx.query(`update cases set department = null where id = $1`, [c.id]));
});

test('companies: seeded, staff read-only, case company must be active and in-use cannot be deleted', async () => {
  assert.equal((await q(db, 'select * from companies')).length, 21);
  assert.equal((await as(db, s1, (tx) => q(tx, 'select * from companies'))).length, 21);
  assert.equal((await as(db, s3inactive, (tx) => q(tx, 'select * from companies'))).length, 0);
  await assert.rejects(as(db, s1, (tx) => tx.query(`insert into companies (name) values ('X')`)), /row-level security/);

  const co = (await q(db, `select id from companies where name = 'Boss House'`))[0].id;
  const c = await as(db, s1, (tx) => newCase(tx));
  assert.equal(c.company_id, null);
  await as(db, s1, (tx) => tx.query(`update cases set company_id = $2 where id = $1`, [c.id, co]));
  const r = await as(db, s2, (tx) => q(tx, 'select company_name from cases_report where id = $1', [c.id]));
  assert.equal(r[0].company_name, 'Boss House');

  await as(db, admin, (tx) => tx.query(`update companies set is_active = false where id = $1`, [co]));
  await as(db, s1, (tx) => tx.query(`update cases set title = 'แก้หัวข้อ' where id = $1`, [c.id]));
  await as(db, s1, (tx) => tx.query(`update cases set company_id = null where id = $1`, [c.id]));
  await assert.rejects(as(db, s1, (tx) => tx.query(`update cases set company_id = $2 where id = $1`, [c.id, co])), /company must be active/);
  await as(db, admin, (tx) => tx.query(`update companies set is_active = true where id = $1`, [co]));
  await as(db, s1, (tx) => tx.query(`update cases set company_id = $2 where id = $1`, [c.id, co]));
  await assert.rejects(as(db, admin, (tx) => tx.query(`delete from companies where id = $1`, [co])), /foreign key/);
  const h = await q(db, `select new_value from case_history where case_id = $1 and action = 'updated'`, [c.id]);
  assert.ok(h.some((x) => x.new_value.company_id === co));
});

test('dashboard_summary breaks cases down by company, module and department', async () => {
  const d = (await as(db, s1, (tx) => q(tx, `select dashboard_summary() d`)))[0].d;
  const sum = (arr) => arr.reduce((t, x) => t + x.count, 0);
  for (const k of ['by_company', 'by_module', 'by_department']) {
    assert.ok(Array.isArray(d[k]), k);
    assert.equal(sum(d[k]), d.total, `${k} covers every case`);
    assert.ok(d[k].every((x) => x.open <= x.count), `${k} open <= count`);
  }
  const boss = d.by_company.find((x) => x.name === 'Boss House');
  assert.ok(boss && boss.count >= 1 && boss.id);
  assert.ok(d.by_company.some((x) => x.id === null && x.name === null), 'unassigned bucket');
  assert.ok(d.by_department.some((x) => x.name === 'Accounting'));
});

test('cases_report counts attachments and notes per case', async () => {
  const c = await as(db, s1, (tx) => newCase(tx, { title: 'ນັບໄຟລ໌ ແລະ ບັນທຶກ' }));
  const row = async () => (await as(db, s2, (tx) => q(tx, 'select attachment_count, note_count from cases_report where id = $1', [c.id])))[0];
  assert.deepEqual(await row(), { attachment_count: 0, note_count: 0 });
  const path = `${c.case_number}/22222222-shot.png`;
  await as(db, s1, (tx) => tx.query(`insert into storage.objects (bucket_id, name) values ('case-attachments', $1)`, [path]));
  await as(db, s1, (tx) => tx.query(
    `insert into case_attachments (case_id, file_name, file_path, file_type, file_size) values ($1, 'shot.png', $2, 'image/png', 1024)`, [c.id, path]));
  for (const n of ['ໂທຫາຜູ້ແຈ້ງແລ້ວ', 'ລໍຖ້າອາໄຫຼ່']) {
    await as(db, s1, (tx) => tx.query(`insert into case_history (case_id, action, note, changed_by) values ($1, 'note_added', $2, $3)`, [c.id, n, s1]));
  }
  assert.deepEqual(await row(), { attachment_count: 1, note_count: 2 });
});

test('dashboard_summary adds attention, resolution, workload and resolved timeline', async () => {
  const today = (await q(db, `select (now() at time zone 'Asia/Bangkok')::date::text d`))[0].d;
  const c = await as(db, s1, (tx) => newCase(tx, { title: 'ແກ້ໄຂທັນເວລາ' }));
  await as(db, admin, (tx) => tx.query(`update cases set due_date = $2::date + 5 where id = $1`, [c.id, today]));
  await as(db, s1, (tx) => tx.query(`select change_case_status($1, 'resolved', 'ແກ້ແລ້ວ')`, [c.id]));
  const d = (await as(db, s2, (tx) => q(tx, `select dashboard_summary($1::date - 29, null, 'day') d`, [today])))[0].d;
  assert.ok(d.resolution.resolved >= 1 && d.resolution.on_time >= 1 && d.resolution.with_due >= d.resolution.on_time);
  assert.equal(typeof Number(d.resolution.avg_days), 'number');
  assert.equal(d.timeline.reduce((t, p) => t + p.resolved, 0), d.resolution.resolved);
  assert.equal(d.timeline.reduce((t, p) => t + p.created, 0), d.total);
  for (const k of ['overdue', 'due_soon', 'unassigned']) assert.equal(typeof d.attention[k], 'number', k);
  const open = (await q(db, `select count(*)::int n from cases where status in ('new','pending','in_progress') and assigned_to is null`))[0].n;
  assert.equal(d.attention.unassigned, open);
  assert.ok(d.by_assignee.every((a) => a.new + a.pending + a.in_progress === a.open));
  assert.equal(typeof d.previous_total, 'number');
  assert.equal((await as(db, s2, (tx) => q(tx, `select dashboard_summary() d`)))[0].d.previous_total, null);
  const openSum = Object.values(d.by_priority_open).reduce((t, n) => t + n, 0);
  assert.equal(openSum, (d.by_status.new ?? 0) + (d.by_status.pending ?? 0) + (d.by_status.in_progress ?? 0));
});

test('dashboard_summary dates a case created already resolved by its received date and leaves it out of on-time', async () => {
  const today = (await q(db, `select (now() at time zone 'Asia/Bangkok')::date::text d`))[0].d;
  const sum = async () => (await as(db, s2, (tx) => q(tx, `select dashboard_summary($1::date - 29, null, 'day') d`, [today])))[0].d;
  const at = (d, p) => d.timeline.find((x) => x.period === p)?.resolved ?? 0;
  const before = await sum();
  const recv = (await q(db, `select ($1::date - 20)::text d`, [today]))[0].d;
  // ແບບນຳເຂົ້າຈາກ Excel: ສ້າງພ້ອມສະຖານະ resolved ຈຶ່ງບໍ່ມີ status_changed ໃນປະຫວັດ
  await as(db, s1, (tx) => tx.query(
    `insert into cases (title, category_id, reporter_name, department, received_date, due_date, status)
     values ('ນຳເຂົ້າແກ້ໄຂແລ້ວ', $1, 'ຜູ້ແຈ້ງ', 'Accounting', $2::date, $2::date + 2, 'resolved')`, [catId, recv]));
  const after = await sum();
  assert.equal(after.resolution.resolved, before.resolution.resolved + 1);
  assert.equal(at(after, recv), at(before, recv) + 1, 'counted as resolved on the received date');
  assert.equal(at(after, today), at(before, today), 'not piled onto the day it was entered');
  assert.equal(after.resolution.with_due, before.resolution.with_due, 'unknown resolve date stays out of on-time');
  assert.equal(after.resolution.on_time, before.resolution.on_time);
  assert.equal(after.timeline.reduce((t, p) => t + p.resolved, 0), after.resolution.resolved);
});

test('dashboard_summary adds overdue per assignee and open per category', async () => {
  const today = (await q(db, `select (now() at time zone 'Asia/Bangkok')::date::text d`))[0].d;
  const c = await as(db, s1, (tx) => newCase(tx, { title: 'ກາຍກຳນົດຂອງ s2' }));
  await as(db, admin, (tx) => tx.query(`update cases set received_date = $2::date - 5, due_date = $2::date - 2, assigned_to = $3 where id = $1`, [c.id, today, s2]));
  const d = (await as(db, s1, (tx) => q(tx, `select dashboard_summary() d`)))[0].d;
  const mine = d.by_assignee.find((a) => a.id === s2);
  assert.ok(mine.overdue >= 1 && mine.overdue <= mine.open);
  const overdue = (await q(db, `select count(*)::int n from cases where status in ('new','pending','in_progress') and due_date < $1::date`, [today]))[0].n;
  assert.equal(d.by_assignee.reduce((t, a) => t + a.overdue, 0), overdue);
  assert.ok(d.by_category.every((g) => typeof g.open === 'number' && g.open <= g.count));
  const open = (d.by_status.new ?? 0) + (d.by_status.pending ?? 0) + (d.by_status.in_progress ?? 0);
  assert.equal(d.by_category.reduce((t, g) => t + g.open, 0), open);
});

test('trash: case moves to trash, is hidden everywhere, and can be restored', async () => {
  const c = await as(db, s1, (tx) => newCase(tx, { title: 'ເຄສສຳລັບຖັງຂີ້ເຫຍື້ອ' }));
  const path = `${c.case_number}/22222222-photo.webp`;
  await as(db, s1, (tx) => tx.query(
    `insert into case_attachments (case_id, file_name, file_path, file_type, file_size) values ($1, 'photo.webp', $2, 'image/webp', 1000)`,
    [c.id, path]));
  const dashBefore = (await as(db, s2, (tx) => q(tx, `select dashboard_summary() d`)))[0].d;

  // staff cannot trash a case; admin can
  await assert.rejects(as(db, s1, (tx) => tx.query('select trash_case($1)', [c.id])), /not permitted/);
  const num = (await as(db, admin, (tx) => q(tx, 'select trash_case($1) n', [c.id])))[0].n;
  assert.equal(num, c.case_number);

  // hidden from members (cases, report, attachments, dashboard); rows still exist
  assert.equal((await as(db, s2, (tx) => q(tx, 'select * from cases where id = $1', [c.id]))).length, 0);
  assert.equal((await as(db, s2, (tx) => q(tx, 'select * from cases_report where id = $1', [c.id]))).length, 0);
  assert.equal((await as(db, s2, (tx) => q(tx, 'select * from case_attachments where case_id = $1', [c.id]))).length, 0);
  const dashAfter = (await as(db, s2, (tx) => q(tx, `select dashboard_summary() d`)))[0].d;
  assert.equal(dashAfter.total, dashBefore.total - 1);
  assert.equal((await q(db, 'select count(*)::int n from case_attachments where case_id = $1', [c.id]))[0].n, 1);

  // nobody can edit it or fiddle with deleted_at directly
  const upd = await as(db, admin, (tx) => tx.query(`update cases set title = 'ແກ້ໃນຖັງ' where id = $1`, [c.id]));
  assert.equal(upd.affectedRows ?? 0, 0);
  await assert.rejects(as(db, s1, (tx) => q(tx, `select change_case_status($1, 'closed')`, [c.id])), /not found/);
  await assert.rejects(as(db, s1, (tx) => tx.query(
    `insert into storage.objects (bucket_id, name) values ('case-attachments', $1)`, [`${c.case_number}/late.pdf`])), /row-level security/);

  // admin sees it in the trash, staff cannot list the trash
  await assert.rejects(as(db, s1, (tx) => q(tx, 'select * from list_trash()')), /not permitted/);
  const trash = await as(db, admin, (tx) => q(tx, 'select * from list_trash()'));
  const row = trash.find((r) => r.id === c.id);
  assert.equal(row.kind, 'case');
  assert.equal(row.file_count, 1);
  assert.equal(row.deleted_by_name, 'Admin');

  // restore brings everything back, history records both steps without an 'updated' entry
  await as(db, admin, (tx) => q(tx, 'select restore_case($1)', [c.id]));
  assert.equal((await as(db, s2, (tx) => q(tx, 'select * from cases where id = $1', [c.id]))).length, 1);
  assert.equal((await as(db, s2, (tx) => q(tx, 'select * from case_attachments where case_id = $1', [c.id]))).length, 1);
  const h = await q(db, `select action from case_history where case_id = $1 order by created_at`, [c.id]);
  assert.deepEqual(h.map((x) => x.action), ['created', 'attachment_added', 'deleted', 'restored']);
  await as(db, s1, (tx) => tx.query(`update cases set title = 'ແກ້ໄດ້ອີກຄັ້ງ' where id = $1`, [c.id]));
  // a member cannot set deleted_at directly
  await as(db, admin, (tx) => tx.query(`update cases set deleted_at = now() where id = $1`, [c.id]));
  assert.equal((await q(db, 'select deleted_at from cases where id = $1', [c.id]))[0].deleted_at, null);
});

test('trash: attachments go to trash, restore, and purge returns the storage path', async () => {
  const c = await as(db, s1, (tx) => newCase(tx, { title: 'ໄຟລ໌ໃນຖັງ' }));
  const ins = (name) => as(db, s1, (tx) => q(tx,
    `insert into case_attachments (case_id, file_name, file_path, file_type, file_size) values ($1, $2, $3, 'application/pdf', 500) returning id`,
    [c.id, name, `${c.case_number}/${name}`]));
  const a1 = (await ins('one.pdf'))[0].id;
  const a2 = (await ins('two.pdf'))[0].id;

  // another staff cannot trash s1's file; the uploader can
  await assert.rejects(as(db, s2, (tx) => q(tx, 'select trash_attachment($1)', [a1])), /not permitted/);
  await as(db, s1, (tx) => q(tx, 'select trash_attachment($1)', [a1]));
  assert.deepEqual((await as(db, s2, (tx) => q(tx, 'select file_name from case_attachments where case_id = $1', [c.id]))).map((r) => r.file_name), ['two.pdf']);
  assert.equal((await as(db, s2, (tx) => q(tx, 'select attachment_count from cases_report where id = $1', [c.id])))[0].attachment_count, 1);

  // staff cannot restore; admin can
  await assert.rejects(as(db, s1, (tx) => q(tx, 'select restore_attachment($1)', [a1])), /not permitted/);
  await as(db, admin, (tx) => q(tx, 'select restore_attachment($1)', [a1]));
  assert.equal((await as(db, s2, (tx) => q(tx, 'select * from case_attachments where case_id = $1', [c.id]))).length, 2);

  // purge: only items in the trash, returns the path, no duplicate history
  await assert.rejects(as(db, admin, (tx) => q(tx, `select purge_trash('attachment', $1)`, [a2])), /not found in trash/);
  await as(db, admin, (tx) => q(tx, 'select trash_attachment($1)', [a2]));
  const p = (await as(db, admin, (tx) => q(tx, `select purge_trash('attachment', $1) p`, [a2])))[0].p;
  assert.deepEqual(p, [`${c.case_number}/two.pdf`]);
  assert.equal((await q(db, 'select count(*)::int n from case_attachments where id = $1', [a2]))[0].n, 0);
  const h = await q(db, `select action from case_history where case_id = $1 order by created_at`, [c.id]);
  assert.deepEqual(h.map((x) => x.action),
    ['created', 'attachment_added', 'attachment_added', 'attachment_deleted', 'attachment_restored', 'attachment_deleted']);
});

test('trash: purging a case and expiring old items', async () => {
  const mk = async (title) => {
    const c = await as(db, s1, (tx) => newCase(tx, { title }));
    await as(db, s1, (tx) => tx.query(
      `insert into case_attachments (case_id, file_name, file_path, file_type, file_size) values ($1, 'f.pdf', $2, 'application/pdf', 10)`,
      [c.id, `${c.case_number}/f.pdf`]));
    await as(db, admin, (tx) => q(tx, 'select trash_case($1)', [c.id]));
    return c;
  };
  const c1 = await mk('ລຶບຖາວອນທັນທີ');
  await assert.rejects(as(db, s1, (tx) => q(tx, `select purge_trash('case', $1)`, [c1.id])), /not permitted/);
  const p = (await as(db, admin, (tx) => q(tx, `select purge_trash('case', $1) p`, [c1.id])))[0].p;
  assert.deepEqual(p, [`${c1.case_number}/f.pdf`]);
  assert.equal((await q(db, 'select count(*)::int n from cases where id = $1', [c1.id]))[0].n, 0);
  const h = await q(db, `select action, case_id from case_history where case_number = $1 order by created_at`, [c1.case_number]);
  assert.deepEqual(h.map((x) => x.action), ['created', 'attachment_added', 'deleted', 'purged']);
  assert.ok(h.every((x) => x.case_id === null));

  // expiry: only items older than the window are purged
  const old = await mk('ເກົ່າເກີນ 30 ວັນ');
  const fresh = await mk('ຫາກໍລຶບ');
  await db.transaction(async (tx) => {
    await tx.query(`select set_config('app.trash_op', 'on', true)`);
    await tx.query(`update cases set deleted_at = now() - interval '31 days' where id = $1`, [old.id]);
  });
  const paths = (await as(db, admin, (tx) => q(tx, 'select purge_expired_trash(30) p')))[0].p;
  assert.deepEqual(paths, [`${old.case_number}/f.pdf`]);
  assert.equal((await q(db, 'select count(*)::int n from cases where id = $1', [old.id]))[0].n, 0);
  assert.equal((await q(db, 'select count(*)::int n from cases where id = $1', [fresh.id]))[0].n, 1);
});
