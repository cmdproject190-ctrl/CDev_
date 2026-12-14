import { supabase } from '../lib/supabase';
import type { CaseReportRow, DashboardSummary } from '../types/database';
import { addDays, todayBangkok } from '../utils/format';

export async function getDashboard(from: string | null, to: string | null, bucket: 'day' | 'week' | 'month') {
  const { data, error } = await supabase.rpc('dashboard_summary', { p_from: from, p_to: to, p_bucket: bucket });
  if (error) throw error;
  return data as DashboardSummary;
}

/** ເຄສທີ່ຕ້ອງຈັດການດ່ວນ: ຍັງເປີດ ແລະ (ກາຍກຳນົດ / ຄົບກຳນົດພາຍໃນ 3 ວັນ / ຍັງບໍ່ມອບໝາຍ) */
export async function listAttentionCases(limit = 6): Promise<CaseReportRow[]> {
  const soon = addDays(todayBangkok(), 3);
  const { data, error } = await supabase.from('cases_report').select('*')
    .in('status', ['new', 'pending', 'in_progress'])
    .or(`due_date.lte.${soon},assigned_to.is.null`)
    .order('due_date', { ascending: true, nullsFirst: false })
    .order('created_at', { ascending: true })
    .limit(limit);
  if (error) throw error;
  return (data ?? []) as CaseReportRow[];
}
