-- =====================================================================
-- Migration 1800: ຖັງຂີ້ເຫຍື້ອ (soft delete) ສຳລັບເຄສ ແລະ ໄຟລ໌ແນບ
--   - ລຶບ = ໝາຍ deleted_at ແລ້ວເຊື່ອງ (RLS) ຕົວໄຟລ໌ໃນ Storage ຍັງຢູ່
--   - Admin ກູ້ຄືນ ຫຼື ລຶບຖາວອນໄດ້ຈາກໜ້າຖັງຂີ້ເຫຍື້ອ
--   - ລາຍການທີ່ຢູ່ໃນຖັງເກີນ 30 ວັນ ຖືກລຶບຖາວອນເມື່ອ Admin ເປີດລະບົບ
--     (purge_expired_trash ຄືນລາຍຊື່ໄຟລ໌ໃຫ້ client ລຶບອອກຈາກ Storage)
-- Dashboard / ລາຍງານ / cases_report ເປັນ security invoker ຈຶ່ງບໍ່ນັບລາຍການໃນຖັງເອງ
-- ຕ້ອງຣັນ 1700 ກ່ອນ; ຣັນຊ້ຳໄດ້
-- =====================================================================

alter table public.cases
  add column if not exists deleted_at timestamptz,
  add column if not exists deleted_by uuid references public.profiles (id) on delete set null;
alter table public.case_attachments
  add column if not exists deleted_at timestamptz,
  add column if not exists deleted_by uuid references public.profiles (id) on delete set null;

create index if not exists cases_deleted_at_idx on public.cases (deleted_at) where deleted_at is not null;
create index if not exists case_attachments_deleted_at_idx on public.case_attachments (deleted_at) where deleted_at is not null;

-- ປະຫວັດ: ເພີ່ມ ກູ້ຄືນເຄສ / ລຶບຖາວອນ / ກູ້ຄືນໄຟລ໌ແນບ
alter table public.case_history drop constraint if exists case_history_action_check;
alter table public.case_history add constraint case_history_action_check check (action in (
  'created', 'updated', 'status_changed', 'assigned', 'note_added',
  'attachment_added', 'attachment_deleted', 'deleted',
  'restored', 'purged', 'attachment_restored'));

-- ---------------------------------------------------------------------
-- ກັນ client ແກ້ deleted_at ເອງ ແລະ ກັນແກ້ເຄສທີ່ຢູ່ໃນຖັງ
-- ມີແຕ່ function ຂອງຖັງ (ຕັ້ງ app.trash_op = on) ທີ່ປ່ຽນໄດ້
-- ---------------------------------------------------------------------
create or replace function public.cases_trash_guard()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if coalesce(current_setting('app.trash_op', true), '') = 'on' then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.deleted_at := null;
    new.deleted_by := null;
    return new;
  end if;
  if old.deleted_at is not null then
    raise exception 'case is in the trash' using errcode = 'P0002';
  end if;
  new.deleted_at := old.deleted_at;
  new.deleted_by := old.deleted_by;
  return new;
end;
$$;
revoke execute on function public.cases_trash_guard() from public, anon, authenticated;

drop trigger if exists cases_trash_guard on public.cases;
create trigger cases_trash_guard
  before insert or update on public.cases
  for each row execute function public.cases_trash_guard();

