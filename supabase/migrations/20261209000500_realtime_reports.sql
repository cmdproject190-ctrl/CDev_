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
