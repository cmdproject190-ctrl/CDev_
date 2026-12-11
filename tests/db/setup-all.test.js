// ตรวจว่าไฟล์รวม supabase/setup-all.sql รันผ่านบนฐานข้อมูลใหม่ และได้โครงสร้างครบ
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';

test('setup-all.sql applies cleanly in one run', async () => {
  const db = await PGlite.create({ extensions: { pg_trgm } });
  await db.exec(readFileSync(new URL('./supabase-stub.sql', import.meta.url), 'utf8'));
  await db.exec(readFileSync(new URL('../../supabase/setup-all.sql', import.meta.url), 'utf8'));
  const t = await db.query(`select tablename, rowsecurity from pg_tables where schemaname = 'public' order by 1`);
  assert.deepEqual(t.rows.map((r) => r.tablename), [
    'case_attachments', 'case_categories', 'case_functions', 'case_history', 'case_modules', 'case_number_counters', 'cases', 'companies', 'departments', 'profiles', 'system_settings']);
  assert.ok(t.rows.every((r) => r.rowsecurity), 'RLS enabled on every table');
  assert.equal((await db.query('select count(*)::int n from case_categories')).rows[0].n, 5);
  assert.equal((await db.query(`select public from storage.buckets where id = 'case-attachments'`)).rows[0].public, false);
});
