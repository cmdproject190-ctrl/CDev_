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
