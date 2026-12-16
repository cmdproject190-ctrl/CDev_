-- =====================================================================
-- Case Management System — SQL ติดตั้งทั้งหมดในไฟล์เดียว
-- วิธีใช้: Supabase Dashboard → SQL Editor → New query → วางทั้งไฟล์ → Run
-- รันบนโปรเจกต์ใหม่ครั้งเดียว (ทั้งไฟล์อยู่ใน transaction: ถ้าผิดพลาดจะไม่มีอะไรถูกสร้างค้างไว้)
-- ไฟล์นี้สร้างอัตโนมัติจาก supabase/migrations และ supabase/seed.sql อย่าแก้ไขตรงนี้
-- =====================================================================

begin;

-- >>>>> 20261209000100_schema.sql
-- =====================================================================
-- Migration 0100: Core schema (tables, constraints, indexes)
-- Case Management System — shared workspace (ทุกคนเห็นข้อมูลชุดเดียวกัน)
-- =====================================================================

create extension if not exists pg_trgm with schema extensions;

-- ---------------------------------------------------------------------
-- profiles: 1 แถวต่อ 1 บัญชีใน auth.users
-- ---------------------------------------------------------------------
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  full_name   text not null check (char_length(btrim(full_name)) between 1 and 120),
  email       text not null,
  role        text not null default 'staff' check (role in ('admin', 'staff')),
  department  text check (department is null or char_length(department) <= 120),
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create unique index profiles_email_key on public.profiles (lower(email));
create index profiles_role_active_idx on public.profiles (role, is_active);

-- ---------------------------------------------------------------------
-- case_categories
-- ---------------------------------------------------------------------
create table public.case_categories (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(btrim(name)) between 1 and 100),
  description text check (description is null or char_length(description) <= 500),
  is_active   boolean not null default true,
  created_at  timestamptz not null default now()
);
create unique index case_categories_name_key on public.case_categories (lower(btrim(name)));

-- ---------------------------------------------------------------------
-- case_number_counters: ตัวนับเลขเคสรายปี (ใช้ภายใน DB เท่านั้น)
-- ---------------------------------------------------------------------
create table public.case_number_counters (
  year        int primary key check (year between 2000 and 2999),
  last_value  int not null default 0 check (last_value >= 0)
);

-- ---------------------------------------------------------------------
-- cases
-- ---------------------------------------------------------------------
create table public.cases (
  id             uuid primary key default gen_random_uuid(),
  case_number    text not null,
  received_date  date not null default ((now() at time zone 'Asia/Bangkok')::date),
  title          text not null check (char_length(btrim(title)) between 3 and 200),
  description    text check (description is null or char_length(description) <= 10000),
  category_id    uuid not null references public.case_categories (id) on delete restrict,
  reporter_name  text not null check (char_length(btrim(reporter_name)) between 1 and 120),
  department     text check (department is null or char_length(department) <= 120),
  priority       text not null default 'medium'
                 check (priority in ('low', 'medium', 'high', 'urgent')),
  status         text not null default 'new'
                 check (status in ('new', 'pending', 'in_progress', 'resolved', 'closed', 'rejected')),
  assigned_to    uuid references public.profiles (id) on delete set null,
  resolution     text check (resolution is null or char_length(resolution) <= 10000),
  due_date       date,
  note           text check (note is null or char_length(note) <= 5000),
  created_by     uuid references public.profiles (id) on delete set null,
  updated_by     uuid references public.profiles (id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint cases_case_number_key unique (case_number),
  constraint cases_due_after_received check (due_date is null or due_date >= received_date)
);

create index cases_status_idx        on public.cases (status);
create index cases_priority_idx      on public.cases (priority);
create index cases_category_idx      on public.cases (category_id);
create index cases_assigned_to_idx   on public.cases (assigned_to);
create index cases_created_by_idx    on public.cases (created_by);
create index cases_received_date_idx on public.cases (received_date desc);
create index cases_created_at_idx    on public.cases (created_at desc);
create index cases_open_due_idx      on public.cases (due_date)
  where status not in ('resolved', 'closed', 'rejected');
-- ค้นหาแบบ ILIKE '%...%' ให้เร็วด้วย trigram
create index cases_title_trgm      on public.cases using gin (title extensions.gin_trgm_ops);
create index cases_reporter_trgm   on public.cases using gin (reporter_name extensions.gin_trgm_ops);
create index cases_department_trgm on public.cases using gin (department extensions.gin_trgm_ops);
create index cases_number_trgm     on public.cases using gin (case_number extensions.gin_trgm_ops);

-- ---------------------------------------------------------------------
-- case_history: append-only audit log
--   case_id เป็น NULL ได้ เพื่อให้ประวัติยังอยู่หลังเคสถูกลบ
--   case_number เก็บสำเนาไว้เพื่ออ้างอิงเคสที่ถูกลบแล้ว
-- ---------------------------------------------------------------------
create table public.case_history (
  id           uuid primary key default gen_random_uuid(),
  case_id      uuid references public.cases (id) on delete set null,
  case_number  text not null,
  changed_by   uuid references public.profiles (id) on delete set null,
  action       text not null check (action in (
                 'created', 'updated', 'status_changed', 'assigned', 'note_added',
                 'attachment_added', 'attachment_deleted', 'deleted')),
  old_value    jsonb,
  new_value    jsonb,
  note         text check (note is null or char_length(note) <= 2000),
  created_at   timestamptz not null default now()
);
create index case_history_case_idx       on public.case_history (case_id, created_at desc);
create index case_history_created_at_idx on public.case_history (created_at desc);
create index case_history_changed_by_idx on public.case_history (changed_by);
create index case_history_action_idx     on public.case_history (action);

-- ---------------------------------------------------------------------
-- case_attachments: metadata ของไฟล์ใน Storage bucket "case-attachments"
-- ---------------------------------------------------------------------
create table public.case_attachments (
  id           uuid primary key default gen_random_uuid(),
  case_id      uuid not null references public.cases (id) on delete cascade,
  file_name    text not null check (char_length(file_name) between 1 and 255),
  file_path    text not null,
  file_type    text not null check (file_type in (
                 'application/pdf',
                 'image/jpeg', 'image/png', 'image/webp',
                 'application/msword',
                 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                 'application/vnd.ms-excel',
                 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                 'text/plain', 'text/csv')),
  file_size    bigint not null check (file_size > 0 and file_size <= 10485760),
  uploaded_by  uuid references public.profiles (id) on delete set null,
  created_at   timestamptz not null default now(),
  constraint case_attachments_file_path_key unique (file_path)
);
create index case_attachments_case_idx on public.case_attachments (case_id, created_at desc);

-- ---------------------------------------------------------------------
-- system_settings
-- ---------------------------------------------------------------------
create table public.system_settings (
  id            uuid primary key default gen_random_uuid(),
  setting_key   text not null check (setting_key ~ '^[a-z][a-z0-9_]{1,63}$'),
  setting_value jsonb not null,
  updated_at    timestamptz not null default now(),
  updated_by    uuid references public.profiles (id) on delete set null,
  constraint system_settings_key_key unique (setting_key)
);

-- >>>>> 20261209000200_functions_triggers.sql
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

-- >>>>> 20261209000300_rls.sql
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

-- >>>>> 20261209000400_storage.sql
-- =====================================================================
-- Migration 0400: Supabase Storage (private bucket + policies)
-- โครงสร้าง path: <case_number>/<uuid>-<safe-file-name>
-- =====================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'case-attachments', 'case-attachments', false, 10485760,
  array[
    'application/pdf',
    'image/jpeg', 'image/png', 'image/webp',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'text/plain', 'text/csv'
  ]
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- อ่าน/ดาวน์โหลด (ผ่าน signed URL): สมาชิกที่ active ทุกคน
create policy case_files_select_members on storage.objects
  for select to authenticated
  using (bucket_id = 'case-attachments' and public.is_active_member());

-- อัปโหลด: สมาชิกที่ active และโฟลเดอร์แรกต้องเป็นเลขเคสที่มีอยู่จริง
create policy case_files_insert_members on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'case-attachments'
    and public.is_active_member()
    and exists (
      select 1 from public.cases c
      where c.case_number = (storage.foldername(name))[1]
    )
  );

-- ลบ: Admin หรือผู้ที่อัปโหลดไฟล์นั้น
create policy case_files_delete_owner_or_admin on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'case-attachments'
    and public.is_active_member()
    and (public.is_admin() or owner_id = auth.uid()::text)
  );
-- ไม่มี UPDATE policy: ห้ามเขียนทับไฟล์เดิม (upsert)

-- >>>>> 20261209000500_realtime_reports.sql
-- =====================================================================
-- Migration 0500: Realtime publication + Dashboard / Report functions
-- =====================================================================

-- Realtime (postgres_changes เคารพ RLS: เฉพาะสมาชิกที่ active ได้รับ event)
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.cases, public.case_history, public.case_attachments;
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- dashboard_summary: ภาพรวมเดียวกันสำหรับทุกคน (SECURITY INVOKER: ผ่าน RLS)
-- p_from / p_to กรองตาม received_date (NULL = ทั้งหมด)
-- p_bucket: 'day' | 'week' | 'month' สำหรับกราฟตามช่วงเวลา
-- ---------------------------------------------------------------------
create or replace function public.dashboard_summary(
  p_from date default null,
  p_to date default null,
  p_bucket text default 'month'
) returns jsonb
language plpgsql stable security invoker set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Asia/Bangkok')::date;
  v_result jsonb;