-- ไฟล์แนบใหม่ไม่อยู่ในถัง (client ส่ง deleted_at มาเองไม่ได้)
create or replace function public.case_attachments_before_insert()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  new.created_at := now();
  new.deleted_at := null;
  new.deleted_by := null;
  if auth.uid() is not null then
    new.uploaded_by := auth.uid();
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- cases_audit: ບໍ່ບັນທຶກ 'updated' ຕອນຍ້າຍເຂົ້າ/ອອກຖັງ (function ຂອງຖັງບັນທຶກເອງ)
-- ການລຶບແຖວຈິງຂອງເຄສທີ່ຢູ່ໃນຖັງ ບັນທຶກເປັນ 'purged'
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
    values (null, old.case_number, auth.uid(),
            case when old.deleted_at is not null then 'purged' else 'deleted' end,
            to_jsonb(old) || jsonb_build_object('attachments',
              coalesce((select jsonb_agg(jsonb_build_object('file_name', a.file_name, 'file_path', a.file_path))
                        from public.case_attachments a where a.case_id = old.id), '[]'::jsonb)),
            v_note);
    return old;
  end if;

  -- UPDATE
  if coalesce(current_setting('app.trash_op', true), '') = 'on' then
    return new;
  end if;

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
    and n.key not in ('status', 'assigned_to', 'updated_at', 'updated_by', 'deleted_at', 'deleted_by');

  if v_new is not null then
    insert into public.case_history (case_id, case_number, changed_by, action, old_value, new_value, note)
    values (new.id, new.case_number, v_actor, 'updated', v_old, v_new, v_note);
  end if;

  return new;
end;
$$;

-- ไฟล์แนบ: ลบแถวจริงของไฟล์ที่อยู่ในถังแล้ว ไม่ต้องบันทึกซ้ำ (บันทึกไว้ตอนย้ายเข้าถัง)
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

  if old.deleted_at is not null then
    return old;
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

-- ---------------------------------------------------------------------
-- RLS: ລາຍການໃນຖັງບໍ່ປາກົດໃຫ້ໃຜເຫັນ (Admin ເບິ່ງຜ່ານ list_trash)
-- ---------------------------------------------------------------------
drop policy if exists cases_select_members on public.cases;
create policy cases_select_members on public.cases
  for select to authenticated
  using (public.is_active_member() and deleted_at is null);

drop policy if exists cases_update_members on public.cases;
create policy cases_update_members on public.cases
  for update to authenticated
  using (public.is_active_member() and deleted_at is null)
  with check (public.is_active_member());

drop policy if exists attachments_select_members on public.case_attachments;
create policy attachments_select_members on public.case_attachments
  for select to authenticated
  using (
    public.is_active_member()
    and deleted_at is null
    and exists (select 1 from public.cases c where c.id = case_id)
  );

-- ---------------------------------------------------------------------
-- Functions ຂອງຖັງຂີ້ເຫຍື້ອ
-- ---------------------------------------------------------------------

-- ຍ້າຍເຄສເຂົ້າຖັງ (Admin)
create or replace function public.trash_case(p_case_id uuid)
returns text language plpgsql security definer set search_path = ''
as $$
declare
  v_row public.cases;
begin
  if not public.is_admin() then
    raise exception 'not permitted' using errcode = '42501';
  end if;
  perform set_config('app.trash_op', 'on', true);
  update public.cases set deleted_at = now(), deleted_by = auth.uid()
   where id = p_case_id and deleted_at is null
  returning * into v_row;
  perform set_config('app.trash_op', '', true);
  if v_row.id is null then
    raise exception 'case not found' using errcode = 'P0002';
  end if;

  insert into public.case_history (case_id, case_number, changed_by, action, old_value)
  values (v_row.id, v_row.case_number, auth.uid(), 'deleted',
          to_jsonb(v_row) || jsonb_build_object('attachments',
            coalesce((select jsonb_agg(jsonb_build_object('file_name', a.file_name, 'file_path', a.file_path))
                      from public.case_attachments a where a.case_id = v_row.id and a.deleted_at is null), '[]'::jsonb)));
  return v_row.case_number;
end;
$$;

-- ກູ້ຄືນເຄສ (Admin)
create or replace function public.restore_case(p_case_id uuid)
returns text language plpgsql security definer set search_path = ''
as $$
declare
  v_row public.cases;
