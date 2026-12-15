// ดึงข้อมูลทุกตารางสำหรับสำรอง (Admin) — อ่านผ่าน RLS ตามสิทธิ์ผู้ใช้ ไม่ใช้ service role
import { supabase } from '../lib/supabase';
import { saveSetting } from './lookups';
import type { Row } from '../utils/backupFormat';

/** ตารางที่สำรอง เรียงตามลำดับที่ใช้กู้คืน (ตารางอ้างอิงก่อน) — case_number_counters อ่านจากหน้าเว็บไม่ได้ จึงไม่รวม */
export const BACKUP_TABLES = [
  'profiles', 'system_settings', 'case_categories', 'case_modules', 'case_functions',
  'departments', 'companies', 'cases', 'case_history', 'case_attachments',
] as const;
export type BackupTable = (typeof BACKUP_TABLES)[number];

const PAGE = 1000;

async function fetchAll(table: BackupTable, onRows: (n: number) => void): Promise<Row[]> {
  const out: Row[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase.from(table).select('*').order('id').range(from, from + PAGE - 1);
    if (error) throw error;
    out.push(...((data ?? []) as Row[]));
    onRows(out.length);
    if (!data || data.length < PAGE) return out;
  }
}

export interface Backup {
  format: 'cmd-case-backup';
  version: 1;
  created_at: string;
  created_by: { id: string; name: string } | null;
  source: string;
  counts: Record<BackupTable, number>;
  tables: Record<BackupTable, Row[]>;
}

export async function collectBackup(
  me: { id: string; name: string } | null,
  onProgress: (table: BackupTable, rows: number) => void,
): Promise<Backup> {
  const tables = {} as Record<BackupTable, Row[]>;
  const counts = {} as Record<BackupTable, number>;
  for (const tb of BACKUP_TABLES) {
    tables[tb] = await fetchAll(tb, (n) => onProgress(tb, n));
    counts[tb] = tables[tb].length;
  }
  return {
    format: 'cmd-case-backup', version: 1, created_at: new Date().toISOString(),
    created_by: me, source: window.location.origin, counts, tables,
  };
}

export interface LastBackup { at: string; by: string | null; format: 'xlsx' | 'json'; counts: Partial<Record<BackupTable, number>> }

export function readLastBackup(v: unknown): LastBackup | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Partial<LastBackup>;
  return typeof o.at === 'string' ? { at: o.at, by: o.by ?? null, format: o.format === 'json' ? 'json' : 'xlsx', counts: o.counts ?? {} } : null;
}

export async function recordLastBackup(b: Backup, format: 'xlsx' | 'json') {
  const v: LastBackup = { at: b.created_at, by: b.created_by?.name ?? null, format, counts: b.counts };
  await saveSetting('last_backup', v);
}
