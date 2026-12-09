-- =====================================================================
-- Migration 0400: Supabase Storage (private bucket + policies)
-- โครงสร้าง path: <case_number>/<uuid>-<safe-file-name>
-- =====================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'case-attachments', 'case-attachments', false, 10485760,
  array[
    'application/pdf',
    'image/jpeg', 'image/png', 'image/webp',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'text/plain', 'text/csv'
  ]
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- อ่าน/ดาวน์โหลด (ผ่าน signed URL): สมาชิกที่ active ทุกคน
create policy case_files_select_members on storage.objects
  for select to authenticated
  using (bucket_id = 'case-attachments' and public.is_active_member());

-- อัปโหลด: สมาชิกที่ active และโฟลเดอร์แรกต้องเป็นเลขเคสที่มีอยู่จริง
create policy case_files_insert_members on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'case-attachments'
    and public.is_active_member()
    and exists (
      select 1 from public.cases c
      where c.case_number = (storage.foldername(name))[1]
    )
  );

-- ลบ: Admin หรือผู้ที่อัปโหลดไฟล์นั้น
create policy case_files_delete_owner_or_admin on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'case-attachments'
    and public.is_active_member()
    and (public.is_admin() or owner_id = auth.uid()::text)
  );
-- ไม่มี UPDATE policy: ห้ามเขียนทับไฟล์เดิม (upsert)
