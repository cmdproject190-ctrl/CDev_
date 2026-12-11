import { supabase } from '../lib/supabase';
import type { CaseFunction, CaseModule, Category, Company, Department, Profile, SystemSetting } from '../types/database';

export async function listCategories(): Promise<Category[]> {
  const { data, error } = await supabase.from('case_categories').select('*').order('name');
  if (error) throw error;
  return (data ?? []) as Category[];
}

export async function createCategory(name: string, description: string) {
  const { error } = await supabase.from('case_categories').insert({ name: name.trim(), description: description.trim() || null });
  if (error) throw error;
}

export async function updateCategory(id: string, patch: Partial<Pick<Category, 'name' | 'description' | 'is_active'>>) {
  const { data, error } = await supabase.from('case_categories').update(patch).eq('id', id).select('id');
  if (error) throw error;
  if (!data?.length) throw new Error('not permitted');
}

export async function deleteCategory(id: string) {
  const { data, error } = await supabase.from('case_categories').delete().eq('id', id).select('id');
  if (error) throw error;
  if (!data?.length) throw new Error('not permitted');
}

export async function listModules(): Promise<CaseModule[]> {
  const { data, error } = await supabase.from('case_modules').select('*').order('sort_order').order('name');
  if (error) throw error;
  return (data ?? []) as CaseModule[];
}

export async function listFunctions(): Promise<CaseFunction[]> {
  const { data, error } = await supabase.from('case_functions').select('*').order('sort_order').order('name');
  if (error) throw error;
  return (data ?? []) as CaseFunction[];
}

export async function listDepartments(): Promise<Department[]> {
  const { data, error } = await supabase.from('departments').select('*').order('sort_order').order('name');
  if (error) throw error;
  return (data ?? []) as Department[];
}

export async function listCompanies(): Promise<Company[]> {
  const { data, error } = await supabase.from('companies').select('*').order('sort_order').order('name');
  if (error) throw error;
  return (data ?? []) as Company[];
}

/** ຕາຕະລາງລາຍການທີ່ມີ name + sort_order + is_active */
type ModuleTable = 'case_modules' | 'case_functions' | 'departments' | 'companies';

export async function createModuleItem(table: ModuleTable, row: { name: string; sort_order: number; module_id?: string }) {
  const { error } = await supabase.from(table).insert({ ...row, name: row.name.trim() });
  if (error) throw error;
}

export async function updateModuleItem(table: ModuleTable, id: string, patch: { name?: string; sort_order?: number; is_active?: boolean }) {
  const { data, error } = await supabase.from(table).update(patch).eq('id', id).select('id');
  if (error) throw error;
  if (!data?.length) throw new Error('not permitted');
}

export async function deleteModuleItem(table: ModuleTable, id: string) {
  const { data, error } = await supabase.from(table).delete().eq('id', id).select('id');
  if (error) throw error;
  if (!data?.length) throw new Error('not permitted');
}

export async function listMembers(): Promise<Profile[]> {
  const { data, error } = await supabase.from('profiles').select('*').order('full_name');
  if (error) throw error;
  return (data ?? []) as Profile[];
}

export async function listSettings(): Promise<SystemSetting[]> {
  const { data, error } = await supabase.from('system_settings').select('*').order('setting_key');
  if (error) throw error;
  return (data ?? []) as SystemSetting[];
}

export async function saveSetting(key: string, value: unknown) {
  const { error } = await supabase
    .from('system_settings').upsert({ setting_key: key, setting_value: value }, { onConflict: 'setting_key' });
  if (error) throw error;
}
