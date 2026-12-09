-- =====================================================================
-- Migration 0800: ให้สิทธิ์แก่ role service_role สำหรับ Edge Functions
-- Supabase project รุ่นใหม่อาจไม่ให้สิทธิ์ตารางแก่ service_role อัตโนมัติ
-- ทำให้ Edge Functions (admin-users, delete-case) อ่าน profiles ไม่ได้ (42501)
-- รันซ้ำได้
-- =====================================================================
grant usage on schema public to service_role;
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;
