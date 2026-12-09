# ติดตั้งฐานข้อมูลบน Supabase (สำหรับ Phase 4)

## 1. สร้างโปรเจกต์
1. สมัครหรือเข้าสู่ระบบที่ supabase.com แล้วสร้างโปรเจกต์ใหม่บนแผน Free
2. เลือก Region ใกล้ผู้ใช้ เช่น Singapore
3. จดค่า **Project URL** และ **anon public key** จาก Project Settings → API ค่าทั้งสองใช้ใน Frontend ได้
4. **ห้าม** นำ `service_role` key ไปใส่ใน Frontend หรือ commit ลง git

## 2. ตั้งค่า Authentication
1. Authentication → Providers → Email: เปิดใช้งาน
2. Authentication → Sign In / Providers: **ปิด "Allow new users to sign up"** เพื่อไม่ให้บุคคลทั่วไปสมัครเอง
3. Authentication → URL Configuration: ใส่ Site URL ของเว็บ (ภายหลังเป็นโดเมน Cloudflare Pages)

## 3. รัน SQL
เลือกวิธีใดวิธีหนึ่ง

**วิธี A — SQL Editor (ไม่ต้องติดตั้งอะไร):** เปิด SQL Editor → New query แล้ววางทั้งไฟล์ `supabase/setup-all.sql` กด Run ครั้งเดียว ไฟล์นี้รวม migrations และ seed ไว้แล้ว ถ้าแก้ migrations ให้รัน `npm run build:sql` เพื่อสร้างไฟล์ใหม่ **อย่ารัน** `tests/db/supabase-stub.sql` บน Supabase เพราะเป็นตัวจำลองสำหรับทดสอบในเครื่องเท่านั้น

**วิธี B — Supabase CLI:**
```bash
npx supabase login
npx supabase link --project-ref <project-ref>
npx supabase db push --include-seed
```

ตรวจผล: Table Editor ต้องเห็น 7 ตารางพร้อมสัญลักษณ์ RLS enabled และ Storage ต้องมี bucket `case-attachments` แบบ Private

## 4. สร้างบัญชี Admin คนแรก
1. Authentication → Users → Add user → Create new user ใส่อีเมลและรหัสผ่าน ติ๊ก Auto Confirm
2. ระบบสร้างแถวใน `profiles` ให้อัตโนมัติด้วย role `staff` และสถานะ **ระงับ** เพราะบัญชีที่ไม่ได้สร้างผ่าน Edge Function จะถูกระงับไว้ก่อนเสมอ
3. เปิด SQL Editor แล้วรัน:
```sql
update public.profiles
set role = 'admin', is_active = true, full_name = 'ชื่อผู้ดูแลระบบ'
where email = 'admin@example.com';
```
4. บัญชี Staff ให้ Admin สร้างผ่านหน้า "จัดการผู้ใช้งาน" เมื่อ Phase 4 เสร็จ ระหว่างนี้สร้างผ่าน Dashboard ได้เช่นเดียวกับข้อ 1

## 5. Deploy Edge Functions
Edge Functions ใช้ service role key ซึ่ง Supabase ใส่ให้ใน environment ของ function อัตโนมัติ ไม่ต้องตั้งเอง และไม่ต้องคัดลอกไปไว้ที่ใด

```bash
npx supabase login
npx supabase link --project-ref <project-ref>
npx supabase secrets set ALLOWED_ORIGINS="http://localhost:5173,https://<your-site>.pages.dev"
npm run deploy:functions
```

| Function | ใครเรียกได้ | หน้าที่ |
|---|---|---|
| `admin-users` | Admin | `list`, `create`, `update` (ชื่อ หน่วยงาน role), `set_active` (ระงับหรือเปิดบัญชี), `reset_password` |
| `delete-case` | Admin | ลบเคสพร้อมไฟล์แนบใน Storage และบันทึกประวัติในนามผู้ลบ |

ตัวอย่างการเรียกจาก Frontend:
```ts
await supabase.functions.invoke('admin-users', {
  body: { action: 'create', email: 'staff1@example.com', password: 'Temp1234',
          full_name: 'สมหญิง ใจดี', department: 'IT', role: 'staff' },
});
await supabase.functions.invoke('admin-users', { body: { action: 'set_active', user_id, is_active: false } });
await supabase.functions.invoke('delete-case', { body: { case_id } });
```

กฎที่ function บังคับ:
- ตรวจ JWT และอ่าน role จากตาราง profiles ทุกครั้ง ไม่เชื่อค่าใน request
- Admin เปลี่ยน role ของตัวเองหรือระงับบัญชีตัวเองไม่ได้
- ลด role หรือระงับ Admin คนสุดท้ายไม่ได้ (ตรวจใน DB)
- ระงับบัญชีจะ ban ที่ Auth ด้วย จึง login ใหม่หรือต่ออายุ session ไม่ได้
- รหัสผ่าน 8–72 ตัว มีทั้งตัวอักษรและตัวเลข
- ผู้ใช้เปลี่ยนรหัสผ่านตัวเองผ่าน `supabase.auth.updateUser({ password })` ใน Frontend ไม่ต้องผ่าน function

## 6. ทดสอบในเครื่องก่อนขึ้นจริง
```bash
npm install
npm run test:db
npm run test:functions
```
ต้องผ่านทั้งหมดก่อนรันบน Supabase

## 7. ทดสอบบน Supabase จริง
1. สร้างบัญชีทดสอบ Admin 1 บัญชีและ Staff 2 บัญชี
2. คัดลอก `.env.example` เป็น `.env` แล้วใส่ URL, anon key และรหัสผ่านบัญชีทดสอบ
3. รัน `npm run verify:backend`

สคริปต์ทดสอบการ login, การมองเห็นข้อมูลร่วมกัน, สิทธิ์ลบ, สิทธิ์เปลี่ยน role, การเพิ่มเคสพร้อมกัน 30 รายการ, ไฟล์แนบ และ Edge Functions จากนั้นลบเคสทดสอบทิ้ง
