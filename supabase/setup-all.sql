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
