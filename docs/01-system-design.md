# ระบบบันทึกและจัดการข้อมูลเคส — เอกสารออกแบบระบบ (Phase 1–3)

สถานะ: Phase 1–3 เสร็จและทดสอบผ่านในเครื่อง (19/19 tests) · Phase 4 เป็นต้นไปต้องมี Supabase project จริง

---

## 1. วิเคราะห์ความต้องการ

### 1.1 หลักการสำคัญ
| หลักการ | วิธีทำให้เกิดขึ้นจริง |
|---|---|
| ทุกคนเห็นข้อมูลชุดเดียวกัน | RLS ของ `cases`, `case_history`, `case_attachments` ใช้เงื่อนไขเดียวคือ "เป็นสมาชิกที่ active" ไม่มี policy ใดอ้าง `created_by` หรือ `assigned_to` |
| สิทธิ์ต่างกันเฉพาะการจัดการ | Admin เท่านั้นที่ลบเคส จัดการผู้ใช้ ประเภทเคส และการตั้งค่า ตรวจที่ RLS ฝั่ง DB |
| ไม่เชื่อข้อมูลจาก Frontend | role อ่านจาก `profiles` ใน DB, `created_by` `updated_by` `case_number` ถูกกำหนดโดย trigger |
| รู้ว่าใครทำอะไร | trigger บันทึก `case_history` อัตโนมัติทุกครั้งที่เพิ่ม แก้ เปลี่ยนสถานะ มอบหมาย แนบไฟล์ หรือลบ |
| เห็นข้อมูลล่าสุด | Supabase Realtime + ปุ่มรีเฟรช + ดึงใหม่เมื่อกลับมาออนไลน์ |
| ไม่บอกว่าสำเร็จถ้ายังไม่บันทึกจริง | UI แสดง success หลังได้ response สำเร็จจาก Supabase เท่านั้น (ไม่มี optimistic success) |

### 1.2 ผู้ใช้และสิทธิ์ (สรุป)
| การกระทำ | Admin | Staff |
|---|:-:|:-:|
| ดูเคส / ประวัติ / ไฟล์ทั้งหมด | ✔ | ✔ |
| เพิ่ม / แก้ไขเคสทุกเคส, เปลี่ยนสถานะ, มอบหมาย | ✔ | ✔ |
| เพิ่มบันทึกการดำเนินงาน, อัปโหลดไฟล์ | ✔ | ✔ |
| ลบไฟล์แนบ | ✔ ทุกไฟล์ | ✔ เฉพาะไฟล์ที่ตนอัปโหลด |
| ลบเคส | ✔ | ✘ |
| จัดการประเภทเคส | ✔ | ดูได้ |
| จัดการผู้ใช้ / เปลี่ยน role / ระงับบัญชี | ✔ | ✘ |
| ตั้งค่าระบบ | ✔ | ดูได้ |
| Dashboard และรายงาน | ✔ | ✔ |

### 1.3 สิ่งที่เพิ่มหรือปรับจากสเปก (และเหตุผล)
- **เพิ่ม `cases.received_date` และ `cases.note`** เพราะแบบฟอร์มในข้อ 9 มี "วันที่รับเรื่อง" และ "หมายเหตุ" แต่ตารางในข้อ 4 ไม่มี
- **เพิ่มตาราง `case_number_counters`** สำหรับออกเลขเคสรายปีแบบไม่ซ้ำแม้เพิ่มพร้อมกัน (ใช้ภายใน DB เท่านั้น)
- **เพิ่ม `case_history.case_number`** และให้ `case_id` เป็น NULL ได้ เพื่อให้ประวัติยังอยู่หลังเคสถูกลบ
- **ห้ามลบ/ปิดใช้งาน Admin คนสุดท้าย** ป้องกันระบบไม่มีผู้ดูแล
- **ไม่ได้บังคับว่ามี Admin ได้แค่ 1 คน** ที่ระดับ DB เพื่อให้สลับผู้ดูแลได้ หากต้องการบังคับเพิ่มได้ภายหลัง
- **รูปแบบเลขเคส** `CASE-2026-00001` (prefix แก้ได้ในตั้งค่าระบบ, เริ่มนับใหม่ทุกปีตามเวลาไทย)

---

## 2. สถาปัตยกรรม