begin
  if p_bucket not in ('day', 'week', 'month') then
    raise exception 'invalid bucket: %', p_bucket using errcode = '22023';
  end if;

  with filtered as (
    select c.*
    from public.cases c
    where (p_from is null or c.received_date >= p_from)
      and (p_to   is null or c.received_date <= p_to)
  )
  select jsonb_build_object(
    'generated_at', now(),
    'total',        (select count(*) from filtered),
    'by_status',    coalesce((select jsonb_object_agg(status, n) from (
                      select status, count(*) n from filtered group by status) s), '{}'::jsonb),
    'by_priority',  coalesce((select jsonb_object_agg(priority, n) from (
                      select priority, count(*) n from filtered group by priority) s), '{}'::jsonb),
    'overdue',      (select count(*) from filtered
                      where due_date < v_today and status not in ('resolved', 'closed', 'rejected')),
    'by_category',  coalesce((select jsonb_agg(jsonb_build_object('id', cat.id, 'name', cat.name, 'count', s.n) order by s.n desc)
                      from (select category_id, count(*) n from filtered group by category_id) s
                      join public.case_categories cat on cat.id = s.category_id), '[]'::jsonb),
    'by_assignee',  coalesce((select jsonb_agg(jsonb_build_object('id', s.assigned_to, 'name', coalesce(p.full_name, 'ยังไม่มอบหมาย'),
                                                                  'count', s.n, 'open', s.open_n) order by s.n desc)
                      from (select assigned_to, count(*) n,
                                   count(*) filter (where status not in ('resolved', 'closed', 'rejected')) open_n
                            from filtered group by assigned_to) s
                      left join public.profiles p on p.id = s.assigned_to), '[]'::jsonb),
    'timeline',     coalesce((select jsonb_agg(jsonb_build_object('period', period, 'created', n) order by period)
                      from (select date_trunc(p_bucket, received_date)::date period, count(*) n
                            from filtered group by 1) s), '[]'::jsonb)
  ) into v_result;

  return v_result;
end;
$$;

revoke execute on function public.dashboard_summary(date, date, text) from public, anon;
grant  execute on function public.dashboard_summary(date, date, text) to authenticated;

-- ---------------------------------------------------------------------
-- cases_report view: แถวพร้อมชื่อประเภท/ผู้รับผิดชอบ สำหรับรายงานและ export
-- security_invoker = true เพื่อให้ RLS ของตารางต้นทางทำงาน
-- ---------------------------------------------------------------------
create or replace view public.cases_report
with (security_invoker = true) as
select
  c.id, c.case_number, c.received_date, c.title, c.reporter_name, c.department,
  cat.name as category_name, c.priority, c.status,
  a.full_name as assignee_name, c.due_date, c.resolution,
  (c.due_date < (now() at time zone 'Asia/Bangkok')::date
     and c.status not in ('resolved', 'closed', 'rejected')) as is_overdue,
  cr.full_name as created_by_name, c.created_at,
  up.full_name as updated_by_name, c.updated_at,
  c.category_id, c.assigned_to
from public.cases c
join public.case_categories cat on cat.id = c.category_id
left join public.profiles a  on a.id  = c.assigned_to
left join public.profiles cr on cr.id = c.created_by
left join public.profiles up on up.id = c.updated_by;

revoke all on public.cases_report from anon;
grant select on public.cases_report to authenticated;

-- >>>>> 20261209000600_inactive_self_signup.sql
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

-- >>>>> 20261209000700_explicit_grants.sql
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

-- >>>>> 20261209000800_service_role_grants.sql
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

-- >>>>> 20261209000900_modules_functions.sql
-- =====================================================================
-- Migration 0900: Module / Function ສຳລັບເຄສ (dropdown ຂັ້ນໄດ)
-- Module = App ໃນໜ້າ Home ຂອງ Odoo, Function = submenu ຂອງ App ນັ້ນ
-- ຂໍ້ມູນເລີ່ມຕົ້ນມາຈາກ AIF_Odoo_App_Menu_List.pdf ສະເພາະ 8 App:
-- Assets, Secretary, Accounting, Budget, Purchase, Finance, Expenses, Settings (119 submenu)
-- ເຄສບໍ່ບັງຄັບເລືອກ; ຖ້າເລືອກ Function ຕ້ອງເປັນຂອງ Module ທີ່ເລືອກ
-- ຣັນຊ້ຳໄດ້
-- =====================================================================

create table if not exists public.case_modules (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(btrim(name)) between 1 and 100),
  sort_order  int not null default 0,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now()
);
create unique index if not exists case_modules_name_key on public.case_modules (lower(btrim(name)));

create table if not exists public.case_functions (
  id          uuid primary key default gen_random_uuid(),
  module_id   uuid not null references public.case_modules (id) on delete cascade,
  name        text not null check (char_length(btrim(name)) between 1 and 150),
  sort_order  int not null default 0,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  constraint case_functions_id_module_key unique (id, module_id)
);
create unique index if not exists case_functions_name_key on public.case_functions (module_id, lower(btrim(name)));
create index if not exists case_functions_module_idx on public.case_functions (module_id, sort_order);

alter table public.cases add column if not exists module_id   uuid;
alter table public.cases add column if not exists function_id uuid;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'cases_module_id_fkey') then
    alter table public.cases add constraint cases_module_id_fkey
      foreign key (module_id) references public.case_modules (id) on delete restrict;
  end if;
  -- Function ຕ້ອງເປັນຂອງ Module ທີ່ເລືອກ (composite FK)
  if not exists (select 1 from pg_constraint where conname = 'cases_function_fkey') then
    alter table public.cases add constraint cases_function_fkey
      foreign key (function_id, module_id) references public.case_functions (id, module_id) on delete restrict;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'cases_function_needs_module') then
    alter table public.cases add constraint cases_function_needs_module
      check (function_id is null or module_id is not null);
  end if;
end;
$$;

create index if not exists cases_module_idx   on public.cases (module_id);
create index if not exists cases_function_idx on public.cases (function_id);

-- ເລືອກໄດ້ສະເພາະ Module/Function ທີ່ເປີດໃຊ້ງານ (ເຄສເດີມທີ່ບໍ່ປ່ຽນຄ່າບໍ່ຖືກກວດ)
create or replace function public.cases_check_module()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.module_id is not null
     and (tg_op = 'INSERT' or new.module_id is distinct from old.module_id)
     and not exists (select 1 from public.case_modules m where m.id = new.module_id and m.is_active) then
    raise exception 'module must be active' using errcode = '23514';
  end if;
  if new.function_id is not null
     and (tg_op = 'INSERT' or new.function_id is distinct from old.function_id)
     and not exists (select 1 from public.case_functions f where f.id = new.function_id and f.is_active) then
    raise exception 'function must be active' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke execute on function public.cases_check_module() from public, anon, authenticated;

drop trigger if exists cases_check_module on public.cases;
create trigger cases_check_module
  before insert or update of module_id, function_id on public.cases
  for each row execute function public.cases_check_module();

-- ---------------------------------------------------------------------
-- RLS: ສະມາຊິກເບິ່ງໄດ້ທັງໝົດ, ສະເພາະ Admin ເພີ່ມ/ແກ້/ລຶບ
-- ---------------------------------------------------------------------
alter table public.case_modules   enable row level security;
alter table public.case_functions enable row level security;

drop policy if exists modules_select_members on public.case_modules;
drop policy if exists modules_insert_admin   on public.case_modules;
drop policy if exists modules_update_admin   on public.case_modules;
drop policy if exists modules_delete_admin   on public.case_modules;
create policy modules_select_members on public.case_modules for select to authenticated using (public.is_active_member());
create policy modules_insert_admin   on public.case_modules for insert to authenticated with check (public.is_admin());
create policy modules_update_admin   on public.case_modules for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy modules_delete_admin   on public.case_modules for delete to authenticated using (public.is_admin());

drop policy if exists functions_select_members on public.case_functions;
drop policy if exists functions_insert_admin   on public.case_functions;
drop policy if exists functions_update_admin   on public.case_functions;
drop policy if exists functions_delete_admin   on public.case_functions;
create policy functions_select_members on public.case_functions for select to authenticated using (public.is_active_member());
create policy functions_insert_admin   on public.case_functions for insert to authenticated with check (public.is_admin());
create policy functions_update_admin   on public.case_functions for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy functions_delete_admin   on public.case_functions for delete to authenticated using (public.is_admin());

revoke all on public.case_modules, public.case_functions from anon;
grant select, insert, update, delete on public.case_modules, public.case_functions to authenticated;
grant all privileges on public.case_modules, public.case_functions to service_role;

-- ---------------------------------------------------------------------
-- cases_report: ເພີ່ມຊື່ Module / Function (ຕໍ່ທ້າຍຄໍລຳເດີມ)
-- ---------------------------------------------------------------------
create or replace view public.cases_report
with (security_invoker = true) as
select
  c.id, c.case_number, c.received_date, c.title, c.reporter_name, c.department,
  cat.name as category_name, c.priority, c.status,
  a.full_name as assignee_name, c.due_date, c.resolution,
  (c.due_date < (now() at time zone 'Asia/Bangkok')::date
     and c.status not in ('resolved', 'closed', 'rejected')) as is_overdue,
  cr.full_name as created_by_name, c.created_at,
  up.full_name as updated_by_name, c.updated_at,
  c.category_id, c.assigned_to,
  m.name as module_name, f.name as function_name, c.module_id, c.function_id
from public.cases c
join public.case_categories cat on cat.id = c.category_id
left join public.profiles a  on a.id  = c.assigned_to
left join public.profiles cr on cr.id = c.created_by
left join public.profiles up on up.id = c.updated_by
left join public.case_modules m   on m.id = c.module_id
left join public.case_functions f on f.id = c.function_id;

revoke all on public.cases_report from anon;
grant select on public.cases_report to authenticated;

