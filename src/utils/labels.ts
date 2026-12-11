import type { CaseStatus, HistoryAction, Priority, Role } from '../types/database';

export const STATUSES: CaseStatus[] = ['new', 'pending', 'in_progress', 'resolved', 'closed', 'rejected'];
export const PRIORITIES: Priority[] = ['low', 'medium', 'high', 'urgent'];
export const OPEN_STATUSES: CaseStatus[] = ['new', 'pending', 'in_progress'];

export const STATUS_LABEL: Record<CaseStatus, string> = {
  new: 'ເຄສໃໝ່',
  pending: 'ລໍຖ້າດຳເນີນການ',
  in_progress: 'ກຳລັງດຳເນີນການ',
  resolved: 'ແກ້ໄຂແລ້ວ',
  closed: 'ປິດເຄສ',
  rejected: 'ບໍ່ຮັບດຳເນີນການ',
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
  low: 'ຕ່ຳ',
  medium: 'ປານກາງ',
  high: 'ສູງ',
  urgent: 'ຮີບດ່ວນ',
};

export const PRIORITY_BADGE: Record<Priority, string> = {
  low: 'badge-priority badge-priority-low',
  medium: 'badge-priority badge-priority-medium',
  high: 'badge-priority badge-priority-high',
  urgent: 'badge-priority badge-priority-urgent',
};

export const ROLE_LABEL: Record<Role, string> = { admin: 'ຜູ້ດູແລລະບົບ', staff: 'ເຈົ້າໜ້າທີ່' };

export const ACTION_LABEL: Record<HistoryAction, string> = {
  created: 'ສ້າງເຄສ',
  updated: 'ແກ້ໄຂຂໍ້ມູນ',
  status_changed: 'ປ່ຽນສະຖານະ',
  assigned: 'ປ່ຽນຜູ້ຮັບຜິດຊອບ',
  note_added: 'ເພີ່ມບັນທຶກ',
  attachment_added: 'ແນບໄຟລ໌',
  attachment_deleted: 'ລຶບໄຟລ໌ແນບ',
  deleted: 'ລຶບເຄສ',
};

export const FIELD_LABEL: Record<string, string> = {
  case_number: 'ລະຫັດເຄສ',
  received_date: 'ວັນທີຮັບເລື່ອງ',
  title: 'ຫົວຂໍ້ເລື່ອງ',
  description: 'ລາຍລະອຽດ',
  category_id: 'ປະເພດເຄສ',
  module_id: 'Module',
  function_id: 'Function',
  company_id: 'BU & ບໍລິສັດ',
  reporter_name: 'ຊື່ຜູ້ແຈ້ງ',
  department: 'ໜ່ວຍງານ',
  priority: 'ລະດັບຄວາມສຳຄັນ',
  status: 'ສະຖານະ',
  assigned_to: 'ຜູ້ຮັບຜິດຊອບ',
  resolution: 'ແນວທາງແກ້ໄຂ',
  due_date: 'ວັນທີກຳນົດສຳເລັດ',
  note: 'ໝາຍເຫດ',
};