```mermaid
flowchart LR
  subgraph Browser["เบราว์เซอร์ (Admin / Staff)"]
    UI["React + Vite + TS<br/>React Router · Bootstrap 5 · Lucide"]
    SDK["supabase-js<br/>(anon key + JWT ผู้ใช้)"]
    UI --> SDK
  end
  CF["Cloudflare Pages<br/>static hosting"] -- ส่งไฟล์เว็บ --> Browser
  subgraph Supabase["Supabase (Free tier)"]
    AUTH["Auth<br/>email + password"]
    API["PostgREST API"]
    DB[("PostgreSQL<br/>RLS ทุกตาราง<br/>triggers + RPC")]
    ST["Storage<br/>private bucket"]
    RT["Realtime"]
    EF["Edge Function<br/>admin-users<br/>(service role อยู่ฝั่ง server)"]
    API --> DB
    RT -. postgres_changes .-> DB
    EF --> AUTH
    EF --> DB
  end
  SDK -- login/session --> AUTH
  SDK -- CRUD/RPC --> API
  SDK -- upload/signed URL --> ST
  SDK -- subscribe --> RT
  SDK -- สร้าง/ระงับผู้ใช้ (Admin) --> EF
```

- Frontend มีเพียง **anon key** ซึ่งเปิดเผยได้ ความปลอดภัยทั้งหมดอยู่ที่ RLS
- **Service role key** อยู่ใน Edge Function `admin-users` เท่านั้น ใช้สร้างบัญชี ระงับบัญชี และรีเซ็ตรหัสผ่าน โดยตรวจก่อนว่าผู้เรียกเป็น Admin
- ไม่มี Google Apps Script, Google Sheets หรือ backend เสียเงิน

---

## 3. ER Diagram

```mermaid
erDiagram
  AUTH_USERS ||--|| PROFILES : "1:1"
  PROFILES ||--o{ CASES : "created_by"
  PROFILES ||--o{ CASES : "assigned_to"
  PROFILES ||--o{ CASES : "updated_by"
  CASE_CATEGORIES ||--o{ CASES : "category_id"
  CASES ||--o{ CASE_HISTORY : "case_id (SET NULL)"
  CASES ||--o{ CASE_ATTACHMENTS : "case_id (CASCADE)"
  PROFILES ||--o{ CASE_HISTORY : "changed_by"
  PROFILES ||--o{ CASE_ATTACHMENTS : "uploaded_by"
  PROFILES ||--o{ SYSTEM_SETTINGS : "updated_by"

  PROFILES {
    uuid id PK "FK auth.users"
    text full_name
    text email UK
    text role "admin | staff"
    text department
    bool is_active
    timestamptz created_at
    timestamptz updated_at
  }
  CASE_CATEGORIES {
    uuid id PK
    text name UK
    text description
    bool is_active
    timestamptz created_at
  }
  CASES {
    uuid id PK
    text case_number UK "CASE-YYYY-NNNNN"
    date received_date
    text title
    text description
    uuid category_id FK
    text reporter_name
    text department
    text priority "low|medium|high|urgent"
    text status "new|pending|in_progress|resolved|closed|rejected"
    uuid assigned_to FK
    text resolution
    date due_date
    text note
    uuid created_by FK
    uuid updated_by FK
    timestamptz created_at
    timestamptz updated_at
  }
  CASE_HISTORY {
    uuid id PK
    uuid case_id FK
    text case_number
    uuid changed_by FK
    text action
    jsonb old_value
    jsonb new_value
    text note
    timestamptz created_at
  }
  CASE_ATTACHMENTS {
    uuid id PK
    uuid case_id FK
    text file_name
    text file_path UK
    text file_type
    bigint file_size
    uuid uploaded_by FK
    timestamptz created_at
  }
  SYSTEM_SETTINGS {
    uuid id PK
    text setting_key UK
    jsonb setting_value
    timestamptz updated_at
    uuid updated_by FK
  }
```

---

## 4. Database Schema

ไฟล์ SQL ทั้งหมดอยู่ใน [supabase/migrations/](../supabase/migrations/) รันตามลำดับชื่อไฟล์

| ไฟล์ | เนื้อหา |
|---|---|
| `..0100_schema.sql` | ตาราง, PK/FK, CHECK, UNIQUE, Index (รวม trigram index สำหรับค้นหา) |
| `..0200_functions_triggers.sql` | role helpers, ออกเลขเคส, audit triggers, guards, RPC `change_case_status` `assign_case` |
| `..0300_rls.sql` | เปิด RLS และ policies ทุกตาราง, revoke สิทธิ์ anon |
| `..0400_storage.sql` | bucket `case-attachments` (private, 10 MB, จำกัดชนิดไฟล์) และ policies |
| `..0500_realtime_reports.sql` | เพิ่มตารางเข้า Realtime, ฟังก์ชัน `dashboard_summary`, view `cases_report` |
| [supabase/seed.sql](../supabase/seed.sql) | ประเภทเคสตั้งต้น 5 รายการ และค่าตั้งค่าระบบ |

