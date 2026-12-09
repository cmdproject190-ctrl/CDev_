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
