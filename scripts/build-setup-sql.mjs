// รวม migrations + seed เป็นไฟล์เดียวสำหรับวางใน Supabase SQL Editor
// ใช้: npm run build:sql  -> supabase/setup-all.sql
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const dir = 'supabase/migrations';
const files = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
const parts = [
  `-- =====================================================================
-- Case Management System — SQL ติดตั้งทั้งหมดในไฟล์เดียว
-- วิธีใช้: Supabase Dashboard → SQL Editor → New query → วางทั้งไฟล์ → Run
-- รันบนโปรเจกต์ใหม่ครั้งเดียว (ทั้งไฟล์อยู่ใน transaction: ถ้าผิดพลาดจะไม่มีอะไรถูกสร้างค้างไว้)
-- ไฟล์นี้สร้างอัตโนมัติจาก supabase/migrations และ supabase/seed.sql อย่าแก้ไขตรงนี้
-- =====================================================================

begin;
`,
  ...files.map((f) => `\n-- >>>>> ${f}\n${readFileSync(join(dir, f), 'utf8')}`),
  `\n-- >>>>> seed.sql\n${readFileSync('supabase/seed.sql', 'utf8')}`,
  '\ncommit;\n',
];
writeFileSync('supabase/setup-all.sql', parts.join(''));
console.log(`wrote supabase/setup-all.sql from ${files.length} migrations + seed`);
