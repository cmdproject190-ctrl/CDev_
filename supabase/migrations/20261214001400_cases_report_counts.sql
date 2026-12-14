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
