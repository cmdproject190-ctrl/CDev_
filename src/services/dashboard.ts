import { supabase } from '../lib/supabase';
import type { DashboardSummary } from '../types/database';

export async function getDashboard(from: string | null, to: string | null, bucket: 'day' | 'week' | 'month') {
  const { data, error } = await supabase.rpc('dashboard_summary', { p_from: from, p_to: to, p_bucket: bucket });
  if (error) throw error;
  return data as DashboardSummary;
}