begin
  if not public.is_admin() then
    raise exception 'not permitted' using errcode = '42501';
  end if;
  perform set_config('app.trash_op', 'on', true);
  update public.cases set deleted_at = null, deleted_by = null
   where id = p_case_id and deleted_at is not null
  returning * into v_row;
  perform set_config('app.trash_op', '', true);
  if v_row.id is null then
    raise exception 'case not found in trash' using errcode = 'P0002';
  end if;

  insert into public.case_history (case_id, case_number, changed_by, action, new_value)
  values (v_row.id, v_row.case_number, auth.uid(), 'restored', jsonb_build_object('title', v_row.title));
  return v_row.case_number;
end;
$$;

-- ຍ້າຍໄຟລ໌ແນບເຂົ້າຖັງ (Admin ຫຼື ຜູ້ອັບໂຫຼດ)
create or replace function public.trash_attachment(p_id uuid)
returns text language plpgsql security definer set search_path = ''
as $$
declare
  v_att public.case_attachments;
  v_case_number text;
begin
  if not public.is_active_member() then
    raise exception 'not permitted' using errcode = '42501';
  end if;
  select a.* into v_att from public.case_attachments a
   where a.id = p_id and a.deleted_at is null;
  select c.case_number into v_case_number from public.cases c
   where c.id = v_att.case_id and c.deleted_at is null;
  if v_att.id is null or v_case_number is null then
    raise exception 'attachment not found' using errcode = 'P0002';
  end if;
  if not (public.is_admin() or v_att.uploaded_by = auth.uid()) then
    raise exception 'not permitted' using errcode = '42501';
  end if;

  update public.case_attachments set deleted_at = now(), deleted_by = auth.uid() where id = p_id;
  insert into public.case_history (case_id, case_number, changed_by, action, old_value)
  values (v_att.case_id, v_case_number, auth.uid(), 'attachment_deleted',
          jsonb_build_object('file_name', v_att.file_name, 'file_path', v_att.file_path));
  return v_att.file_name;
end;
$$;

-- ກູ້ຄືນໄຟລ໌ແນບ (Admin) — ຖ້າເຄສຢູ່ໃນຖັງ ຕ້ອງກູ້ເຄສກ່ອນ
create or replace function public.restore_attachment(p_id uuid)
returns text language plpgsql security definer set search_path = ''
as $$
declare
  v_att public.case_attachments;
  v_case_number text;
begin
  if not public.is_admin() then
    raise exception 'not permitted' using errcode = '42501';
  end if;
  select a.* into v_att from public.case_attachments a
   where a.id = p_id and a.deleted_at is not null;
  if v_att.id is null then
    raise exception 'attachment not found in trash' using errcode = 'P0002';
  end if;
  select c.case_number into v_case_number from public.cases c
   where c.id = v_att.case_id and c.deleted_at is null;
  if v_case_number is null then
    raise exception 'restore the case first' using errcode = 'P0002';
  end if;

  update public.case_attachments set deleted_at = null, deleted_by = null where id = p_id;
  insert into public.case_history (case_id, case_number, changed_by, action, new_value)
  values (v_att.case_id, v_case_number, auth.uid(), 'attachment_restored',
          jsonb_build_object('file_name', v_att.file_name, 'file_path', v_att.file_path));
  return v_att.file_name;
end;
$$;

-- ລາຍການໃນຖັງ (Admin): ເຄສ + ໄຟລ໌ແນບທີ່ຖືກລຶບເອງ (ເຄສຍັງຢູ່)
create or replace function public.list_trash()
returns table (
  kind text, id uuid, case_id uuid, case_number text, label text,
  file_type text, file_size bigint, file_count int,
  deleted_at timestamptz, deleted_by_name text
)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'not permitted' using errcode = '42501';
  end if;
  return query
  select 'case'::text, c.id, c.id, c.case_number, c.title,
         null::text,
         (select coalesce(sum(a.file_size), 0)::bigint from public.case_attachments a where a.case_id = c.id),
         (select count(*)::int from public.case_attachments a where a.case_id = c.id),
         c.deleted_at, p.full_name
    from public.cases c
    left join public.profiles p on p.id = c.deleted_by
   where c.deleted_at is not null
  union all
  select 'attachment'::text, a.id, a.case_id, c.case_number, a.file_name,
         a.file_type, a.file_size, 1,
         a.deleted_at, p.full_name
    from public.case_attachments a
    join public.cases c on c.id = a.case_id and c.deleted_at is null
    left join public.profiles p on p.id = a.deleted_by
   where a.deleted_at is not null
  order by 9 desc;
