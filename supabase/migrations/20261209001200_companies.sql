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
