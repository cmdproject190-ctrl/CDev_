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