-- ---------------------------------------------------------------------
-- ຂໍ້ມູນເລີ່ມຕົ້ນຈາກ PDF (ບໍ່ທັບຂໍ້ມູນທີ່ Admin ແກ້ໄຂແລ້ວ)
-- Function ຂຽນເປັນ "ກຸ່ມ › ເມນູ"; ເມນູລະດັບບົນສຸດຂຽນແຕ່ຊື່ເມນູ
-- ---------------------------------------------------------------------
with src(module_name, module_order, functions) as (values
  ('Assets', 1, array['Master','Asset Groups','Requests › Registration','Requests › Edit/Deactivate','Requests › Transfer','Requests › Retirements','Requests › Counting','Requests › Depreciation','Reports › Fixed Asset Listing','Reports › Movement of Fixed Assets']),
  ('Secretary', 2, array['Dashboard','Overview › CEO','Overview › Secretary','Operations › Meeting & Event','Operations › Travel Plan','Operations › Signature Request','Operations › Document Log','Configuration › Settings']),
  ('Accounting', 3, array['Dashboard','Customers › Invoices','Customers › Credit Notes','Customers › Payments','Customers › Products','Customers › Customers','Vendors › Bills','Vendors › Refunds','Vendors › Payments','Vendors › Products','Vendors › Vendors','Accounting › Journal Entries','Accounting › Journal Items','Accounting › Reconciliation','Accounting › Lock Dates','Reporting › Balance Sheet','Reporting › Profit and Loss','Reporting › General Ledger','Reporting › Trial Balance','Reporting › Aged Receivable','Reporting › Aged Payable','Reporting › Tax Report','Configuration › Settings','Configuration › Chart of Accounts','Configuration › Taxes','Configuration › Journals','Configuration › Currencies','Configuration › Fiscal Positions','General Ledger › Master Data › Requests','General Ledger › Journal Vouchers','General Ledger › Approvals › Recurring','General Ledger › Approvals › Bank Reconciliation','General Ledger › Period Closing › Period Lock Requests','General Ledger › Period Closing › Allocation Rules','General Ledger › Period Closing › Closing Checklist','General Ledger › Period Closing › Checklist Template','General Ledger › Reporting › IC Transactions','General Ledger › Reporting › Budget vs Actual Variance','General Ledger › Tax › Tax Submissions','General Ledger › Tax › Computation Worksheet','General Ledger › Tax › Loss Register','General Ledger › Tax › Worksheet Config','General Ledger › Consolidation › Run','General Ledger › Consolidation › Consolidations','General Ledger › Consolidation › Reports','General Ledger › Consolidation › Configurations']),
  ('Budget', 4, array['Calendar','Planning › OPEX','Planning › CAPEX','Planning › Sale & Cost','Planning › Consolidation','Maintenance › Monthly Monitoring','Maintenance › Quarterly Monitoring','Maintenance › Transfers','Maintenance › Additional Requests','Carryforward › Carryforward','Reporting › Budget vs Achieved','Reporting › Profit and Loss','Reporting › Balance Sheet']),
  ('Purchase', 5, array['Orders › Requests for Quotation','Orders › Purchase Orders','Orders › Vendors','Products › Products','Products › Product Variants','Reporting › Purchase','Configuration › Settings','Configuration › Vendor Pricelists','Configuration › Product Categories','Configuration › Units of Measure','Purchase Requests','My Pending Approval','Reporting › Purchase Order Report','Reporting › Purchase Request','Vendor Management › Registration','Vendor Management › Maintenance','Vendor Management › Periodic Review Report','Configuration › Vendor Categories']),
  ('Finance', 6, array['Employee Advances','Petty Cash','Requests','Reports › Outstanding','Reports › Manual Payments','Reports › Petty Cash Usage']),
  ('Expenses', 7, array['My Expenses › My Expenses','My Expenses › My Reports','Expense Reports › To Approve','Expense Reports › To Post','Expense Reports › To Pay','Reporting › Expenses Analysis','Configuration › Settings','Configuration › Expense Categories']),
  ('Settings', 8, array['General Settings','Translations','Technical (Developer mode)','Users & Companies › Users','Users & Companies › Groups','Users & Companies › Companies','My Pending Approvals','Approval Workflow Config','Over Budget › Requests','Over Budget › Configuration'])
),
ins_modules as (
  insert into public.case_modules (name, sort_order)
  select module_name, module_order from src
  on conflict ((lower(btrim(name)))) do nothing
  returning id, name
)
insert into public.case_functions (module_id, name, sort_order)
select m.id, fn.name, fn.ord::int
from src
join ins_modules m on m.name = src.module_name
cross join lateral unnest(src.functions) with ordinality as fn(name, ord);

-- >>>>> 20261209001000_trim_modules.sql
-- =====================================================================
-- Migration 1000: ເຫຼືອ Module ໄວ້ 8 ລາຍການ
-- Assets, Secretary, Accounting, Budget, Purchase, Finance, Expenses, Settings
-- ສຳລັບໂປຣເຈັກທີ່ຣັນ 0900 ຮຸ່ນທຳອິດ (22 App) ໄປແລ້ວ
-- Module ອື່ນທີ່ຍັງບໍ່ມີເຄສໃຊ້ຈະຖືກລຶບ (Function ຖືກລຶບນຳ)
-- Module ທີ່ມີເຄສໃຊ້ແລ້ວຈະຖືກປິດໃຊ້ງານແທນ ເພື່ອບໍ່ໃຫ້ເຄສເດີມເສຍຂໍ້ມູນ
-- ຣັນຊ້ຳໄດ້
-- =====================================================================
create temp table _keep_modules (name text primary key, ord int) on commit drop;
insert into _keep_modules values
  ('assets', 1), ('secretary', 2), ('accounting', 3), ('budget', 4),
  ('purchase', 5), ('finance', 6), ('expenses', 7), ('settings', 8);

delete from public.case_modules m
where lower(btrim(m.name)) not in (select name from _keep_modules)
  and not exists (select 1 from public.cases c where c.module_id = m.id);

update public.case_modules m
set is_active = false
where lower(btrim(m.name)) not in (select name from _keep_modules);

update public.case_modules m
set sort_order = k.ord
from _keep_modules k
where lower(btrim(m.name)) = k.name;

-- >>>>> 20261209001100_departments.sql
-- =====================================================================
-- Migration 1100: ລາຍຊື່ໜ່ວຍງານ (dropdown) ໃຫ້ Admin ເພີ່ມ/ແກ້/ປິດໃຊ້ງານໄດ້
-- cases.department / profiles.department ຍັງເກັບເປັນຂໍ້ຄວາມຄືເດີມ
-- (ປ່ຽນຊື່ ຫຼື ລຶບໜ່ວຍງານ ບໍ່ກະທົບເຄສເກົ່າ)
-- ເຄສທີ່ເລືອກ/ປ່ຽນໜ່ວຍງານໃໝ່ ຕ້ອງເປັນໜ່ວຍງານທີ່ເປີດໃຊ້ງານ
-- ຣັນຊ້ຳໄດ້
-- =====================================================================

create table if not exists public.departments (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(btrim(name)) between 1 and 120),
  sort_order  int not null default 0,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now()
);
create unique index if not exists departments_name_key on public.departments (lower(btrim(name)));

alter table public.departments enable row level security;

drop policy if exists departments_select_members on public.departments;
drop policy if exists departments_insert_admin   on public.departments;
drop policy if exists departments_update_admin   on public.departments;
drop policy if exists departments_delete_admin   on public.departments;
create policy departments_select_members on public.departments for select to authenticated using (public.is_active_member());
create policy departments_insert_admin   on public.departments for insert to authenticated with check (public.is_admin());
create policy departments_update_admin   on public.departments for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy departments_delete_admin   on public.departments for delete to authenticated using (public.is_admin());

revoke all on public.departments from anon;
grant select, insert, update, delete on public.departments to authenticated;
grant all privileges on public.departments to service_role;

-- ເຄສ: ຄ່າໃໝ່ຕ້ອງກົງກັບໜ່ວຍງານທີ່ເປີດໃຊ້ງານ (ຄ່າເດີມທີ່ບໍ່ປ່ຽນບໍ່ຖືກກວດ)
create or replace function public.cases_check_department()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.department is not null
     and (tg_op = 'INSERT' or new.department is distinct from old.department)
     and not exists (select 1 from public.departments d
                     where d.is_active and lower(btrim(d.name)) = lower(btrim(new.department))) then
    raise exception 'department must be active' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke execute on function public.cases_check_department() from public, anon, authenticated;

drop trigger if exists cases_check_department on public.cases;
create trigger cases_check_department
  before insert or update of department on public.cases
  for each row execute function public.cases_check_department();

-- ຂໍ້ມູນເລີ່ມຕົ້ນ (ບໍ່ຊ້ຳຖ້າມີແລ້ວ)
insert into public.departments (name, sort_order)
select v.name, v.ord
from (values
  ('Accounting', 1), ('Administration', 2), ('Budget', 3), ('Business Development', 4),
  ('Compliance Monitoring', 5), ('Finance', 6), ('Human Resource', 7), ('IT', 8),
  ('Legal', 9), ('Marketing', 10), ('Procurement', 11), ('Project Implementation', 12),
  ('Secretary', 13)
) as v(name, ord)
where not exists (select 1 from public.departments d where lower(btrim(d.name)) = lower(v.name));

-- >>>>> 20261209001200_companies.sql
-- =====================================================================
-- Migration 1200: BU & ບໍລິສັດ (dropdown) ໃຫ້ Admin ເພີ່ມ/ແກ້/ປິດໃຊ້ງານໄດ້
-- cases.company_id ອ້າງອີງ companies (ບໍ່ບັງຄັບເລືອກ)
-- ປ່ຽນຊື່ບໍລິສັດ ເຄສທີ່ໃຊ້ຢູ່ຈະສະແດງຊື່ໃໝ່; ລຶບບໍ່ໄດ້ຖ້າມີເຄສໃຊ້ (ໃຫ້ປິດໃຊ້ງານແທນ)
-- ຣັນຊ້ຳໄດ້
-- =====================================================================