### 4.1 ข้อกำหนดข้อมูลสำคัญ
- **ข้อความ:** title 3–200 ตัวอักษร, reporter_name 1–120, description ≤ 10,000
- **วันที่:** `due_date` ต้องไม่ก่อน `received_date`
- **ค่าที่กำหนด:** priority และ status ตรวจด้วย CHECK
- **ผู้รับผิดชอบ:** ต้องเป็นสมาชิกที่ active
- **ประเภทเคส:** ต้อง active เมื่อเพิ่มเคสหรือเปลี่ยนประเภท และลบประเภทที่มีเคสใช้อยู่ไม่ได้ (ให้ปิดใช้งานแทน)
- **ไฟล์แนบ:** PDF, JPG, PNG, WEBP, DOC/DOCX, XLS/XLSX, TXT, CSV ขนาดไม่เกิน 10 MB

### 4.2 การออกเลขเคสพร้อมกัน
`next_case_number()` ใช้ `INSERT ... ON CONFLICT (year) DO UPDATE SET last_value = last_value + 1 RETURNING` ซึ่ง Postgres ล็อกแถวของปีนั้นจน transaction จบ คนที่เพิ่มพร้อมกันจึงต้องรอคิวและได้เลขไม่ซ้ำ UNIQUE constraint บน `case_number` เป็นด่านสุดท้าย เลขอาจข้ามได้ถ้า transaction ถูกยกเลิก ซึ่งไม่กระทบความถูกต้อง

### 4.3 การป้องกันการแก้ทับกัน
RPC ทุกตัวรับ `p_expected_updated_at` ถ้ามีคนแก้เคสไปก่อน ระบบปฏิเสธพร้อมข้อความให้โหลดใหม่ ฟอร์มแก้ไขเคสใน Frontend จะใช้เงื่อนไข `.eq('updated_at', ...)` แบบเดียวกัน

---

## 5. RLS Policies

ทุก policy เรียก `is_active_member()` หรือ `is_admin()` ซึ่งอ่าน role และ is_active จากตาราง `profiles` ด้วย `auth.uid()` จาก JWT ที่ Supabase ลงนาม Frontend จึงปลอม role ไม่ได้ และบัญชีที่ถูกระงับจะเห็นข้อมูลเป็นศูนย์ทันที

| ตาราง | SELECT | INSERT | UPDATE | DELETE |
|---|---|---|---|---|
| profiles | สมาชิก active | ✘ (สร้างผ่าน trigger จาก Edge Function) | Admin | ✘ |
| case_categories | สมาชิก active | Admin | Admin | Admin |
| cases | สมาชิก active | สมาชิก active | สมาชิก active | **Admin** |
| case_history | สมาชิก active | เฉพาะ `note_added` ในนามตนเอง | ✘ (revoke) | ✘ (revoke) |
| case_attachments | สมาชิก active | สมาชิก active, path ต้องอยู่ใต้เลขเคส | ✘ | Admin หรือผู้อัปโหลด |
| system_settings | สมาชิก active | Admin | Admin | Admin |
| case_number_counters | ✘ | ✘ | ✘ | ✘ (ใช้ภายใน DB) |
| storage.objects (bucket case-attachments) | สมาชิก active | สมาชิก active, โฟลเดอร์ = เลขเคสที่มีจริง | ✘ | Admin หรือผู้อัปโหลด |

ผู้ไม่ได้ Login (anon) ถูก revoke สิทธิ์ทุกตารางใน schema public

---

## 6. การทำงานของระบบ

1. **เข้าสู่ระบบ:** ผู้ใช้ login ด้วยอีเมลและรหัสผ่าน Frontend โหลด `profiles` ของตนเอง ถ้า `is_active = false` จะ sign out ทันที ทุกหน้าในระบบอยู่หลัง `ProtectedRoute` และหน้า Admin อยู่หลัง `AdminRoute`
2. **สร้างบัญชี:** ปิด public sign-up ใน Supabase Admin เรียก Edge Function `admin-users` ซึ่งใช้ service role สร้างผู้ใช้พร้อม `app_metadata.role` แล้ว trigger สร้าง profile ให้อัตโนมัติ
3. **เพิ่มเคส:** ฟอร์มตรวจข้อมูลก่อนส่ง แล้ว insert ลง `cases` DB ออกเลขเคส กำหนดผู้สร้าง และบันทึกประวัติ `created` จากนั้นอัปโหลดไฟล์แนบไปที่ `case-attachments/<เลขเคส>/...` และบันทึกแถวใน `case_attachments` ถ้าไฟล์ล้มเหลว เคสยังถูกบันทึกและ UI แจ้งว่าไฟล์ใดไม่สำเร็จ
4. **แก้ไข / เปลี่ยนสถานะ / มอบหมาย:** ใช้ update หรือ RPC พร้อมหมายเหตุ trigger บันทึกค่าเดิม ค่าใหม่ ผู้ทำ และเวลา
5. **ลบเคส (Admin):** Frontend เรียก Edge Function `delete-case` จะลบแถว `cases` ก่อน การลบนี้ cascade ไปยัง `case_attachments` และบันทึกประวัติ `deleted` พร้อมรายชื่อไฟล์ จากนั้นจึงลบไฟล์ใน Storage ประวัติเดิมของเคสยังอยู่ครบ
6. **Realtime:** หน้าเคส แดชบอร์ด และประวัติ subscribe `postgres_changes` บน `cases`, `case_history`, `case_attachments` และยกเลิกเมื่อ component unmount ถ้าการเชื่อมต่อหลุดจะแสดงสถานะและมีปุ่มรีเฟรช เมื่อกลับมาออนไลน์จะดึงข้อมูลใหม่อัตโนมัติ
7. **Dashboard / รายงาน:** เรียก `dashboard_summary(from, to, bucket)` และ view `cases_report` ซึ่งผ่าน RLS ทุกคนจึงเห็นตัวเลขเดียวกัน Export เป็น CSV, Excel และ PDF ทำฝั่ง Frontend

