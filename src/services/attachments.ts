import { ATTACHMENT_BUCKET, supabase } from '../lib/supabase';
import type { Attachment } from '../types/database';
import { resolveFileType, safeStorageName } from '../utils/files';
import { compressImage } from '../utils/imageCompress';

export async function listAttachments(caseId: string): Promise<Attachment[]> {
  const { data, error } = await supabase
    .from('case_attachments')
    .select('*, uploader:profiles!case_attachments_uploaded_by_fkey(full_name)')
    .eq('case_id', caseId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as Attachment[];
}

/**
 * อัปโหลดไฟล์ไปที่ <case_number>/<uuid>-<name> แล้วบันทึกแถวใน case_attachments
 * ถ้าบันทึกแถวไม่สำเร็จ จะลบไฟล์ที่อัปโหลดแล้วออก เพื่อไม่ให้เหลือไฟล์ค้าง
 * ภาพ PNG/JPG/WEBP จะถูกย่อเป็น WebP ก่อนอัปโหลด (ดู utils/imageCompress)
 */
export async function uploadAttachment(caseId: string, caseNumber: string, original: File): Promise<void> {
  const originalType = resolveFileType(original);
  if (!originalType) throw new Error('mime type not allowed');
  const file = await compressImage(original, originalType);
  const type = resolveFileType(file) ?? originalType;
  const path = `${caseNumber}/${crypto.randomUUID()}-${safeStorageName(file.name)}`;

  const { error: upErr } = await supabase.storage
    .from(ATTACHMENT_BUCKET).upload(path, file, { contentType: type, upsert: false, cacheControl: '3600' });
  if (upErr) throw upErr;

  const { error: rowErr } = await supabase.from('case_attachments').insert({
    case_id: caseId, file_name: file.name.slice(0, 255), file_path: path, file_type: type, file_size: file.size,
  });
  if (rowErr) {
    await supabase.storage.from(ATTACHMENT_BUCKET).remove([path]);
    throw rowErr;
  }
}

/** ลิงก์ชั่วคราว 5 นาที ตรวจสิทธิ์โดย Storage policy */
export async function getAttachmentUrl(path: string, download?: string): Promise<string> {
  const { data, error } = await supabase.storage
    .from(ATTACHMENT_BUCKET).createSignedUrl(path, 300, download ? { download } : undefined);
  if (error) throw error;
  return data.signedUrl;
}

/** ลิงก์ชั่วคราวหลายไฟล์ในครั้งเดียว (ใช้ทำภาพย่อ) คืนค่าเป็น map path -> url */
export async function getAttachmentUrls(paths: string[], expiresIn = 3600): Promise<Record<string, string>> {
  if (!paths.length) return {};
  const { data, error } = await supabase.storage.from(ATTACHMENT_BUCKET).createSignedUrls(paths, expiresIn);
  if (error) throw error;
  const out: Record<string, string> = {};
  for (const d of data ?? []) if (d.path && d.signedUrl) out[d.path] = d.signedUrl;
  return out;
}

export async function deleteAttachment(att: Attachment): Promise<void> {
  const { data, error } = await supabase.from('case_attachments').delete().eq('id', att.id).select('id');
  if (error) throw error;
  if (!data?.length) throw new Error('not permitted');
  const { error: sErr } = await supabase.storage.from(ATTACHMENT_BUCKET).remove([att.file_path]);
  if (sErr) console.warn('storage remove failed', att.file_path, sErr.message);
}
