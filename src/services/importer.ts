import { supabase } from '../lib/supabase';
import type { CasePayload } from './cases';
import { duplicateKey } from '../utils/importParse';
import { toThaiError } from '../utils/errors';

const BATCH = 50;

export interface ImportFailure { line: number; label: string; message: string }
export interface CaseImportResult {
  saved: { line: number; case_number: string }[];
  failed: ImportFailure[];
  /** ຢຸດກາງຄັນເພາະເຊື່ອມຕໍ່ບໍ່ໄດ້: ຊຸດສຸດທ້າຍອາດບັນທຶກແລ້ວ ໃຫ້ກວດກ່ອນນຳເຂົ້າໃໝ່ */
  stopped?: boolean;
}

/**
 * ເພີ່ມເຄສເປັນຊຸດ (ຊຸດລະ 50) ຜ່ານ RLS ປົກກະຕິ: ເລກເຄສ ຜູ້ສ້າງ ແລະ ປະຫວັດ ຖືກກຳນົດໂດຍຖານຂໍ້ມູນ
 * ຖ້າຊຸດໃດຜິດພາດ ຈະລອງເທື່ອລະແຖວ ເພື່ອໃຫ້ແຖວທີ່ຖືກຕ້ອງຍັງບັນທຶກໄດ້ ແລະ ຮູ້ວ່າແຖວໃດຜິດ
 * ນັບວ່າສຳເລັດສະເພາະແຖວທີ່ Supabase ຄືນເລກເຄສມາແລ້ວເທົ່ານັ້ນ
 */
export async function importCases(
  rows: { line: number; payload: CasePayload }[],
  onProgress?: (done: number, total: number) => void,
): Promise<CaseImportResult> {
  // ຮຽງຕາມວັນທີຮັບເລື່ອງ ເພື່ອໃຫ້ເລກເຄສໃໝ່ລຽງຕາມເວລາ
  const sorted = [...rows].sort((a, b) => a.payload.received_date.localeCompare(b.payload.received_date) || a.line - b.line);
  const result: CaseImportResult = { saved: [], failed: [] };
  for (let i = 0; i < sorted.length; i += BATCH) {
    const batch = sorted.slice(i, i + BATCH);
    const { data, error } = await supabase.from('cases').insert(batch.map((r) => r.payload)).select('case_number');
    if (!error) {
      (data ?? []).forEach((d, j) => result.saved.push({ line: batch[j].line, case_number: (d as { case_number: string }).case_number }));
    } else if (!error.code) {
      // ເຊື່ອມຕໍ່ບໍ່ໄດ້: ບໍ່ຮູ້ວ່າຊຸດນີ້ບັນທຶກແລ້ວຫຼືບໍ່ ຈຶ່ງຢຸດ ບໍ່ລອງໃໝ່ (ກັນເຄສຊ້ຳ)
      const message = toThaiError(error);
      for (const r of sorted.slice(i)) result.failed.push({ line: r.line, label: r.payload.title, message });
      result.stopped = true;
      break;
    } else {
      for (const r of batch) {
        const one = await supabase.from('cases').insert(r.payload).select('case_number').single();
        if (one.error || !one.data) result.failed.push({ line: r.line, label: r.payload.title, message: toThaiError(one.error ?? new Error('not saved')) });
        else result.saved.push({ line: r.line, case_number: (one.data as { case_number: string }).case_number });
      }
    }
    onProgress?.(Math.min(i + BATCH, sorted.length), sorted.length);
  }
  return result;
}

/** ກະແຈຂອງເຄສທີ່ມີຢູ່ແລ້ວໃນຊ່ວງວັນທີ (ໃຊ້ເຕືອນວ່າອາດຊ້ຳ) */
export async function fetchExistingCaseKeys(from: string, to: string): Promise<Set<string>> {
  const keys = new Set<string>();
  const page = 1000;
  for (let start = 0; start < 50000; start += page) {
    const { data, error } = await supabase.from('cases')
      .select('received_date, title, reporter_name')
      .gte('received_date', from).lte('received_date', to)
      .order('id').range(start, start + page - 1);
    if (error) throw error;
    for (const r of (data ?? []) as { received_date: string; title: string; reporter_name: string }[]) {
      keys.add(duplicateKey(r.received_date, r.title, r.reporter_name));
    }
    if (!data || data.length < page) break;
  }
  return keys;
}

