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