create table if not exists public.companies (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(btrim(name)) between 1 and 200),
  sort_order  int not null default 0,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now()
);
create unique index if not exists companies_name_key on public.companies (lower(btrim(name)));

alter table public.cases add column if not exists company_id uuid;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'cases_company_id_fkey') then
    alter table public.cases add constraint cases_company_id_fkey
      foreign key (company_id) references public.companies (id) on delete restrict;
  end if;
end;
$$;
create index if not exists cases_company_idx on public.cases (company_id);

-- ເລືອກໄດ້ສະເພາະບໍລິສັດທີ່ເປີດໃຊ້ງານ (ຄ່າເດີມທີ່ບໍ່ປ່ຽນບໍ່ຖືກກວດ)
create or replace function public.cases_check_company()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.company_id is not null
     and (tg_op = 'INSERT' or new.company_id is distinct from old.company_id)
     and not exists (select 1 from public.companies c where c.id = new.company_id and c.is_active) then
    raise exception 'company must be active' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke execute on function public.cases_check_company() from public, anon, authenticated;

drop trigger if exists cases_check_company on public.cases;
create trigger cases_check_company
  before insert or update of company_id on public.cases
  for each row execute function public.cases_check_company();

-- RLS: ສະມາຊິກເບິ່ງໄດ້, ສະເພາະ Admin ເພີ່ມ/ແກ້/ລຶບ
alter table public.companies enable row level security;

drop policy if exists companies_select_members on public.companies;
drop policy if exists companies_insert_admin   on public.companies;
drop policy if exists companies_update_admin   on public.companies;
drop policy if exists companies_delete_admin   on public.companies;
create policy companies_select_members on public.companies for select to authenticated using (public.is_active_member());
create policy companies_insert_admin   on public.companies for insert to authenticated with check (public.is_admin());
create policy companies_update_admin   on public.companies for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy companies_delete_admin   on public.companies for delete to authenticated using (public.is_admin());

revoke all on public.companies from anon;
grant select, insert, update, delete on public.companies to authenticated;
grant all privileges on public.companies to service_role;

-- cases_report: ເພີ່ມຊື່ບໍລິສັດ (ຕໍ່ທ້າຍຄໍລຳເດີມ)
create or replace view public.cases_report
with (security_invoker = true) as
select
  c.id, c.case_number, c.received_date, c.title, c.reporter_name, c.department,
  cat.name as category_name, c.priority, c.status,
  a.full_name as assignee_name, c.due_date, c.resolution,
  (c.due_date < (now() at time zone 'Asia/Bangkok')::date
     and c.status not in ('resolved', 'closed', 'rejected')) as is_overdue,
  cr.full_name as created_by_name, c.created_at,
  up.full_name as updated_by_name, c.updated_at,
  c.category_id, c.assigned_to,
  m.name as module_name, f.name as function_name, c.module_id, c.function_id,
  co.name as company_name, c.company_id
from public.cases c
join public.case_categories cat on cat.id = c.category_id
left join public.profiles a  on a.id  = c.assigned_to
left join public.profiles cr on cr.id = c.created_by
left join public.profiles up on up.id = c.updated_by
left join public.case_modules m   on m.id = c.module_id
left join public.case_functions f on f.id = c.function_id
left join public.companies co     on co.id = c.company_id;

revoke all on public.cases_report from anon;
grant select on public.cases_report to authenticated;

-- ຂໍ້ມູນເລີ່ມຕົ້ນ (ບໍ່ຊ້ຳຖ້າມີແລ້ວ)
insert into public.companies (name, sort_order)
select v.name, v.ord
from (values
  ('Asia Investments and Financial Service Sole Co., Ltd.', 1),
  ('Best Telecom Co., Ltd', 2),
  ('Aviva Jewelry Co., Ltd.', 3),
  ('Best Warehouse company', 4),
  ('AIF Group-Consolidation', 5),
  ('"Café Amazon" Coffee Shop', 6),
  ('AIF FINTECH SOLUTION CO.,LTD', 7),
  ('AIF Precious Metal Import-Export Service Sole Co.Ltd.', 8),
  ('Aura Agriculture Sole Co., Ltd.', 9),
  ('KS and Associates Law Consulting Co., Ltd.', 10),
  ('KV Consultant and Accounting Service Sole Co.,Ltd', 11),
  ('KNK Community Hall', 12),
  ('Lao Crypto Mining Co., Ltd.', 13),
  ('Lao Digital Asset Exchange Center Co., Ltd', 14),
  ('ASL Construction Sole Co., Ltd.', 15),
  ('BSK Investment and Services Sole Co., Ltd.', 16),
  ('Kingnakone PTT Service', 17),
  ('Lao Connect Co., Ltd', 18),
  ('ALFA International Advisory Co., Ltd', 19),
  ('Boss House', 20),
  ('AIF Group Co.,Ltd', 21)
) as v(name, ord)
where not exists (select 1 from public.companies c where lower(btrim(c.name)) = lower(v.name));

-- >>>>> 20261209001300_dashboard_breakdowns.sql
-- =====================================================================
-- Migration 1300: Dashboard ແຍກຕາມ BU & ບໍລິສັດ, Module, ໜ່ວຍງານ
-- ເພີ່ມ by_company / by_module / by_department ໃນ dashboard_summary
-- (ລາຍການທີ່ id ຫຼື name ເປັນ null = ເຄສທີ່ບໍ່ໄດ້ລະບຸ)
-- ຕ້ອງຣັນ 0900 (Module) ແລະ 1200 (ບໍລິສັດ) ກ່ອນ; ຣັນຊ້ຳໄດ້
-- =====================================================================

create or replace function public.dashboard_summary(
  p_from date default null,
  p_to date default null,
  p_bucket text default 'month'
) returns jsonb
language plpgsql stable security invoker set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Asia/Bangkok')::date;
  v_result jsonb;
begin
  if p_bucket not in ('day', 'week', 'month') then
    raise exception 'invalid bucket: %', p_bucket using errcode = '22023';
  end if;

  with filtered as (
    select c.*, (c.status not in ('resolved', 'closed', 'rejected')) as is_open
    from public.cases c
    where (p_from is null or c.received_date >= p_from)
      and (p_to   is null or c.received_date <= p_to)
  )
  select jsonb_build_object(
    'generated_at', now(),
    'total',        (select count(*) from filtered),
    'by_status',    coalesce((select jsonb_object_agg(status, n) from (
                      select status, count(*) n from filtered group by status) s), '{}'::jsonb),
    'by_priority',  coalesce((select jsonb_object_agg(priority, n) from (
                      select priority, count(*) n from filtered group by priority) s), '{}'::jsonb),
    'overdue',      (select count(*) from filtered where due_date < v_today and is_open),
    'by_category',  coalesce((select jsonb_agg(jsonb_build_object('id', cat.id, 'name', cat.name, 'count', s.n) order by s.n desc)
                      from (select category_id, count(*) n from filtered group by category_id) s
                      join public.case_categories cat on cat.id = s.category_id), '[]'::jsonb),
    'by_assignee',  coalesce((select jsonb_agg(jsonb_build_object('id', s.assigned_to, 'name', coalesce(p.full_name, 'ยังไม่มอบหมาย'),
                                                                  'count', s.n, 'open', s.open_n) order by s.n desc)
                      from (select assigned_to, count(*) n, count(*) filter (where is_open) open_n
                            from filtered group by assigned_to) s
                      left join public.profiles p on p.id = s.assigned_to), '[]'::jsonb),
    'by_company',   coalesce((select jsonb_agg(jsonb_build_object('id', s.company_id, 'name', co.name,
                                                                  'count', s.n, 'open', s.open_n) order by s.n desc, co.name)
                      from (select company_id, count(*) n, count(*) filter (where is_open) open_n
                            from filtered group by company_id) s
                      left join public.companies co on co.id = s.company_id), '[]'::jsonb),
    'by_module',    coalesce((select jsonb_agg(jsonb_build_object('id', s.module_id, 'name', m.name,
                                                                  'count', s.n, 'open', s.open_n) order by s.n desc, m.name)
                      from (select module_id, count(*) n, count(*) filter (where is_open) open_n
                            from filtered group by module_id) s
                      left join public.case_modules m on m.id = s.module_id), '[]'::jsonb),
    'by_department', coalesce((select jsonb_agg(jsonb_build_object('name', s.dept, 'count', s.n, 'open', s.open_n)
                                                order by s.n desc, s.dept)
                      from (select nullif(btrim(department), '') dept, count(*) n, count(*) filter (where is_open) open_n
                            from filtered group by 1) s), '[]'::jsonb),
    'timeline',     coalesce((select jsonb_agg(jsonb_build_object('period', period, 'created', n) order by period)
                      from (select date_trunc(p_bucket, received_date)::date period, count(*) n
                            from filtered group by 1) s), '[]'::jsonb)
  ) into v_result;

  return v_result;
end;
$$;

revoke execute on function public.dashboard_summary(date, date, text) from public, anon;
grant  execute on function public.dashboard_summary(date, date, text) to authenticated;

-- >>>>> 20261214001400_cases_report_counts.sql
-- =====================================================================
-- Migration 1400: ຕາຕະລາງເຄສແບບລະອຽດ
-- ເພີ່ມ attachment_count (ຈຳນວນໄຟລ໌ແນບ) ແລະ note_count (ຈຳນວນບັນທຶກ)
-- ໃນ cases_report (ຕໍ່ທ້າຍຄໍລຳເດີມ, security_invoker ຄືເກົ່າ)
-- ຕ້ອງຣັນ 1200 (ບໍລິສັດ) ກ່ອນ; ຣັນຊ້ຳໄດ້
-- =====================================================================

