export type Role = 'admin' | 'staff';
export type CaseStatus = 'new' | 'pending' | 'in_progress' | 'resolved' | 'closed' | 'rejected';
export type Priority = 'low' | 'medium' | 'high' | 'urgent';
export type HistoryAction =
  | 'created' | 'updated' | 'status_changed' | 'assigned' | 'note_added'
  | 'attachment_added' | 'attachment_deleted' | 'deleted'
  | 'restored' | 'purged' | 'attachment_restored';

export interface Profile {
  id: string;
  full_name: string;
  email: string;
  role: Role;
  department: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface ManagedUser extends Profile {
  last_sign_in_at: string | null;
  banned_until: string | null;
}

export interface Category {
  id: string;
  name: string;
  description: string | null;
  is_active: boolean;
  created_at: string;
}

export interface CaseModule {
  id: string;
  name: string;
  sort_order: number;
  is_active: boolean;
  created_at: string;
}

export interface Department {
  id: string;
  name: string;
  sort_order: number;
  is_active: boolean;
  created_at: string;
}

export interface Company {
  id: string;
  name: string;
  sort_order: number;
  is_active: boolean;
  created_at: string;
}

export interface CaseFunction {
  id: string;
  module_id: string;
  name: string;
  sort_order: number;
  is_active: boolean;
  created_at: string;
}

export interface CaseRow {
  id: string;
  case_number: string;
  received_date: string;
  title: string;
  description: string | null;
  category_id: string;
  module_id: string | null;
  function_id: string | null;
  company_id: string | null;
  reporter_name: string;
  department: string | null;
  priority: Priority;
  status: CaseStatus;
  assigned_to: string | null;
  resolution: string | null;
  due_date: string | null;
  note: string | null;
  created_by: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface PersonRef { id: string; full_name: string }

export interface CaseDetail extends CaseRow {
  category: { id: string; name: string } | null;
  assignee: PersonRef | null;
  creator: PersonRef | null;
  updater: PersonRef | null;
}

/** แถวจาก view cases_report (ใช้ในหน้ารายการและรายงาน) */
export interface CaseReportRow {
  id: string;
  case_number: string;
  received_date: string;
  title: string;
  reporter_name: string;
  department: string | null;
  category_name: string;
  priority: Priority;
  status: CaseStatus;
  assignee_name: string | null;
  due_date: string | null;
  resolution: string | null;
  is_overdue: boolean | null;
  created_by_name: string | null;
  created_at: string;
  updated_by_name: string | null;
  updated_at: string;
  category_id: string;
  assigned_to: string | null;
  module_name: string | null;
  function_name: string | null;
  module_id: string | null;
  function_id: string | null;
  company_name: string | null;
  company_id: string | null;
  /** ມີຫຼັງຣັນ migration 1400 */
  attachment_count?: number;
  note_count?: number;
}

export interface CaseHistoryRow {
  id: string;
  case_id: string | null;
  case_number: string;
  changed_by: string | null;
  action: HistoryAction;
  old_value: Record<string, unknown> | null;
  new_value: Record<string, unknown> | null;
  note: string | null;
  created_at: string;
  actor: { full_name: string } | null;
}

export interface Attachment {
  id: string;
  case_id: string;
  file_name: string;
  file_path: string;
  file_type: string;
  file_size: number;
  uploaded_by: string | null;
  created_at: string;
  uploader: { full_name: string } | null;
}

export interface SystemSetting {
  id: string;
  setting_key: string;
  setting_value: unknown;
  updated_at: string;
  updated_by: string | null;
}

export interface DashboardSummary {
  generated_at: string;
  total: number;
  by_status: Partial<Record<CaseStatus, number>>;
  by_priority: Partial<Record<Priority, number>>;
  overdue: number;
  /** open ມີຫຼັງຣັນ migration 1600 */
  by_category: { id: string; name: string; count: number; open?: number }[];
  /** new / pending / in_progress ມີຫຼັງຣັນ migration 1500, overdue ຫຼັງ 1600 */
  by_assignee: { id: string | null; name: string; count: number; open: number; new?: number; pending?: number; in_progress?: number; overdue?: number }[];
  /** id / name ເປັນ null = ເຄສທີ່ບໍ່ໄດ້ລະບຸ */
  by_company: { id: string | null; name: string | null; count: number; open: number }[];
  by_module: { id: string | null; name: string | null; count: number; open: number }[];
  by_department: { name: string | null; count: number; open: number }[];
  timeline: { period: string; created: number; resolved?: number }[];
  /** ຄີລຸ່ມນີ້ມີຫຼັງຣັນ migration 1500 */
  previous_total?: number | null;
  by_priority_open?: Partial<Record<Priority, number>>;
  attention?: { overdue: number; due_soon: number; unassigned: number };
  resolution?: { resolved: number; avg_days: number | null; with_due: number; on_time: number };
}
