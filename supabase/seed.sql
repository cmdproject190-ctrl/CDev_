-- =====================================================================
-- seed.sql — ข้อมูลตั้งต้น (รันซ้ำได้)
-- บัญชีผู้ใช้ "ไม่" สร้างที่นี่: สร้างผ่าน Supabase Dashboard หรือ Edge Function
-- ดูขั้นตอนใน docs/02-setup-supabase.md
-- =====================================================================

insert into public.case_categories (name, description) values
  ('ฮาร์ดแวร์',        'ปัญหาอุปกรณ์คอมพิวเตอร์และอุปกรณ์ต่อพ่วง'),
  ('ซอฟต์แวร์',        'ปัญหาโปรแกรม ระบบปฏิบัติการ และแอปพลิเคชัน'),
  ('เครือข่าย',         'อินเทอร์เน็ต Wi-Fi และระบบเครือข่าย'),
  ('บัญชีผู้ใช้/สิทธิ์', 'รหัสผ่าน การเข้าถึงระบบ และสิทธิ์การใช้งาน'),
  ('คำร้องทั่วไป',      'คำร้องหรือข้อสอบถามอื่นๆ')
on conflict ((lower(btrim(name)))) do nothing;

insert into public.system_settings (setting_key, setting_value) values
  ('organization_name',   '"หน่วยงานของฉัน"'::jsonb),
  ('case_number_prefix',  '"CASE"'::jsonb),
  ('default_due_days',    '7'::jsonb),
  ('max_upload_mb',       '10'::jsonb)
on conflict (setting_key) do nothing;