type NameTable = 'departments' | 'companies';
export interface NameImportResult { saved: number; failed: ImportFailure[] }

/** ເພີ່ມລາຍຊື່ (ໜ່ວຍງານ/ພະແນກ ຫຼື ບໍລິສັດ) ຕໍ່ທ້າຍລຳດັບເດີມ */
export async function importNames(table: NameTable, rows: { line: number; name: string }[], startOrder: number,
  onProgress?: (done: number, total: number) => void): Promise<NameImportResult> {
  const result: NameImportResult = { saved: 0, failed: [] };
  for (let i = 0; i < rows.length; i += BATCH) {
    const batch = rows.slice(i, i + BATCH);
    const payload = batch.map((r, j) => ({ name: r.name.trim(), sort_order: startOrder + i + j + 1 }));
    const { data, error } = await supabase.from(table).insert(payload).select('id');
    if (!error && data?.length === batch.length) result.saved += batch.length;
    else {
      for (let j = 0; j < batch.length; j++) {
        const one = await supabase.from(table).insert(payload[j]).select('id');
        if (one.error || !one.data?.length) result.failed.push({ line: batch[j].line, label: batch[j].name, message: toThaiError(one.error ?? new Error('not permitted')) });
        else result.saved++;
      }
    }
    onProgress?.(Math.min(i + BATCH, rows.length), rows.length);
  }
  return result;
}

export interface ModuleImportResult { modules: number; functions: number; failed: ImportFailure[] }

/** ສ້າງ Module ທີ່ຍັງບໍ່ມີ ແລ້ວສ້າງ Function ພາຍໃຕ້ Module ນັ້ນ */
export async function importModules(
  rows: { line: number; module: string; fn: string }[],
  existing: { id: string; name: string }[],
  startOrder: number,
  existingFnCount: (moduleId: string) => number,
): Promise<ModuleImportResult> {
  const result: ModuleImportResult = { modules: 0, functions: 0, failed: [] };
  const key = (s: string) => s.trim().toLowerCase();
  const ids = new Map(existing.map((m) => [key(m.name), m.id]));
  let order = startOrder;
  for (const r of rows) {
    if (ids.has(key(r.module))) continue;
    const { data, error } = await supabase.from('case_modules').insert({ name: r.module.trim(), sort_order: ++order }).select('id').single();
    if (error || !data) { result.failed.push({ line: r.line, label: r.module, message: toThaiError(error ?? new Error('not permitted')) }); ids.set(key(r.module), ''); continue; }
    ids.set(key(r.module), (data as { id: string }).id);
    result.modules++;
  }
  const fnOrder = new Map<string, number>();
  const fnRows = rows.filter((r) => r.fn && ids.get(key(r.module)));
  for (let i = 0; i < fnRows.length; i += BATCH) {
    const batch = fnRows.slice(i, i + BATCH);
    const payload = batch.map((r) => {
      const module_id = ids.get(key(r.module))!;
      const n = (fnOrder.get(module_id) ?? existingFnCount(module_id)) + 1;
      fnOrder.set(module_id, n);
      return { module_id, name: r.fn.trim(), sort_order: n };
    });
    const { data, error } = await supabase.from('case_functions').insert(payload).select('id');
    if (!error && data?.length === batch.length) result.functions += batch.length;
    else {
      for (let j = 0; j < batch.length; j++) {
        const one = await supabase.from('case_functions').insert(payload[j]).select('id');
        if (one.error || !one.data?.length) result.failed.push({ line: batch[j].line, label: `${batch[j].module} › ${batch[j].fn}`, message: toThaiError(one.error ?? new Error('not permitted')) });
        else result.functions++;
      }
    }
  }
  return result;
}