create or replace view public.cases_report
with (security_invoker = true) as
select
  c.id, c.case_number, c.received_date, c.title, c.reporter_name, c.department,
  cat.name as category_name, c.priority, c.status,
  a.full_name as assignee_name, c.due_date, c.resolution,
  (c.due_date < (now() at time zone 'Asia/Bangkok')::date
     and c.status not in ('resolved', 'closed', 'rejected')) as is_overdue,
  cr.full_name as created_by_name, c.created_at,
  up.full_name as updated_by_name, c.updated_at,
  c.category_id, c.assigned_to,
  m.name as module_name, f.name as function_name, c.module_id, c.function_id,
  co.name as company_name, c.company_id,
  (select count(*)::int from public.case_attachments at where at.case_id = c.id) as attachment_count,
  (select count(*)::int from public.case_history h where h.case_id = c.id and h.action = 'note_added') as note_count
from public.cases c
join public.case_categories cat on cat.id = c.category_id
left join public.profiles a  on a.id  = c.assigned_to
left join public.profiles cr on cr.id = c.created_by
left join public.profiles up on up.id = c.updated_by
left join public.case_modules m   on m.id = c.module_id
left join public.case_functions f on f.id = c.function_id
left join public.companies co     on co.id = c.company_id;

revoke all on public.cases_report from anon;
grant select on public.cases_report to authenticated;

-- >>>>> 20261214001500_dashboard_details.sql
-- =====================================================================
-- Migration 1500: Dashboard ແບບລະອຽດ
-- ເພີ່ມໃນ dashboard_summary (ຄີເດີມຄືເກົ່າທັງໝົດ):
--   attention       : ເຄສທີ່ຕ້ອງຈັດການ (ທຸກເຄສທີ່ຍັງເປີດ ບໍ່ຂຶ້ນກັບຊ່ວງເວລາ)
--                     overdue / due_soon (ຄົບກຳນົດພາຍໃນ 3 ວັນ) / unassigned
--   resolution      : ເຄສທີ່ແກ້ໄຂແລ້ວໃນຊ່ວງ: resolved, avg_days, on_time, with_due
--   previous_total  : ຈຳນວນເຄສໃນຊ່ວງກ່ອນໜ້າ (ຄວາມຍາວເທົ່າກັນ) ຫຼື null
--   by_priority_open: ເຄສທີ່ຍັງເປີດ ແຍກຕາມລະດັບ
--   by_assignee[]   : ເພີ່ມ new / pending / in_progress
--   timeline[]      : ເພີ່ມ resolved (ຈຳນວນທີ່ແກ້ໄຂແລ້ວໃນຊ່ວງນັ້ນ)
-- ວັນທີ "ແກ້ໄຂແລ້ວ" = ຄັ້ງທຳອິດທີ່ສະຖານະປ່ຽນເປັນ resolved/closed ໃນປະຫວັດ
--   (ເຄສທີ່ສ້າງມາເປັນ resolved/closed ເລີຍ ໃຊ້ created_at)
-- ຕ້ອງຣັນ 1300 ກ່ອນ; ຣັນຊ້ຳໄດ້
-- =====================================================================

create or replace function public.dashboard_summary(
  p_from date default null,
  p_to date default null,
  p_bucket text default 'month'
) returns jsonb
language plpgsql stable security invoker set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Asia/Bangkok')::date;
  v_prev  bigint;
  v_result jsonb;
begin
  if p_bucket not in ('day', 'week', 'month') then
    raise exception 'invalid bucket: %', p_bucket using errcode = '22023';
  end if;

  if p_from is not null then
    select count(*) into v_prev from public.cases c
    where c.received_date >= p_from - (coalesce(p_to, v_today) - p_from + 1)
      and c.received_date < p_from;
  end if;

  with filtered as (
    select c.*, (c.status not in ('resolved', 'closed', 'rejected')) as is_open
    from public.cases c
    where (p_from is null or c.received_date >= p_from)
      and (p_to   is null or c.received_date <= p_to)
  ),
  open_all as (
    select c.* from public.cases c where c.status not in ('resolved', 'closed', 'rejected')
  ),
  done as (
    -- ວັນທີແກ້ໄຂແລ້ວຂອງທຸກເຄສທີ່ resolved/closed
    select c.id, c.received_date, c.due_date,
           (coalesce((select min(h.created_at) from public.case_history h
                      where h.case_id = c.id and h.action = 'status_changed'
                        and h.new_value ->> 'status' in ('resolved', 'closed')),
                     c.created_at) at time zone 'Asia/Bangkok')::date as done_on
    from public.cases c
    where c.status in ('resolved', 'closed')
  ),
  done_in_range as (
    select * from done
    where (p_from is null or done_on >= p_from)
      and (p_to   is null or done_on <= p_to)
  ),
  periods as (
    select date_trunc(p_bucket, received_date)::date period, count(*) created, 0::bigint resolved
    from filtered group by 1
    union all
    select date_trunc(p_bucket, done_on)::date, 0, count(*)
    from done_in_range group by 1
  )
  select jsonb_build_object(
    'generated_at', now(),
    'total',        (select count(*) from filtered),
    'previous_total', v_prev,
    'by_status',    coalesce((select jsonb_object_agg(status, n) from (
                      select status, count(*) n from filtered group by status) s), '{}'::jsonb),
    'by_priority',  coalesce((select jsonb_object_agg(priority, n) from (
                      select priority, count(*) n from filtered group by priority) s), '{}'::jsonb),
    'by_priority_open', coalesce((select jsonb_object_agg(priority, n) from (
                      select priority, count(*) n from filtered where is_open group by priority) s), '{}'::jsonb),
    'overdue',      (select count(*) from filtered where due_date < v_today and is_open),
    'attention',    jsonb_build_object(
                      'overdue',    (select count(*) from open_all where due_date < v_today),
                      'due_soon',   (select count(*) from open_all where due_date between v_today and v_today + 3),
                      'unassigned', (select count(*) from open_all where assigned_to is null)),
    'resolution',   (select jsonb_build_object(
                      'resolved', count(*),
                      'avg_days', round(avg(greatest(done_on - received_date, 0))::numeric, 1),
                      'with_due', count(*) filter (where due_date is not null),
                      'on_time',  count(*) filter (where due_date is not null and done_on <= due_date))
                     from done_in_range),
    'by_category',  coalesce((select jsonb_agg(jsonb_build_object('id', cat.id, 'name', cat.name, 'count', s.n) order by s.n desc)
                      from (select category_id, count(*) n from filtered group by category_id) s
                      join public.case_categories cat on cat.id = s.category_id), '[]'::jsonb),
    'by_assignee',  coalesce((select jsonb_agg(jsonb_build_object('id', s.assigned_to, 'name', coalesce(p.full_name, 'ยังไม่มอบหมาย'),
                                                                  'count', s.n, 'open', s.open_n,
                                                                  'new', s.new_n, 'pending', s.pending_n, 'in_progress', s.progress_n)
                                                order by s.n desc)
                      from (select assigned_to, count(*) n, count(*) filter (where is_open) open_n,
                                   count(*) filter (where status = 'new') new_n,
                                   count(*) filter (where status = 'pending') pending_n,
                                   count(*) filter (where status = 'in_progress') progress_n
                            from filtered group by assigned_to) s
                      left join public.profiles p on p.id = s.assigned_to), '[]'::jsonb),
    'by_company',   coalesce((select jsonb_agg(jsonb_build_object('id', s.company_id, 'name', co.name,
                                                                  'count', s.n, 'open', s.open_n) order by s.n desc, co.name)
                      from (select company_id, count(*) n, count(*) filter (where is_open) open_n
                            from filtered group by company_id) s
                      left join public.companies co on co.id = s.company_id), '[]'::jsonb),
    'by_module',    coalesce((select jsonb_agg(jsonb_build_object('id', s.module_id, 'name', m.name,
                                                                  'count', s.n, 'open', s.open_n) order by s.n desc, m.name)
                      from (select module_id, count(*) n, count(*) filter (where is_open) open_n
                            from filtered group by module_id) s
                      left join public.case_modules m on m.id = s.module_id), '[]'::jsonb),
    'by_department', coalesce((select jsonb_agg(jsonb_build_object('name', s.dept, 'count', s.n, 'open', s.open_n)
                                                order by s.n desc, s.dept)
                      from (select nullif(btrim(department), '') dept, count(*) n, count(*) filter (where is_open) open_n
                            from filtered group by 1) s), '[]'::jsonb),
    'timeline',     coalesce((select jsonb_agg(jsonb_build_object('period', period, 'created', created, 'resolved', resolved) order by period)
                      from (select period, sum(created)::int created, sum(resolved)::int resolved
                            from periods group by period) s), '[]'::jsonb)
  ) into v_result;

  return v_result;
end;
$$;

revoke execute on function public.dashboard_summary(date, date, text) from public, anon;
grant  execute on function public.dashboard_summary(date, date, text) to authenticated;

-- >>>>> 20261214001600_dashboard_tables.sql
-- =====================================================================
-- Migration 1600: Dashboard ແບບຕົວເລກ + ຕາຕະລາງ
-- ເພີ່ມໃນ dashboard_summary (ຄີເດີມຄືເກົ່າທັງໝົດ):
--   by_assignee[].overdue : ເຄສທີ່ຍັງເປີດ ແລະ ກາຍກຳນົດແລ້ວ ຂອງແຕ່ລະຄົນ
--   by_category[].open    : ເຄສທີ່ຍັງເປີດ ແຍກຕາມປະເພດ
-- ຕ້ອງຣັນ 1500 ກ່ອນ; ຣັນຊ້ຳໄດ້
-- =====================================================================

create or replace function public.dashboard_summary(
  p_from date default null,
  p_to date default null,
  p_bucket text default 'month'
) returns jsonb
language plpgsql stable security invoker set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Asia/Bangkok')::date;
  v_prev  bigint;
  v_result jsonb;
