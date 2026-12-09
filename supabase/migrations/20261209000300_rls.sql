-- =====================================================================
-- Migration 0300: Row Level Security
-- กฎหลัก: สมาชิกที่ active ทุกคน "เห็น" ข้อมูลเคสทั้งหมดเหมือนกัน
--         ไม่มี policy ใดใช้ created_by หรือ assigned_to จำกัดการมองเห็น
--         สิทธิ์ที่ต่างกันมีเฉพาะการ "จัดการ" (ลบเคส, ผู้ใช้, ประเภท, ตั้งค่า)
-- =====================================================================

alter table public.profiles             enable row level security;
alter table public.case_categories      enable row level security;
alter table public.case_number_counters enable row level security;
alter table public.cases                enable row level security;
alter table public.case_history         enable row level security;
alter table public.case_attachments     enable row level security;
alter table public.system_settings      enable row level security;

-- ผู้ไม่ได้ Login (anon) ไม่มีสิทธิ์ใดๆ บนตารางของระบบ
revoke all on all tables in schema public from anon;
-- ตัวนับเลขเคสใช้ภายใน DB เท่านั้น
revoke all on public.case_number_counters from authenticated;
-- ประวัติเป็น append-only: ไม่ให้ client แก้หรือลบ
revoke update, delete, truncate on public.case_history from authenticated;
-- ไม่มีการแก้ไขแถวไฟล์แนบ (อัปโหลดใหม่/ลบเท่านั้น)
revoke update, truncate on public.case_attachments from authenticated;
revoke truncate on all tables in schema public from authenticated;

-- ---------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------
create policy profiles_select_members on public.profiles
  for select to authenticated
  using (public.is_active_member());

-- แก้ไข role / is_active / ชื่อ / หน่วยงาน ได้เฉพาะ Admin
-- (Staff ไม่มี UPDATE policy จึงเปลี่ยน role ตัวเองไม่ได้)
create policy profiles_update_admin on public.profiles
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());
-- INSERT/DELETE: ไม่มี policy — สร้างผ่าน trigger handle_new_user
-- ซึ่งเกิดจาก Edge Function (service role) เท่านั้น

-- ---------------------------------------------------------------------
-- case_categories
-- ---------------------------------------------------------------------
create policy categories_select_members on public.case_categories
  for select to authenticated
  using (public.is_active_member());

create policy categories_insert_admin on public.case_categories
  for insert to authenticated
  with check (public.is_admin());

create policy categories_update_admin on public.case_categories
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy categories_delete_admin on public.case_categories
  for delete to authenticated
  using (public.is_admin());

-- ---------------------------------------------------------------------
-- cases  (shared workspace)
-- ---------------------------------------------------------------------
create policy cases_select_members on public.cases
  for select to authenticated
  using (public.is_active_member());

create policy cases_insert_members on public.cases
  for insert to authenticated
  with check (public.is_active_member());

create policy cases_update_members on public.cases
  for update to authenticated
  using (public.is_active_member())
  with check (public.is_active_member());

create policy cases_delete_admin on public.cases
  for delete to authenticated
  using (public.is_admin());

-- ---------------------------------------------------------------------
-- case_history  (append-only)
-- ระบบเขียนประวัติเองผ่าน trigger (SECURITY DEFINER)
-- client เพิ่มได้เฉพาะ 'note_added' ในนามของตนเอง
-- ---------------------------------------------------------------------
create policy history_select_members on public.case_history
  for select to authenticated
  using (public.is_active_member());

create policy history_insert_notes on public.case_history
  for insert to authenticated
  with check (
    public.is_active_member()
    and action = 'note_added'
    and changed_by = auth.uid()
    and case_id is not null
    and old_value is null
  );

-- ---------------------------------------------------------------------
-- case_attachments
-- ---------------------------------------------------------------------
create policy attachments_select_members on public.case_attachments
  for select to authenticated
  using (public.is_active_member());

create policy attachments_insert_members on public.case_attachments
  for insert to authenticated
  with check (
    public.is_active_member()
    and uploaded_by = auth.uid()
    and file_path like (select c.case_number from public.cases c where c.id = case_id) || '/%'
  );

create policy attachments_delete_owner_or_admin on public.case_attachments
  for delete to authenticated
  using (public.is_active_member() and (public.is_admin() or uploaded_by = auth.uid()));

-- ---------------------------------------------------------------------
-- system_settings
-- ---------------------------------------------------------------------
create policy settings_select_members on public.system_settings
  for select to authenticated
  using (public.is_active_member());

create policy settings_insert_admin on public.system_settings
  for insert to authenticated
  with check (public.is_admin());

create policy settings_update_admin on public.system_settings
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy settings_delete_admin on public.system_settings
  for delete to authenticated
  using (public.is_admin());
