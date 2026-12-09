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