begin
  if p_bucket not in ('day', 'week', 'month') then
    raise exception 'invalid bucket: %', p_bucket using errcode = '22023';
  end if;

  if p_from is not null then
    select count(*) into v_prev from public.cases c
    where c.received_date >= p_from - (coalesce(p_to, v_today) - p_from + 1)
      and c.received_date < p_from;
  end if;

  with filtered as (
    select c.*, (c.status not in ('resolved', 'closed', 'rejected')) as is_open
    from public.cases c
    where (p_from is null or c.received_date >= p_from)
      and (p_to   is null or c.received_date <= p_to)
  ),
  open_all as (
    select c.* from public.cases c where c.status not in ('resolved', 'closed', 'rejected')
  ),
  done as (
    -- ວັນທີແກ້ໄຂແລ້ວຂອງທຸກເຄສທີ່ resolved/closed
    select c.id, c.received_date, c.due_date,
           (coalesce((select min(h.created_at) from public.case_history h
                      where h.case_id = c.id and h.action = 'status_changed'
                        and h.new_value ->> 'status' in ('resolved', 'closed')),
                     c.created_at) at time zone 'Asia/Bangkok')::date as done_on
    from public.cases c
    where c.status in ('resolved', 'closed')
  ),
  done_in_range as (
    select * from done
    where (p_from is null or done_on >= p_from)
      and (p_to   is null or done_on <= p_to)
  ),
  periods as (
    select date_trunc(p_bucket, received_date)::date period, count(*) created, 0::bigint resolved
    from filtered group by 1
    union all
    select date_trunc(p_bucket, done_on)::date, 0, count(*)
    from done_in_range group by 1
  )
  select jsonb_build_object(
    'generated_at', now(),
    'total',        (select count(*) from filtered),
    'previous_total', v_prev,
    'by_status',    coalesce((select jsonb_object_agg(status, n) from (
                      select status, count(*) n from filtered group by status) s), '{}'::jsonb),
    'by_priority',  coalesce((select jsonb_object_agg(priority, n) from (
                      select priority, count(*) n from filtered group by priority) s), '{}'::jsonb),
    'by_priority_open', coalesce((select jsonb_object_agg(priority, n) from (
                      select priority, count(*) n from filtered where is_open group by priority) s), '{}'::jsonb),
    'overdue',      (select count(*) from filtered where due_date < v_today and is_open),
    'attention',    jsonb_build_object(
                      'overdue',    (select count(*) from open_all where due_date < v_today),
                      'due_soon',   (select count(*) from open_all where due_date between v_today and v_today + 3),
                      'unassigned', (select count(*) from open_all where assigned_to is null)),
    'resolution',   (select jsonb_build_object(
                      'resolved', count(*),
                      'avg_days', round(avg(greatest(done_on - received_date, 0))::numeric, 1),
                      'with_due', count(*) filter (where due_date is not null),
                      'on_time',  count(*) filter (where due_date is not null and done_on <= due_date))
                     from done_in_range),
    'by_category',  coalesce((select jsonb_agg(jsonb_build_object('id', cat.id, 'name', cat.name, 'count', s.n, 'open', s.open_n) order by s.n desc)
                      from (select category_id, count(*) n, count(*) filter (where is_open) open_n
                            from filtered group by category_id) s
                      join public.case_categories cat on cat.id = s.category_id), '[]'::jsonb),
    'by_assignee',  coalesce((select jsonb_agg(jsonb_build_object('id', s.assigned_to, 'name', coalesce(p.full_name, 'ยังไม่มอบหมาย'),
                                                                  'count', s.n, 'open', s.open_n,
                                                                  'new', s.new_n, 'pending', s.pending_n, 'in_progress', s.progress_n,
                                                                  'overdue', s.over_n)
                                                order by s.n desc)
                      from (select assigned_to, count(*) n, count(*) filter (where is_open) open_n,
                                   count(*) filter (where status = 'new') new_n,
                                   count(*) filter (where status = 'pending') pending_n,
                                   count(*) filter (where status = 'in_progress') progress_n,
                                   count(*) filter (where is_open and due_date < v_today) over_n
                            from filtered group by assigned_to) s
                      left join public.profiles p on p.id = s.assigned_to), '[]'::jsonb),
    'by_company',   coalesce((select jsonb_agg(jsonb_build_object('id', s.company_id, 'name', co.name,
                                                                  'count', s.n, 'open', s.open_n) order by s.n desc, co.name)
                      from (select company_id, count(*) n, count(*) filter (where is_open) open_n
                            from filtered group by company_id) s
                      left join public.companies co on co.id = s.company_id), '[]'::jsonb),
    'by_module',    coalesce((select jsonb_agg(jsonb_build_object('id', s.module_id, 'name', m.name,
                                                                  'count', s.n, 'open', s.open_n) order by s.n desc, m.name)
                      from (select module_id, count(*) n, count(*) filter (where is_open) open_n
                            from filtered group by module_id) s
                      left join public.case_modules m on m.id = s.module_id), '[]'::jsonb),
    'by_department', coalesce((select jsonb_agg(jsonb_build_object('name', s.dept, 'count', s.n, 'open', s.open_n)
                                                order by s.n desc, s.dept)
                      from (select nullif(btrim(department), '') dept, count(*) n, count(*) filter (where is_open) open_n
                            from filtered group by 1) s), '[]'::jsonb),
    'timeline',     coalesce((select jsonb_agg(jsonb_build_object('period', period, 'created', created, 'resolved', resolved) order by period)
                      from (select period, sum(created)::int created, sum(resolved)::int resolved
                            from periods group by period) s), '[]'::jsonb)
  ) into v_result;

  return v_result;
end;
$$;

revoke execute on function public.dashboard_summary(date, date, text) from public, anon;
grant  execute on function public.dashboard_summary(date, date, text) to authenticated;

-- >>>>> 20261215001700_dashboard_resolved_dates.sql
-- =====================================================================
-- Migration 1700: ວັນທີ "ແກ້ໄຂແລ້ວ" ຂອງເຄສທີ່ບໍ່ມີປະຫວັດການປ່ຽນສະຖານະ
-- ເຄສທີ່ນຳເຂົ້າຈາກ Excel ຫຼື ສ້າງພ້ອມສະຖານະ ແກ້ໄຂແລ້ວ/ປິດເຄສ ບໍ່ມີ status_changed ໃນປະຫວັດ
-- ເດີມໃຊ້ວັນທີບັນທຶກເຂົ້າລະບົບແທນ ເຮັດໃຫ້ແທ່ງ "ແກ້ໄຂແລ້ວ" ໄປກອງຢູ່ວັນທີນຳເຂົ້າ
--   timeline / resolved : ໃຊ້ວັນທີຮັບເລື່ອງແທນ
--   on_time / with_due / avg_days : ຄິດສະເພາະເຄສທີ່ຮູ້ວັນທີແກ້ໄຂແທ້ (ມີໃນປະຫວັດ)
-- ແກ້ໄຂສະເພາະ function ບໍ່ແຕະຂໍ້ມູນເຄສ; ຕ້ອງຣັນ 1600 ກ່ອນ; ຣັນຊ້ຳໄດ້
-- =====================================================================

create or replace function public.dashboard_summary(
  p_from date default null,
  p_to date default null,
  p_bucket text default 'month'
) returns jsonb
language plpgsql stable security invoker set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Asia/Bangkok')::date;
  v_prev  bigint;
  v_result jsonb;
