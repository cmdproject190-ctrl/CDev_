import { supabase } from '../lib/supabase';
import type { CaseDetail, CaseReportRow, CaseRow, CaseStatus, Priority } from '../types/database';

/** 'open' = ຍັງຄ້າງ (ໃໝ່ + ລໍຖ້າ + ກຳລັງດຳເນີນການ) */
export type StatusFilter = CaseStatus | 'open' | '';
export const OPEN_STATUSES: CaseStatus[] = ['new', 'pending', 'in_progress'];

export interface CaseFilters {
  q?: string;
  status?: StatusFilter;
  priority?: Priority | '';
  categoryId?: string;
  moduleId?: string;
  companyId?: string;
  /** ຊື່ໜ່ວຍງານ/ພະແນກ (ເກັບເປັນຂໍ້ຄວາມໃນເຄສ) */
  department?: string;
  assignedTo?: string; // uuid | 'none' | ''
  from?: string; // received_date >=
  to?: string; // received_date <=
  overdueOnly?: boolean;
}

export type CaseSort = 'created_desc' | 'created_asc' | 'received_desc' | 'due_asc' | 'updated_desc';

const SORTS: Record<CaseSort, { column: string; ascending: boolean }> = {
  created_desc: { column: 'created_at', ascending: false },
  created_asc: { column: 'created_at', ascending: true },
  received_desc: { column: 'received_date', ascending: false },
  due_asc: { column: 'due_date', ascending: true },
  updated_desc: { column: 'updated_at', ascending: false },
};