end;
$$;

-- ລຶບຖາວອນ 1 ລາຍການ (Admin) ຄືນ path ຂອງໄຟລ໌ໃຫ້ client ລຶບອອກຈາກ Storage
create or replace function public.purge_trash(p_kind text, p_id uuid)
returns text[] language plpgsql security definer set search_path = ''
as $$
declare
  v_paths text[];
begin
  if not public.is_admin() then
    raise exception 'not permitted' using errcode = '42501';
  end if;
  if p_kind = 'case' then
    if not exists (select 1 from public.cases c where c.id = p_id and c.deleted_at is not null) then
      raise exception 'case not found in trash' using errcode = 'P0002';
    end if;
    select coalesce(array_agg(a.file_path), '{}') into v_paths
      from public.case_attachments a where a.case_id = p_id;
    delete from public.cases where id = p_id;
  elsif p_kind = 'attachment' then
    delete from public.case_attachments
     where id = p_id and deleted_at is not null
    returning array[file_path] into v_paths;
    if v_paths is null then
      raise exception 'attachment not found in trash' using errcode = 'P0002';
    end if;
  else
    raise exception 'invalid kind: %', p_kind using errcode = '22023';
  end if;
  return v_paths;
end;
$$;

-- ລຶບຖາວອນທຸກລາຍການທີ່ຢູ່ໃນຖັງເກີນ p_days ວັນ (Admin)
create or replace function public.purge_expired_trash(p_days int default 30)
returns text[] language plpgsql security definer set search_path = ''
as $$
declare
  v_cut   timestamptz := now() - make_interval(days => greatest(p_days, 1));
  v_paths text[];
  v_more  text[];
begin
  if not public.is_admin() then
    raise exception 'not permitted' using errcode = '42501';
  end if;
  with gone as (
    delete from public.case_attachments a
     where a.deleted_at < v_cut
       and not exists (select 1 from public.cases c where c.id = a.case_id and c.deleted_at is not null)
    returning a.file_path
  )
  select coalesce(array_agg(file_path), '{}') into v_paths from gone;

  select coalesce(array_agg(a.file_path), '{}') into v_more
    from public.case_attachments a
    join public.cases c on c.id = a.case_id
   where c.deleted_at < v_cut;
  delete from public.cases where deleted_at < v_cut;

  return v_paths || v_more;
end;
$$;

revoke execute on function public.trash_case(uuid)              from public, anon;
revoke execute on function public.restore_case(uuid)            from public, anon;
revoke execute on function public.trash_attachment(uuid)        from public, anon;
revoke execute on function public.restore_attachment(uuid)      from public, anon;
revoke execute on function public.list_trash()                  from public, anon;
revoke execute on function public.purge_trash(text, uuid)       from public, anon;
revoke execute on function public.purge_expired_trash(int)      from public, anon;
grant  execute on function public.trash_case(uuid)              to authenticated;
grant  execute on function public.restore_case(uuid)            to authenticated;
grant  execute on function public.trash_attachment(uuid)        to authenticated;
grant  execute on function public.restore_attachment(uuid)      to authenticated;
grant  execute on function public.list_trash()                  to authenticated;
grant  execute on function public.purge_trash(text, uuid)       to authenticated;
grant  execute on function public.purge_expired_trash(int)      to authenticated;