begin
  if p_bucket not in ('day', 'week', 'month') then
    raise exception 'invalid bucket: %', p_bucket using errcode = '22023';
  end if;

  if p_from is not null then
    select count(*) into v_prev from public.cases c
    where c.received_date >= p_from - (coalesce(p_to, v_today) - p_from + 1)
      and c.received_date < p_from;
  end if;

  with filtered as (
    select c.*, (c.status not in ('resolved', 'closed', 'rejected')) as is_open
    from public.cases c
    where (p_from is null or c.received_date >= p_from)
      and (p_to   is null or c.received_date <= p_to)
  ),
  open_all as (
    select c.* from public.cases c where c.status not in ('resolved', 'closed', 'rejected')
  ),
  done_raw as (
    -- ວັນທີແກ້ໄຂແລ້ວ: ຄັ້ງທຳອິດທີ່ປ່ຽນສະຖານະເປັນ resolved/closed ໃນປະຫວັດ
    select c.id, c.received_date, c.due_date,
           (select min(h.created_at) from public.case_history h
             where h.case_id = c.id and h.action = 'status_changed'
               and h.new_value ->> 'status' in ('resolved', 'closed')) as first_done
    from public.cases c
    where c.status in ('resolved', 'closed')
  ),
  done as (
    -- ເຄສທີ່ບໍ່ມີປະຫວັດການປ່ຽນສະຖານະ (ນຳເຂົ້າຈາກ Excel ຫຼື ສ້າງພ້ອມສະຖານະແກ້ໄຂແລ້ວ)
    -- ນັບວ່າແກ້ໄຂໃນວັນທີຮັບເລື່ອງ (ແທນວັນທີບັນທຶກເຂົ້າລະບົບ) ແລະ ບໍ່ນຳໄປຄິດ ສຳເລັດຕາມກຳນົດ / ຈຳນວນວັນສະເລ່ຍ
    select id, received_date, due_date,
           coalesce((first_done at time zone 'Asia/Bangkok')::date, received_date) as done_on,
           first_done is not null as known
    from done_raw
  ),
  done_in_range as (
    select * from done
    where (p_from is null or done_on >= p_from)
      and (p_to   is null or done_on <= p_to)
  ),
  periods as (
    select date_trunc(p_bucket, received_date)::date period, count(*) created, 0::bigint resolved
    from filtered group by 1
    union all
    select date_trunc(p_bucket, done_on)::date, 0, count(*)
    from done_in_range group by 1
  )
  select jsonb_build_object(
    'generated_at', now(),
    'total',        (select count(*) from filtered),
    'previous_total', v_prev,
    'by_status',    coalesce((select jsonb_object_agg(status, n) from (
                      select status, count(*) n from filtered group by status) s), '{}'::jsonb),
    'by_priority',  coalesce((select jsonb_object_agg(priority, n) from (
                      select priority, count(*) n from filtered group by priority) s), '{}'::jsonb),
    'by_priority_open', coalesce((select jsonb_object_agg(priority, n) from (
                      select priority, count(*) n from filtered where is_open group by priority) s), '{}'::jsonb),
    'overdue',      (select count(*) from filtered where due_date < v_today and is_open),
    'attention',    jsonb_build_object(
                      'overdue',    (select count(*) from open_all where due_date < v_today),
                      'due_soon',   (select count(*) from open_all where due_date between v_today and v_today + 3),
                      'unassigned', (select count(*) from open_all where assigned_to is null)),
    'resolution',   (select jsonb_build_object(
                      'resolved', count(*),
                      'avg_days', round((avg(greatest(done_on - received_date, 0)) filter (where known))::numeric, 1),
                      'with_due', count(*) filter (where known and due_date is not null),
                      'on_time',  count(*) filter (where known and due_date is not null and done_on <= due_date))
                     from done_in_range),
    'by_category',  coalesce((select jsonb_agg(jsonb_build_object('id', cat.id, 'name', cat.name, 'count', s.n, 'open', s.open_n) order by s.n desc)
                      from (select category_id, count(*) n, count(*) filter (where is_open) open_n
                            from filtered group by category_id) s
                      join public.case_categories cat on cat.id = s.category_id), '[]'::jsonb),
    'by_assignee',  coalesce((select jsonb_agg(jsonb_build_object('id', s.assigned_to, 'name', coalesce(p.full_name, 'ยังไม่มอบหมาย'),
                                                                  'count', s.n, 'open', s.open_n,
                                                                  'new', s.new_n, 'pending', s.pending_n, 'in_progress', s.progress_n,
                                                                  'overdue', s.over_n)
                                                order by s.n desc)
                      from (select assigned_to, count(*) n, count(*) filter (where is_open) open_n,
                                   count(*) filter (where status = 'new') new_n,
                                   count(*) filter (where status = 'pending') pending_n,
                                   count(*) filter (where status = 'in_progress') progress_n,
                                   count(*) filter (where is_open and due_date < v_today) over_n
                            from filtered group by assigned_to) s
                      left join public.profiles p on p.id = s.assigned_to), '[]'::jsonb),
    'by_company',   coalesce((select jsonb_agg(jsonb_build_object('id', s.company_id, 'name', co.name,
                                                                  'count', s.n, 'open', s.open_n) order by s.n desc, co.name)
                      from (select company_id, count(*) n, count(*) filter (where is_open) open_n
                            from filtered group by company_id) s
                      left join public.companies co on co.id = s.company_id), '[]'::jsonb),
    'by_module',    coalesce((select jsonb_agg(jsonb_build_object('id', s.module_id, 'name', m.name,
                                                                  'count', s.n, 'open', s.open_n) order by s.n desc, m.name)
                      from (select module_id, count(*) n, count(*) filter (where is_open) open_n
                            from filtered group by module_id) s
                      left join public.case_modules m on m.id = s.module_id), '[]'::jsonb),
    'by_department', coalesce((select jsonb_agg(jsonb_build_object('name', s.dept, 'count', s.n, 'open', s.open_n)
                                                order by s.n desc, s.dept)
                      from (select nullif(btrim(department), '') dept, count(*) n, count(*) filter (where is_open) open_n
                            from filtered group by 1) s), '[]'::jsonb),
    'timeline',     coalesce((select jsonb_agg(jsonb_build_object('period', period, 'created', created, 'resolved', resolved) order by period)
                      from (select period, sum(created)::int created, sum(resolved)::int resolved
                            from periods group by period) s), '[]'::jsonb)
  ) into v_result;

  return v_result;
end;
$$;

revoke execute on function public.dashboard_summary(date, date, text) from public, anon;
grant  execute on function public.dashboard_summary(date, date, text) to authenticated;

-- >>>>> 20261216001800_trash.sql
-- =====================================================================
-- Migration 1800: ຖັງຂີ້ເຫຍື້ອ (soft delete) ສຳລັບເຄສ ແລະ ໄຟລ໌ແນບ
--   - ລຶບ = ໝາຍ deleted_at ແລ້ວເຊື່ອງ (RLS) ຕົວໄຟລ໌ໃນ Storage ຍັງຢູ່
--   - Admin ກູ້ຄືນ ຫຼື ລຶບຖາວອນໄດ້ຈາກໜ້າຖັງຂີ້ເຫຍື້ອ
--   - ລາຍການທີ່ຢູ່ໃນຖັງເກີນ 30 ວັນ ຖືກລຶບຖາວອນເມື່ອ Admin ເປີດລະບົບ
--     (purge_expired_trash ຄືນລາຍຊື່ໄຟລ໌ໃຫ້ client ລຶບອອກຈາກ Storage)
-- Dashboard / ລາຍງານ / cases_report ເປັນ security invoker ຈຶ່ງບໍ່ນັບລາຍການໃນຖັງເອງ
-- ຕ້ອງຣັນ 1700 ກ່ອນ; ຣັນຊ້ຳໄດ້
-- =====================================================================

alter table public.cases
  add column if not exists deleted_at timestamptz,
  add column if not exists deleted_by uuid references public.profiles (id) on delete set null;
alter table public.case_attachments
  add column if not exists deleted_at timestamptz,
  add column if not exists deleted_by uuid references public.profiles (id) on delete set null;

create index if not exists cases_deleted_at_idx on public.cases (deleted_at) where deleted_at is not null;
create index if not exists case_attachments_deleted_at_idx on public.case_attachments (deleted_at) where deleted_at is not null;

-- ປະຫວັດ: ເພີ່ມ ກູ້ຄືນເຄສ / ລຶບຖາວອນ / ກູ້ຄືນໄຟລ໌ແນບ
alter table public.case_history drop constraint if exists case_history_action_check;
alter table public.case_history add constraint case_history_action_check check (action in (
  'created', 'updated', 'status_changed', 'assigned', 'note_added',
  'attachment_added', 'attachment_deleted', 'deleted',
  'restored', 'purged', 'attachment_restored'));

-- ---------------------------------------------------------------------
-- ກັນ client ແກ້ deleted_at ເອງ ແລະ ກັນແກ້ເຄສທີ່ຢູ່ໃນຖັງ
-- ມີແຕ່ function ຂອງຖັງ (ຕັ້ງ app.trash_op = on) ທີ່ປ່ຽນໄດ້
-- ---------------------------------------------------------------------
create or replace function public.cases_trash_guard()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if coalesce(current_setting('app.trash_op', true), '') = 'on' then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.deleted_at := null;
    new.deleted_by := null;
    return new;
  end if;
  if old.deleted_at is not null then
    raise exception 'case is in the trash' using errcode = 'P0002';
  end if;
  new.deleted_at := old.deleted_at;
  new.deleted_by := old.deleted_by;
  return new;
end;
$$;
revoke execute on function public.cases_trash_guard() from public, anon, authenticated;

drop trigger if exists cases_trash_guard on public.cases;
create trigger cases_trash_guard
  before insert or update on public.cases
  for each row execute function public.cases_trash_guard();

-- ไฟล์แนบใหม่ไม่อยู่ในถัง (client ส่ง deleted_at มาเองไม่ได้)
create or replace function public.case_attachments_before_insert()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  new.created_at := now();
  new.deleted_at := null;
  new.deleted_by := null;
  if auth.uid() is not null then
    new.uploaded_by := auth.uid();
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- cases_audit: ບໍ່ບັນທຶກ 'updated' ຕອນຍ້າຍເຂົ້າ/ອອກຖັງ (function ຂອງຖັງບັນທຶກເອງ)
-- ການລຶບແຖວຈິງຂອງເຄສທີ່ຢູ່ໃນຖັງ ບັນທຶກເປັນ 'purged'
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
    values (null, old.case_number, auth.uid(),
            case when old.deleted_at is not null then 'purged' else 'deleted' end,
            to_jsonb(old) || jsonb_build_object('attachments',
              coalesce((select jsonb_agg(jsonb_build_object('file_name', a.file_name, 'file_path', a.file_path))
                        from public.case_attachments a where a.case_id = old.id), '[]'::jsonb)),
            v_note);
    return old;
  end if;

  -- UPDATE
  if coalesce(current_setting('app.trash_op', true), '') = 'on' then
    return new;
  end if;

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
    and n.key not in ('status', 'assigned_to', 'updated_at', 'updated_by', 'deleted_at', 'deleted_by');

  if v_new is not null then
    insert into public.case_history (case_id, case_number, changed_by, action, old_value, new_value, note)
    values (new.id, new.case_number, v_actor, 'updated', v_old, v_new, v_note);
  end if;

  return new;
end;
$$;

-- ไฟล์แนบ: ลบแถวจริงของไฟล์ที่อยู่ในถังแล้ว ไม่ต้องบันทึกซ้ำ (บันทึกไว้ตอนย้ายเข้าถัง)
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

  if old.deleted_at is not null then
    return old;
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

-- ---------------------------------------------------------------------
-- RLS: ລາຍການໃນຖັງບໍ່ປາກົດໃຫ້ໃຜເຫັນ (Admin ເບິ່ງຜ່ານ list_trash)
-- ---------------------------------------------------------------------
drop policy if exists cases_select_members on public.cases;
create policy cases_select_members on public.cases
  for select to authenticated
  using (public.is_active_member() and deleted_at is null);

