-- =====================================================================
-- Migration 0600: บัญชีที่ไม่ได้สร้างโดย Admin เริ่มต้นเป็น "ระงับ"
-- เหตุผล: ถ้าลืมปิด "Allow new users to sign up" ใน Supabase ใครก็สมัครเองได้
-- ด้วย anon key (ซึ่งเป็นค่าสาธารณะ) บัญชีแบบนั้นต้องไม่เห็นข้อมูลใดๆ
-- Edge Function admin-users ตั้ง app_metadata.role เสมอ (แก้ได้เฉพาะ service role)
-- จึงใช้การมี key 'role' เป็นตัวบอกว่า Admin เป็นผู้สร้าง
-- =====================================================================
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_by_admin boolean := coalesce(new.raw_app_meta_data ? 'role', false);
  v_role text := coalesce(new.raw_app_meta_data ->> 'role', 'staff');
begin
  if v_role not in ('admin', 'staff') then
    v_role := 'staff';
  end if;
  insert into public.profiles (id, full_name, email, role, department, is_active)
  values (
    new.id,
    coalesce(nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(new.email, '@', 1)),
    new.email,
    v_role,
    nullif(btrim(new.raw_user_meta_data ->> 'department'), ''),
    v_by_admin
  );
  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;
