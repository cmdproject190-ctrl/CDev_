-- =====================================================================
-- Migration 0700: ให้สิทธิ์ตารางแก่ role authenticated แบบระบุชัด
-- Supabase project รุ่นใหม่อาจไม่ให้สิทธิ์ตารางใหม่แก่ API roles อัตโนมัติ
-- ถ้าไม่มีสิทธิ์ ผู้ใช้ที่ login แล้วจะได้ "permission denied for table ..."
-- RLS ยังเป็นตัวกรองข้อมูลเหมือนเดิม: GRANT เปิดประตู, POLICY ตัดสินว่าเห็นแถวไหน
-- รันซ้ำได้
-- =====================================================================
grant usage on schema public to authenticated;

grant select, update                 on public.profiles         to authenticated;
grant select, insert, update, delete on public.case_categories  to authenticated;
grant select, insert, update, delete on public.cases            to authenticated;
grant select, insert                 on public.case_history     to authenticated;
grant select, insert, delete         on public.case_attachments to authenticated;
grant select, insert, update, delete on public.system_settings  to authenticated;
grant select                         on public.cases_report     to authenticated;

-- ไม่ให้สิทธิ์ใดๆ แก่ anon และตัวนับเลขเคสใช้ภายใน DB เท่านั้น
revoke all on all tables in schema public from anon;
revoke all on public.case_number_counters from authenticated;
revoke update, delete, truncate on public.case_history from authenticated;
revoke update, truncate on public.case_attachments from authenticated;

grant execute on function public.is_active_member()  to authenticated;
grant execute on function public.is_admin()          to authenticated;
grant execute on function public.current_user_role() to authenticated;
grant execute on function public.change_case_status(uuid, text, text, timestamptz) to authenticated;
grant execute on function public.assign_case(uuid, uuid, text, timestamptz)        to authenticated;
grant execute on function public.dashboard_summary(date, date, text)              to authenticated;
