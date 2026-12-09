import { supabase } from '../lib/supabase';
import type { CaseHistoryRow, HistoryAction } from '../types/database';

const SELECT = '*, actor:profiles!case_history_changed_by_fkey(full_name)';

export async function listCaseHistory(caseId: string): Promise<CaseHistoryRow[]> {
  const { data, error } = await supabase
    .from('case_history').select(SELECT).eq('case_id', caseId).order('created_at', { ascending: false }).limit(500);
  if (error) throw error;
  return (data ?? []) as CaseHistoryRow[];
}

export interface HistoryFilters {
  action?: HistoryAction | '';
  changedBy?: string;
  caseNumber?: string;
  from?: string;
  to?: string;
}

export async function listHistory(f: HistoryFilters, page: number, pageSize: number) {
  let q = supabase.from('case_history').select(SELECT, { count: 'exact' });
  if (f.action) q = q.eq('action', f.action);
  if (f.changedBy) q = q.eq('changed_by', f.changedBy);
  const cn = f.caseNumber?.replace(/[,()"\\%*]/g, '').trim();
  if (cn) q = q.ilike('case_number', `%${cn}%`);
  if (f.from) q = q.gte('created_at', `${f.from}T00:00:00+07:00`);
  if (f.to) q = q.lte('created_at', `${f.to}T23:59:59.999+07:00`);
  const start = (page - 1) * pageSize;
  const { data, error, count } = await q.order('created_at', { ascending: false }).range(start, start + pageSize - 1);
  if (error) throw error;
  return { rows: (data ?? []) as CaseHistoryRow[], total: count ?? 0 };
}

export async function addNote(caseId: string, userId: string, note: string) {
  const { error } = await supabase
    .from('case_history').insert({ case_id: caseId, action: 'note_added', note: note.trim(), changed_by: userId });
  if (error) throw error;
}
