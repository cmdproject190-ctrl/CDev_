-- =====================================================================
-- Migration 0200: Helper functions, triggers, RPCs
-- หลักการ: role อ่านจากตาราง profiles ใน DB เสมอ ไม่เชื่อค่าที่ส่งมาจาก Frontend
-- =====================================================================

-- ---------------------------------------------------------------------
-- Role helpers (SECURITY DEFINER เพื่อเลี่ยง RLS recursion บน profiles)
-- ---------------------------------------------------------------------
create or replace function public.is_active_member()
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.is_active
  );
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.is_active and p.role = 'admin'
  );
$$;

create or replace function public.current_user_role()
returns text language sql stable security definer set search_path = ''
as $$
  select p.role from public.profiles p where p.id = auth.uid() and p.is_active;
$$;

-- ---------------------------------------------------------------------
-- updated_at helper
-- ---------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- auth.users -> profiles (สร้างโปรไฟล์อัตโนมัติเมื่อ Admin สร้างบัญชี)
-- role อ่านจาก raw_app_meta_data ซึ่งตั้งได้เฉพาะ service role (Edge Function)
-- ---------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_role text := coalesce(new.raw_app_meta_data ->> 'role', 'staff');
begin
  if v_role not in ('admin', 'staff') then
    v_role := 'staff';
  end if;
  insert into public.profiles (id, full_name, email, role, department)
  values (
    new.id,
    coalesce(nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(new.email, '@', 1)),
    new.email,
    v_role,
    nullif(btrim(new.raw_user_meta_data ->> 'department'), '')
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.handle_user_email_change()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.email is distinct from old.email then
    update public.profiles set email = new.email where id = new.id;
  end if;
  return new;
end;
$$;

create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row execute function public.handle_user_email_change();

-- ---------------------------------------------------------------------
-- profiles guard: email เปลี่ยนผ่าน auth เท่านั้น, ห้ามลบ Admin คนสุดท้าย
-- ---------------------------------------------------------------------
create or replace function public.profiles_before_update()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.id <> old.id then
    raise exception 'profile id cannot change' using errcode = '42501';
  end if;
  -- ผู้ใช้ผ่าน API เปลี่ยน email ตรงไม่ได้ (ต้องเปลี่ยนที่ auth.users แล้ว sync มา)
  if auth.uid() is not null and new.email is distinct from old.email then
    raise exception 'email must be changed through authentication' using errcode = '42501';
  end if;
  if old.role = 'admin' and old.is_active
     and (new.role <> 'admin' or not new.is_active)
     and not exists (
       select 1 from public.profiles p
       where p.id <> old.id and p.role = 'admin' and p.is_active
     ) then
    raise exception 'cannot demote or deactivate the last active admin' using errcode = 'P0001';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_before_update
  before update on public.profiles
  for each row execute function public.profiles_before_update();

-- ---------------------------------------------------------------------
-- Case number: <PREFIX>-<YYYY>-<00001>
-- ปลอดภัยเมื่อหลายคนเพิ่มพร้อมกัน: INSERT ... ON CONFLICT DO UPDATE ล็อกแถว
-- ของปีนั้น ทำให้ทุก transaction ได้เลขถัดไปที่ไม่ซ้ำกัน และ UNIQUE constraint
-- บน cases.case_number เป็นด่านสุดท้าย
-- ---------------------------------------------------------------------
create or replace function public.next_case_number()
returns text language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_year   int := extract(year from (now() at time zone 'Asia/Bangkok'))::int;
  v_seq    int;
  v_prefix text;
begin
  insert into public.case_number_counters as c (year, last_value)
  values (v_year, 1)
  on conflict (year) do update set last_value = c.last_value + 1
  returning c.last_value into v_seq;

  select s.setting_value #>> '{}' into v_prefix
  from public.system_settings s
  where s.setting_key = 'case_number_prefix';

  if v_prefix is null or v_prefix !~ '^[A-Z]{2,10}$' then
    v_prefix := 'CASE';
  end if;

  return format('%s-%s-%s', v_prefix, v_year, lpad(v_seq::text, 5, '0'));
end;
$$;

-- ---------------------------------------------------------------------
-- cases: BEFORE INSERT / UPDATE
--   - case_number, created_by, updated_by กำหนดโดย DB (ไม่เชื่อ client)
--   - ตรวจผู้รับผิดชอบต้องเป็นสมาชิกที่ active
--   - ตรวจประเภทเคสต้อง active (เมื่อเพิ่มหรือเปลี่ยนประเภท)
-- ---------------------------------------------------------------------
create or replace function public.cases_before_write()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.case_number := public.next_case_number();
    new.created_at  := now();
    new.updated_at  := now();
    if auth.uid() is not null then
      new.created_by := auth.uid();
      new.updated_by := auth.uid();
    end if;
  else
    new.id          := old.id;
    new.case_number := old.case_number;
    new.created_by  := old.created_by;
    new.created_at  := old.created_at;
    new.updated_at  := now();
    if auth.uid() is not null then
      new.updated_by := auth.uid();
    end if;
  end if;

  if new.assigned_to is not null
     and (tg_op = 'INSERT' or new.assigned_to is distinct from old.assigned_to)
     and not exists (
       select 1 from public.profiles p where p.id = new.assigned_to and p.is_active
     ) then
    raise exception 'assignee must be an active member' using errcode = '23514';
  end if;

  if (tg_op = 'INSERT' or new.category_id is distinct from old.category_id)
     and not exists (
       select 1 from public.case_categories c where c.id = new.category_id and c.is_active
     ) then
    raise exception 'category must be active' using errcode = '23514';
  end if;

  return new;
end;
$$;

create trigger cases_before_write
  before insert or update on public.cases
  for each row execute function public.cases_before_write();

-- ---------------------------------------------------------------------
-- cases: AFTER INSERT / UPDATE / DELETE -> case_history (อัตโนมัติ)
-- หมายเหตุประกอบ (เช่นเหตุผลเปลี่ยนสถานะ) ส่งผ่าน setting app.history_note
-- ซึ่งตั้งโดย RPC change_case_status / assign_case ภายใน transaction เดียวกัน
-- ---------------------------------------------------------------------
create or replace function public.cases_audit()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_actor   uuid := auth.uid();
  v_note    text := nullif(current_setting('app.history_note', true), '');
  v_old     jsonb;
  v_new     jsonb;
begin
  if tg_op <> 'DELETE' then
    v_actor := coalesce(v_actor, new.updated_by);
  end if;

  if tg_op = 'INSERT' then
    insert into public.case_history (case_id, case_number, changed_by, action, new_value, note)
    values (new.id, new.case_number, v_actor, 'created', to_jsonb(new), v_note);
    return new;
  end if;

  if tg_op = 'DELETE' then
    insert into public.case_history (case_id, case_number, changed_by, action, old_value, note)
    values (null, old.case_number, auth.uid(), 'deleted',
            to_jsonb(old) || jsonb_build_object('attachments',
              coalesce((select jsonb_agg(jsonb_build_object('file_name', a.file_name, 'file_path', a.file_path))
                        from public.case_attachments a where a.case_id = old.id), '[]'::jsonb)),
            v_note);
    return old;
  end if;

  -- UPDATE
  if new.status is distinct from old.status then
    insert into public.case_history (case_id, case_number, changed_by, action, old_value, new_value, note)
    values (new.id, new.case_number, v_actor, 'status_changed',
            jsonb_build_object('status', old.status), jsonb_build_object('status', new.status), v_note);
    v_note := null;  -- ใช้หมายเหตุครั้งเดียว
  end if;

  if new.assigned_to is distinct from old.assigned_to then
    insert into public.case_history (case_id, case_number, changed_by, action, old_value, new_value, note)
    values (new.id, new.case_number, v_actor, 'assigned',
            jsonb_build_object('assigned_to', old.assigned_to), jsonb_build_object('assigned_to', new.assigned_to), v_note);
    v_note := null;
  end if;

  select jsonb_object_agg(n.key, o.value), jsonb_object_agg(n.key, n.value)
    into v_old, v_new
  from jsonb_each(to_jsonb(new)) n
  join jsonb_each(to_jsonb(old)) o using (key)
  where n.value is distinct from o.value
    and n.key not in ('status', 'assigned_to', 'updated_at', 'updated_by');

  if v_new is not null then
    insert into public.case_history (case_id, case_number, changed_by, action, old_value, new_value, note)
    values (new.id, new.case_number, v_actor, 'updated', v_old, v_new, v_note);
  end if;

  return new;
end;
$$;

create trigger cases_audit
  after insert or update on public.cases
  for each row execute function public.cases_audit();

-- การลบบันทึกใน BEFORE DELETE เพื่อเก็บรายชื่อไฟล์แนบก่อนที่ FK cascade
-- (ซึ่งเป็น AFTER trigger ภายในของ Postgres) จะลบแถว case_attachments ไป
create trigger cases_audit_delete
  before delete on public.cases
  for each row execute function public.cases_audit();

-- ---------------------------------------------------------------------
-- case_history: BEFORE INSERT — บังคับผู้บันทึก/เวลา, เติม case_number
-- ---------------------------------------------------------------------
create or replace function public.case_history_before_insert()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  new.created_at := now();
  if auth.uid() is not null and new.action = 'note_added' then
    new.changed_by := auth.uid();
  end if;
  if new.case_number is null and new.case_id is not null then
    select c.case_number into new.case_number from public.cases c where c.id = new.case_id;
  end if;
  return new;
end;
$$;

create trigger case_history_before_insert
  before insert on public.case_history
  for each row execute function public.case_history_before_insert();

-- ---------------------------------------------------------------------
-- case_attachments: บังคับ uploaded_by, บันทึกประวัติ
-- ---------------------------------------------------------------------
create or replace function public.case_attachments_before_insert()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  new.created_at := now();
  if auth.uid() is not null then
    new.uploaded_by := auth.uid();
  end if;
  return new;
end;
$$;

create trigger case_attachments_before_insert
  before insert on public.case_attachments
  for each row execute function public.case_attachments_before_insert();

create or replace function public.case_attachments_audit()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_case_number text;
begin
  if tg_op = 'INSERT' then
    select c.case_number into v_case_number from public.cases c where c.id = new.case_id;
    insert into public.case_history (case_id, case_number, changed_by, action, new_value)
    values (new.case_id, v_case_number, coalesce(auth.uid(), new.uploaded_by), 'attachment_added',
            jsonb_build_object('file_name', new.file_name, 'file_path', new.file_path,
                               'file_type', new.file_type, 'file_size', new.file_size));
    return new;
  end if;

  -- DELETE: ถ้าเคสถูกลบไปด้วย (cascade) ไม่ต้องบันทึกซ้ำ เพราะประวัติ 'deleted' เก็บรายชื่อไฟล์แล้ว
  select c.case_number into v_case_number from public.cases c where c.id = old.case_id;
  if v_case_number is not null then
    insert into public.case_history (case_id, case_number, changed_by, action, old_value)
    values (old.case_id, v_case_number, auth.uid(), 'attachment_deleted',
            jsonb_build_object('file_name', old.file_name, 'file_path', old.file_path));
  end if;
  return old;
end;
$$;

create trigger case_attachments_audit
  after insert or delete on public.case_attachments
  for each row execute function public.case_attachments_audit();

-- ---------------------------------------------------------------------
-- system_settings: updated_by / updated_at
-- ---------------------------------------------------------------------
create or replace function public.system_settings_before_write()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  new.updated_at := now();
  if auth.uid() is not null then
    new.updated_by := auth.uid();
  end if;
  return new;
end;
$$;

create trigger system_settings_before_write
  before insert or update on public.system_settings
  for each row execute function public.system_settings_before_write();

-- ---------------------------------------------------------------------
-- RPCs สำหรับ Frontend (SECURITY INVOKER: RLS ทำงานตามปกติ)
-- p_expected_updated_at: ป้องกันการเขียนทับเมื่อมีคนแก้เคสเดียวกันก่อนหน้า
-- ---------------------------------------------------------------------
create or replace function public.change_case_status(
  p_case_id uuid,
  p_status text,
  p_note text default null,
  p_expected_updated_at timestamptz default null
) returns public.cases
language plpgsql security invoker set search_path = ''
as $$
declare
  v_row public.cases;
begin
  if p_status not in ('new', 'pending', 'in_progress', 'resolved', 'closed', 'rejected') then
    raise exception 'invalid status: %', p_status using errcode = '22023';
  end if;
  if p_note is not null and char_length(p_note) > 2000 then
    raise exception 'note too long' using errcode = '22001';
  end if;
  perform set_config('app.history_note', coalesce(p_note, ''), true);

  update public.cases
     set status = p_status
   where id = p_case_id
     and (p_expected_updated_at is null or updated_at = p_expected_updated_at)
  returning * into v_row;

  perform set_config('app.history_note', '', true);

  if v_row.id is null then
    if exists (select 1 from public.cases where id = p_case_id) then
      raise exception 'case was modified by someone else; reload and try again' using errcode = '40001';
    end if;
    raise exception 'case not found or not permitted' using errcode = 'P0002';
  end if;
  return v_row;
end;
$$;

create or replace function public.assign_case(
  p_case_id uuid,
  p_assignee uuid,
  p_note text default null,
  p_expected_updated_at timestamptz default null
) returns public.cases
language plpgsql security invoker set search_path = ''
as $$
declare
  v_row public.cases;
begin
  if p_note is not null and char_length(p_note) > 2000 then
    raise exception 'note too long' using errcode = '22001';
  end if;
  perform set_config('app.history_note', coalesce(p_note, ''), true);

  update public.cases
     set assigned_to = p_assignee
   where id = p_case_id
     and (p_expected_updated_at is null or updated_at = p_expected_updated_at)
  returning * into v_row;

  perform set_config('app.history_note', '', true);

  if v_row.id is null then
    if exists (select 1 from public.cases where id = p_case_id) then
      raise exception 'case was modified by someone else; reload and try again' using errcode = '40001';
    end if;
    raise exception 'case not found or not permitted' using errcode = 'P0002';
  end if;
  return v_row;
end;
$$;

-- ---------------------------------------------------------------------
-- Function privileges
-- ---------------------------------------------------------------------
revoke execute on function public.next_case_number()            from public, anon, authenticated;
revoke execute on function public.handle_new_user()             from public, anon, authenticated;
revoke execute on function public.handle_user_email_change()    from public, anon, authenticated;
revoke execute on function public.change_case_status(uuid, text, text, timestamptz) from public, anon;
revoke execute on function public.assign_case(uuid, uuid, text, timestamptz)        from public, anon;
grant  execute on function public.change_case_status(uuid, text, text, timestamptz) to authenticated;
grant  execute on function public.assign_case(uuid, uuid, text, timestamptz)        to authenticated;
grant  execute on function public.is_active_member()  to authenticated;
grant  execute on function public.is_admin()          to authenticated;
grant  execute on function public.current_user_role() to authenticated;