drop policy if exists cases_update_members on public.cases;
create policy cases_update_members on public.cases
  for update to authenticated
  using (public.is_active_member() and deleted_at is null)
  with check (public.is_active_member());

drop policy if exists attachments_select_members on public.case_attachments;
create policy attachments_select_members on public.case_attachments
  for select to authenticated
  using (
    public.is_active_member()
    and deleted_at is null
    and exists (select 1 from public.cases c where c.id = case_id)
  );

-- ---------------------------------------------------------------------
-- Functions ຂອງຖັງຂີ້ເຫຍື້ອ
-- ---------------------------------------------------------------------

-- ຍ້າຍເຄສເຂົ້າຖັງ (Admin)
create or replace function public.trash_case(p_case_id uuid)
returns text language plpgsql security definer set search_path = ''
as $$
declare
  v_row public.cases;
begin
  if not public.is_admin() then
    raise exception 'not permitted' using errcode = '42501';
  end if;
  perform set_config('app.trash_op', 'on', true);
  update public.cases set deleted_at = now(), deleted_by = auth.uid()
   where id = p_case_id and deleted_at is null
  returning * into v_row;
  perform set_config('app.trash_op', '', true);
  if v_row.id is null then
    raise exception 'case not found' using errcode = 'P0002';
  end if;

  insert into public.case_history (case_id, case_number, changed_by, action, old_value)
  values (v_row.id, v_row.case_number, auth.uid(), 'deleted',
          to_jsonb(v_row) || jsonb_build_object('attachments',
            coalesce((select jsonb_agg(jsonb_build_object('file_name', a.file_name, 'file_path', a.file_path))
                      from public.case_attachments a where a.case_id = v_row.id and a.deleted_at is null), '[]'::jsonb)));
  return v_row.case_number;
end;
$$;

-- ກູ້ຄືນເຄສ (Admin)
create or replace function public.restore_case(p_case_id uuid)
returns text language plpgsql security definer set search_path = ''
as $$
declare
  v_row public.cases;
begin
  if not public.is_admin() then
    raise exception 'not permitted' using errcode = '42501';
  end if;
  perform set_config('app.trash_op', 'on', true);
  update public.cases set deleted_at = null, deleted_by = null
   where id = p_case_id and deleted_at is not null
  returning * into v_row;
  perform set_config('app.trash_op', '', true);
  if v_row.id is null then
    raise exception 'case not found in trash' using errcode = 'P0002';
  end if;

  insert into public.case_history (case_id, case_number, changed_by, action, new_value)
  values (v_row.id, v_row.case_number, auth.uid(), 'restored', jsonb_build_object('title', v_row.title));
  return v_row.case_number;
end;
$$;

-- ຍ້າຍໄຟລ໌ແນບເຂົ້າຖັງ (Admin ຫຼື ຜູ້ອັບໂຫຼດ)
create or replace function public.trash_attachment(p_id uuid)
returns text language plpgsql security definer set search_path = ''
as $$
declare
  v_att public.case_attachments;
  v_case_number text;
begin
  if not public.is_active_member() then
    raise exception 'not permitted' using errcode = '42501';
  end if;
  select a.* into v_att from public.case_attachments a
   where a.id = p_id and a.deleted_at is null;
  select c.case_number into v_case_number from public.cases c
   where c.id = v_att.case_id and c.deleted_at is null;
  if v_att.id is null or v_case_number is null then
    raise exception 'attachment not found' using errcode = 'P0002';
  end if;
  if not (public.is_admin() or v_att.uploaded_by = auth.uid()) then
    raise exception 'not permitted' using errcode = '42501';
  end if;

  update public.case_attachments set deleted_at = now(), deleted_by = auth.uid() where id = p_id;
  insert into public.case_history (case_id, case_number, changed_by, action, old_value)
  values (v_att.case_id, v_case_number, auth.uid(), 'attachment_deleted',
          jsonb_build_object('file_name', v_att.file_name, 'file_path', v_att.file_path));
  return v_att.file_name;
end;
$$;

-- ກູ້ຄືນໄຟລ໌ແນບ (Admin) — ຖ້າເຄສຢູ່ໃນຖັງ ຕ້ອງກູ້ເຄສກ່ອນ
create or replace function public.restore_attachment(p_id uuid)
returns text language plpgsql security definer set search_path = ''
as $$
declare
  v_att public.case_attachments;
  v_case_number text;
begin
  if not public.is_admin() then
    raise exception 'not permitted' using errcode = '42501';
  end if;
  select a.* into v_att from public.case_attachments a
   where a.id = p_id and a.deleted_at is not null;
  if v_att.id is null then
    raise exception 'attachment not found in trash' using errcode = 'P0002';
  end if;
  select c.case_number into v_case_number from public.cases c
   where c.id = v_att.case_id and c.deleted_at is null;
  if v_case_number is null then
    raise exception 'restore the case first' using errcode = 'P0002';
  end if;

  update public.case_attachments set deleted_at = null, deleted_by = null where id = p_id;
  insert into public.case_history (case_id, case_number, changed_by, action, new_value)
  values (v_att.case_id, v_case_number, auth.uid(), 'attachment_restored',
          jsonb_build_object('file_name', v_att.file_name, 'file_path', v_att.file_path));
  return v_att.file_name;
end;
$$;

-- ລາຍການໃນຖັງ (Admin): ເຄສ + ໄຟລ໌ແນບທີ່ຖືກລຶບເອງ (ເຄສຍັງຢູ່)
create or replace function public.list_trash()
returns table (
  kind text, id uuid, case_id uuid, case_number text, label text,
  file_type text, file_size bigint, file_count int,
  deleted_at timestamptz, deleted_by_name text
)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'not permitted' using errcode = '42501';
  end if;
  return query
  select 'case'::text, c.id, c.id, c.case_number, c.title,
         null::text,
         (select coalesce(sum(a.file_size), 0)::bigint from public.case_attachments a where a.case_id = c.id),
         (select count(*)::int from public.case_attachments a where a.case_id = c.id),
         c.deleted_at, p.full_name
    from public.cases c
    left join public.profiles p on p.id = c.deleted_by
   where c.deleted_at is not null
  union all
  select 'attachment'::text, a.id, a.case_id, c.case_number, a.file_name,
         a.file_type, a.file_size, 1,
         a.deleted_at, p.full_name
    from public.case_attachments a
    join public.cases c on c.id = a.case_id and c.deleted_at is null
    left join public.profiles p on p.id = a.deleted_by
   where a.deleted_at is not null
  order by 9 desc;
end;
$$;

-- ລຶບຖາວອນ 1 ລາຍການ (Admin) ຄືນ path ຂອງໄຟລ໌ໃຫ້ client ລຶບອອກຈາກ Storage
create or replace function public.purge_trash(p_kind text, p_id uuid)
returns text[] language plpgsql security definer set search_path = ''
as $$
declare
  v_paths text[];
begin
  if not public.is_admin() then
    raise exception 'not permitted' using errcode = '42501';
  end if;
  if p_kind = 'case' then
    if not exists (select 1 from public.cases c where c.id = p_id and c.deleted_at is not null) then
      raise exception 'case not found in trash' using errcode = 'P0002';
    end if;
    select coalesce(array_agg(a.file_path), '{}') into v_paths
      from public.case_attachments a where a.case_id = p_id;
    delete from public.cases where id = p_id;
  elsif p_kind = 'attachment' then
    delete from public.case_attachments
     where id = p_id and deleted_at is not null
    returning array[file_path] into v_paths;
    if v_paths is null then
      raise exception 'attachment not found in trash' using errcode = 'P0002';
    end if;
  else
    raise exception 'invalid kind: %', p_kind using errcode = '22023';
  end if;
  return v_paths;
end;
$$;

-- ລຶບຖາວອນທຸກລາຍການທີ່ຢູ່ໃນຖັງເກີນ p_days ວັນ (Admin)
create or replace function public.purge_expired_trash(p_days int default 30)
returns text[] language plpgsql security definer set search_path = ''
as $$
declare
  v_cut   timestamptz := now() - make_interval(days => greatest(p_days, 1));
  v_paths text[];
  v_more  text[];
begin
  if not public.is_admin() then
    raise exception 'not permitted' using errcode = '42501';
  end if;
  with gone as (
    delete from public.case_attachments a
     where a.deleted_at < v_cut
       and not exists (select 1 from public.cases c where c.id = a.case_id and c.deleted_at is not null)
    returning a.file_path
  )
  select coalesce(array_agg(file_path), '{}') into v_paths from gone;

  select coalesce(array_agg(a.file_path), '{}') into v_more
    from public.case_attachments a
    join public.cases c on c.id = a.case_id
   where c.deleted_at < v_cut;
  delete from public.cases where deleted_at < v_cut;

  return v_paths || v_more;
end;
$$;

revoke execute on function public.trash_case(uuid)              from public, anon;
revoke execute on function public.restore_case(uuid)            from public, anon;
revoke execute on function public.trash_attachment(uuid)        from public, anon;
revoke execute on function public.restore_attachment(uuid)      from public, anon;
revoke execute on function public.list_trash()                  from public, anon;
revoke execute on function public.purge_trash(text, uuid)       from public, anon;
revoke execute on function public.purge_expired_trash(int)      from public, anon;
grant  execute on function public.trash_case(uuid)              to authenticated;
grant  execute on function public.restore_case(uuid)            to authenticated;
grant  execute on function public.trash_attachment(uuid)        to authenticated;
grant  execute on function public.restore_attachment(uuid)      to authenticated;
grant  execute on function public.list_trash()                  to authenticated;
grant  execute on function public.purge_trash(text, uuid)       to authenticated;
grant  execute on function public.purge_expired_trash(int)      to authenticated;

-- >>>>> seed.sql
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

commit;
