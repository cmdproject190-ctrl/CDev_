// Edge Function: delete-case
// ลบเคส (Admin เท่านั้น) พร้อมไฟล์แนบใน Storage
//
// POST body: { case_id: uuid, note?: string } -> { ok: true, case_number, files_removed, files_failed }
//
// ลำดับ:
//  1. อ่านรายการไฟล์ของเคส
//  2. ลบแถว cases ด้วย client ของผู้เรียก (RLS ตรวจว่าเป็น Admin; trigger บันทึกประวัติ 'deleted'
//     ในนามผู้เรียก และ cascade ลบ case_attachments)
//  3. ลบไฟล์ใน Storage ด้วย service role
// ถ้าขั้น 3 ล้มเหลว จะเหลือไฟล์กำพร้าใน Storage (ไม่มีแถวใดชี้ไป) ซึ่งไม่กระทบข้อมูล
// และรายชื่อไฟล์ถูกเก็บไว้ในประวัติ 'deleted' เพื่อตามลบภายหลังได้
import { handler, HttpError, json, readJson } from '../_shared/http.ts';
import { adminClient, requireAdmin } from '../_shared/supabase.ts';
import * as v from '../_shared/validate.ts';

const BUCKET = 'case-attachments';

Deno.serve(handler(async (req) => {
  const caller = await requireAdmin(req);
  const body = await readJson(req);
  const caseId = v.uuid(body, 'case_id');

  const { data: kase, error: cErr } = await caller.client
    .from('cases').select('id, case_number').eq('id', caseId).maybeSingle();
  if (cErr) throw cErr;
  if (!kase) throw new HttpError(404, 'case not found');

  const { data: files, error: fErr } = await caller.client
    .from('case_attachments').select('file_path').eq('case_id', caseId);
  if (fErr) throw fErr;

  const { data: deleted, error: dErr } = await caller.client
    .from('cases').delete().eq('id', caseId).select('id');
  if (dErr) throw new HttpError(400, dErr.message);
  if (!deleted?.length) throw new HttpError(403, 'not permitted to delete this case');

  // เก็บกวาดไฟล์ทั้งโฟลเดอร์ของเคส รวมไฟล์ที่อัปโหลดแล้วแต่ไม่ได้บันทึกแถว
  const admin = adminClient();
  const paths = new Set(files.map((f) => f.file_path));
  const { data: listed } = await admin.storage.from(BUCKET).list(kase.case_number, { limit: 1000 });
  for (const o of listed ?? []) paths.add(`${kase.case_number}/${o.name}`);

  let removed = 0;
  let failed: string[] = [];
  if (paths.size > 0) {
    const { data: rm, error: sErr } = await admin.storage.from(BUCKET).remove([...paths]);
    if (sErr) {
      console.error('storage cleanup failed', kase.case_number, sErr.message);
      failed = [...paths];
    } else {
      removed = rm?.length ?? 0;
      const ok = new Set((rm ?? []).map((o) => o.name));
      failed = [...paths].filter((p) => !ok.has(p));
    }
  }

  return json(req, { ok: true, case_number: kase.case_number, files_removed: removed, files_failed: failed });
}));
