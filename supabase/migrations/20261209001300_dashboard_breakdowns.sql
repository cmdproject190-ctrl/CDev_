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
