import type { CaseStatus, HistoryAction, Priority, Role } from '../types/database';

export const STATUSES: CaseStatus[] = ['new', 'pending', 'in_progress', 'resolved', 'closed', 'rejected'];
export const PRIORITIES: Priority[] = ['low', 'medium', 'high', 'urgent'];
export const OPEN_STATUSES: CaseStatus[] = ['new', 'pending', 'in_progress'];

export const STATUS_LABEL: Record<CaseStatus, string> = {
  new: 'เคสใหม่',
  pending: 'รอดำเนินการ',
  in_progress: 'กำลังดำเนินการ',
  resolved: 'แก้ไขแล้ว',
  closed: 'ปิดเคส',
  rejected: 'ไม่รับดำเนินการ',
};

export const STATUS_BADGE: Record<CaseStatus, string> = {
  new: 'badge-status badge-status-new',
  pending: 'badge-status badge-status-pending',
  in_progress: 'badge-status badge-status-progress',
  resolved: 'badge-status badge-status-resolved',
  closed: 'badge-status badge-status-closed',
  rejected: 'badge-status badge-status-rejected',
};

export const PRIORITY_LABEL: Record<Priority, string> = {
  low: 'ต่ำ',
  medium: 'ปานกลาง',
  high: 'สูง',
  urgent: 'เร่งด่วน',
};

export const PRIORITY_BADGE: Record<Priority, string> = {
  low: 'badge-priority badge-priority-low',
  medium: 'badge-priority badge-priority-medium',
  high: 'badge-priority badge-priority-high',
  urgent: 'badge-priority badge-priority-urgent',
};

export const ROLE_LABEL: Record<Role, string> = { admin: 'ผู้ดูแลระบบ', staff: 'เจ้าหน้าที่' };

export const ACTION_LABEL: Record<HistoryAction, string> = {
  created: 'สร้างเคส',
  updated: 'แก้ไขข้อมูล',
  status_changed: 'เปลี่ยนสถานะ',
  assigned: 'เปลี่ยนผู้รับผิดชอบ',
  note_added: 'เพิ่มบันทึก',
  attachment_added: 'แนบไฟล์',
  attachment_deleted: 'ลบไฟล์แนบ',
  deleted: 'ลบเคส',
};

export const FIELD_LABEL: Record<string, string> = {
  case_number: 'รหัสเคส',
  received_date: 'วันที่รับเรื่อง',
  title: 'ชื่อเรื่อง',
  description: 'รายละเอียด',
  category_id: 'ประเภทเคส',
  reporter_name: 'ชื่อผู้แจ้ง',
  department: 'หน่วยงาน',
  priority: 'ระดับความสำคัญ',
  status: 'สถานะ',
  assigned_to: 'ผู้รับผิดชอบ',
  resolution: 'แนวทางแก้ไข',
  due_date: 'วันที่กำหนดเสร็จ',
  note: 'หมายเหตุ',
};