### 6.1 ข้อจำกัดทางเทคนิคที่ต้องรู้
- **ลบไฟล์เมื่อลบเคส:** Supabase ไม่อนุญาตให้ลบไฟล์ Storage ด้วย SQL จึงทำใน Edge Function `delete-case` ซึ่งลบแถวเคสก่อนแล้วจึงลบไฟล์ ถ้าลบไฟล์ไม่สำเร็จจะเหลือเพียงไฟล์กำพร้าที่ไม่มีแถวใดชี้ไป และรายชื่อไฟล์ถูกเก็บในประวัติ `deleted`
- **Realtime กับ DELETE:** event การลบไม่ถูกกรองด้วย RLS และส่งมาเฉพาะ id ของแถว ซึ่งไม่เปิดเผยข้อมูลเคส

### 6.2 ข้อจำกัด Free Tier (ตรวจตัวเลขล่าสุดที่หน้าราคาของ Supabase และ Cloudflare ก่อนเริ่มใช้)
- **Supabase Free:** ฐานข้อมูลราว 500 MB และ Storage ราว 1 GB เพียงพอสำหรับทีม 4 คนหลายปีถ้าไฟล์แนบไม่ใหญ่
- **โปรเจกต์ถูกพักอัตโนมัติ** เมื่อไม่มีการใช้งานราว 1 สัปดาห์ ต้องกด Restore ใน Dashboard ข้อมูลไม่หาย
- **ไม่มี backup อัตโนมัติ** บน Free tier ควร export ฐานข้อมูลเป็นระยะ คู่มือจะมีคำสั่ง `supabase db dump`
- **Cloudflare Pages Free:** จำกัดจำนวนครั้งการ build ต่อเดือน ไม่จำกัด bandwidth สำหรับเว็บ static

---

## 7. แผนการพัฒนาและสถานะ

| Phase | งาน | สถานะ |
|---|---|---|
| 1 | วิเคราะห์ระบบและสถาปัตยกรรม | ✔ เอกสารนี้ |
| 2 | Schema และ ER Diagram | ✔ |
| 3 | SQL Migrations และ RLS | ✔ ทดสอบผ่าน 19/19 บน PGlite |
| 4 | ตั้งค่า Auth, Storage, Edge Functions `admin-users` `delete-case` | โค้ดเสร็จ, รอ deploy บน Supabase project |
| 5–9 | Frontend, เชื่อม DB, จัดการเคส, Dashboard/Reports, Realtime | ✔ โค้ดเสร็จ ทดสอบด้วยข้อมูลจำลองแล้ว รอทดสอบกับบัญชีจริง |
| 10–11 | ทดสอบ Admin/Staff บน Supabase จริง, ตรวจความปลอดภัย | |
| 12 | Deploy Cloudflare Pages และคู่มือผู้ใช้ | |

### 7.1 ผลทดสอบ Phase 3
รัน `npm run test:db` ใช้ PGlite (Postgres แบบฝังใน Node) กับ schema จำลองของ Supabase (`auth.uid()`, roles `anon` `authenticated`, `storage.objects`) ครอบคลุมข้อทดสอบ 3–6, 8–13, 15, 16 ของสเปก และกรณีบัญชีถูกระงับ ข้อมูลไม่ถูกต้อง การแก้ทับกัน และ Dashboard

ข้อจำกัดของการทดสอบนี้:
- PGlite ใช้การเชื่อมต่อเดียว จึงทดสอบการเพิ่มเคส "พร้อมกันจริง" ไม่ได้ จะทดสอบซ้ำใน Phase 10 ด้วยสคริปต์ยิงพร้อมกันไปที่ Supabase จริง
- schema `auth` และ `storage` เป็นตัวจำลอง ต้องรัน migrations บน Supabase จริงอีกครั้งใน Phase 4
