import type { CaseStatus, HistoryAction, Priority, Role } from '../types/database';
import { lang, t } from '../i18n';

export const STATUSES: CaseStatus[] = ['new', 'pending', 'in_progress', 'resolved', 'closed', 'rejected'];
export const PRIORITIES: Priority[] = ['low', 'medium', 'high', 'urgent'];
export const OPEN_STATUSES: CaseStatus[] = ['new', 'pending', 'in_progress'];

export const STATUS_LABEL: Record<CaseStatus, string> = {
  new: t('ເຄສໃໝ່'),
  pending: t('ລໍຖ້າດຳເນີນການ'),
  in_progress: t('ກຳລັງດຳເນີນການ'),
  resolved: t('ແກ້ໄຂແລ້ວ'),
  closed: t('ປິດເຄສ'),
  rejected: t('ບໍ່ຮັບດຳເນີນການ'),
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
  low: t('ຕ່ຳ'),
  medium: t('ປານກາງ'),
  high: t('ສູງ'),
  urgent: t('ຮີບດ່ວນ'),
};

export const PRIORITY_BADGE: Record<Priority, string> = {
  low: 'badge-priority badge-priority-low',
  medium: 'badge-priority badge-priority-medium',
  high: 'badge-priority badge-priority-high',
  urgent: 'badge-priority badge-priority-urgent',
};

export const ROLE_LABEL: Record<Role, string> = { admin: t('ຜູ້ດູແລລະບົບ'), staff: t('ເຈົ້າໜ້າທີ່') };

/** ປ້າຍການກະທຳໃນປະຫວັດ: ພາສາອັງກິດໃຊ້ຮູບອະດີດ (ຕ່າງຈາກປຸ່ມທີ່ໃຊ້ຂໍ້ຄວາມລາວດຽວກັນ) */
export const ACTION_LABEL: Record<HistoryAction, string> = lang === 'en'
  ? {
    created: 'Case created',
    updated: 'Details edited',
    status_changed: 'Status changed',
    assigned: 'Assignee changed',
    note_added: 'Note added',
    attachment_added: 'File attached',
    attachment_deleted: 'Attachment deleted',
    deleted: 'Moved to trash',
    restored: 'Case restored',
    purged: 'Permanently deleted',
    attachment_restored: 'Attachment restored',
  }
  : {
    created: 'ສ້າງເຄສ',
    updated: 'ແກ້ໄຂຂໍ້ມູນ',
    status_changed: 'ປ່ຽນສະຖານະ',
    assigned: 'ປ່ຽນຜູ້ຮັບຜິດຊອບ',
    note_added: 'ເພີ່ມບັນທຶກ',
    attachment_added: 'ແນບໄຟລ໌',
    attachment_deleted: 'ລຶບໄຟລ໌ແນບ',
    deleted: 'ຍ້າຍໄປຖັງຂີ້ເຫຍື້ອ',
    restored: 'ກູ້ຄືນເຄສ',
    purged: 'ລຶບຖາວອນ',
    attachment_restored: 'ກູ້ຄືນໄຟລ໌ແນບ',
  };

export const FIELD_LABEL: Record<string, string> = {
  case_number: t('ລະຫັດເຄສ'),
  received_date: t('ວັນທີຮັບເລື່ອງ'),
  title: t('ຫົວຂໍ້ເລື່ອງ'),
  description: t('ລາຍລະອຽດ'),
  category_id: t('ປະເພດເຄສ'),
  module_id: 'Module',
  function_id: 'Function',
  company_id: t('BU & ບໍລິສັດ'),
  reporter_name: t('ຊື່ຜູ້ແຈ້ງ'),
  department: t('ໜ່ວຍງານ/ພະແນກ'),
  priority: t('ລະດັບຄວາມສຳຄັນ'),
  status: t('ສະຖານະ'),
  assigned_to: t('ຜູ້ຮັບຜິດຊອບ'),
  resolution: t('ແນວທາງແກ້ໄຂ'),
  due_date: t('ວັນທີກຳນົດສຳເລັດ'),
  note: t('ໝາຍເຫດ'),
};