/** ตัดอักขระที่มีความหมายพิเศษในตัวกรอง PostgREST ออก */
export function sanitizeSearch(q: string): string {
  return q.replace(/[,()"\\%*]/g, ' ').trim().slice(0, 100);
}

interface Filterable<T> {
  or(filters: string): T;
  eq(column: string, value: unknown): T;
  in(column: string, values: readonly unknown[]): T;
  is(column: string, value: null): T;
  gte(column: string, value: unknown): T;
  lte(column: string, value: unknown): T;
}

function applyFilters<Q extends Filterable<Q>>(query: Q, f: CaseFilters): Q {
  let q = query;
  const s = f.q ? sanitizeSearch(f.q) : '';
  if (s) {
    const p = `%${s}%`;
    q = q.or(
      ['case_number', 'title', 'reporter_name', 'department', 'category_name', 'assignee_name', 'module_name', 'function_name', 'company_name']
        .map((c) => `${c}.ilike.${p}`).join(','),
    );
  }
  if (f.status === 'open') q = q.in('status', OPEN_STATUSES);
  else if (f.status) q = q.eq('status', f.status);
  if (f.priority) q = q.eq('priority', f.priority);
  if (f.categoryId) q = q.eq('category_id', f.categoryId);
  if (f.moduleId) q = q.eq('module_id', f.moduleId);
  if (f.companyId) q = q.eq('company_id', f.companyId);
  if (f.department) q = q.eq('department', f.department);
  if (f.assignedTo === 'none') q = q.is('assigned_to', null);
  else if (f.assignedTo) q = q.eq('assigned_to', f.assignedTo);
  if (f.from) q = q.gte('received_date', f.from);
  if (f.to) q = q.lte('received_date', f.to);
  if (f.overdueOnly) q = q.eq('is_overdue', true);
  return q;
}

export async function listCases(f: CaseFilters, page: number, pageSize: number, sort: CaseSort = 'created_desc') {
  const s = SORTS[sort];
  const fromIdx = (page - 1) * pageSize;
  let query = supabase.from('cases_report').select('*', { count: 'exact' });
  query = applyFilters(query, f);
  const { data, error, count } = await query
    .order(s.column, { ascending: s.ascending, nullsFirst: false })
    .order('id')
    .range(fromIdx, fromIdx + pageSize - 1);
  if (error) throw error;
  return { rows: (data ?? []) as CaseReportRow[], total: count ?? 0 };
}

/** ຈຳນວນເຄສແຍກຕາມສະຖານະ (ໃຊ້ຕົວກອງອື່ນທັງໝົດ ຍົກເວັ້ນສະຖານະ) ສຳລັບແຖບສະຖານະ */
export async function countCasesByStatus(f: CaseFilters): Promise<Record<CaseStatus | 'all' | 'open', number>> {
  const base: CaseFilters = { ...f, status: '' };
  const one = async (status?: CaseStatus) => {
    let query = supabase.from('cases_report').select('id', { count: 'exact', head: true });
    query = applyFilters(query, base);
    if (status) query = query.eq('status', status);
    const { count, error } = await query;
    if (error) throw error;
    return count ?? 0;
  };
  const keys = ['new', 'pending', 'in_progress', 'resolved', 'closed', 'rejected'] as const;
  const [all, ...rest] = await Promise.all([one(), ...keys.map((k) => one(k))]);
  const counts = Object.fromEntries([['all', all], ...keys.map((k, i) => [k, rest[i]])]) as Record<CaseStatus | 'all' | 'open', number>;
  counts.open = counts.new + counts.pending + counts.in_progress;
  return counts;
}

/** ดึงทุกแถวตามตัวกรอง (สำหรับรายงาน/ส่งออก) ทีละ 1,000 แถว */
export async function fetchAllCases(f: CaseFilters, max = 20000): Promise<CaseReportRow[]> {
  const out: CaseReportRow[] = [];
  const chunk = 1000;
  for (let start = 0; start < max; start += chunk) {
    let query = supabase.from('cases_report').select('*');
    query = applyFilters(query, f);
    const { data, error } = await query.order('received_date', { ascending: false }).order('id').range(start, start + chunk - 1);
    if (error) throw error;
    out.push(...((data ?? []) as CaseReportRow[]));
    if (!data || data.length < chunk) break;
  }
  return out;
}

const DETAIL_SELECT = `*,
  category:case_categories(id, name),
  assignee:profiles!cases_assigned_to_fkey(id, full_name),
  creator:profiles!cases_created_by_fkey(id, full_name),
  updater:profiles!cases_updated_by_fkey(id, full_name)`;

export async function getCase(id: string): Promise<CaseDetail | null> {
  const { data, error } = await supabase.from('cases').select(DETAIL_SELECT).eq('id', id).maybeSingle();
  if (error) throw error;
  return data as CaseDetail | null;
}

export type CasePayload = Omit<CaseRow,
  'id' | 'case_number' | 'created_by' | 'updated_by' | 'created_at' | 'updated_at' | 'priority' | 'status'
> & { priority: string; status: string };

export async function createCase(payload: CasePayload): Promise<CaseRow> {
  const { data, error } = await supabase.from('cases').insert(payload).select().single();
  if (error) throw error;
  return data as CaseRow;
}

/**
 * แก้ไขเคสแบบป้องกันการเขียนทับ: จะสำเร็จเฉพาะเมื่อ updated_at ยังตรงกับที่โหลดมา
 */
export async function updateCase(id: string, patch: Partial<CasePayload>, expectedUpdatedAt: string): Promise<CaseRow> {
  const { data, error } = await supabase
    .from('cases').update(patch).eq('id', id).eq('updated_at', expectedUpdatedAt).select().maybeSingle();
  if (error) throw error;
  if (!data) {
    const { data: exists } = await supabase.from('cases').select('id').eq('id', id).maybeSingle();
    throw new Error(exists ? 'case was modified by someone else' : 'case not found or not permitted');
  }
  return data as CaseRow;
}

export async function changeStatus(id: string, status: CaseStatus, note: string, expectedUpdatedAt?: string) {
  const { data, error } = await supabase.rpc('change_case_status', {
    p_case_id: id, p_status: status, p_note: note.trim() || null, p_expected_updated_at: expectedUpdatedAt ?? null,
  });
  if (error) throw error;
  return data as CaseRow;
}

export async function assignCase(id: string, assignee: string | null, note: string, expectedUpdatedAt?: string) {
  const { data, error } = await supabase.rpc('assign_case', {
    p_case_id: id, p_assignee: assignee, p_note: note.trim() || null, p_expected_updated_at: expectedUpdatedAt ?? null,
  });
  if (error) throw error;
  return data as CaseRow;
}

export interface DeleteCaseResult { ok: boolean; case_number: string; files_removed: number; files_failed: string[] }

export async function deleteCase(id: string): Promise<DeleteCaseResult> {
  const { invokeFunction } = await import('./functions');
  return invokeFunction<DeleteCaseResult>('delete-case', { case_id: id });
}
