import type { CaseStatus, Priority } from '../types/database';

/*
 * ຄຳສັບທີ່ໃຊ້ຈັບຄູ່ຫົວຖັນ ແລະ ຄ່າໃນໄຟລ໌ Excel ທີ່ນຳເຂົ້າ
 * ຕ້ອງມີທັງພາສາລາວ ແລະ ອັງກິດສະເໝີ (ບໍ່ຂຶ້ນກັບພາສາທີ່ເລືອກໃນໜ້າເວັບ)
 * ຈຶ່ງເປັນຂໍ້ມູນ ບໍ່ແມ່ນຂໍ້ຄວາມສະແດງຜົນ: ຂໍ້ຄວາມທີ່ສະແດງໃຫ້ຜູ້ໃຊ້ເຫັນຍັງຜ່ານ t() ຕາມປົກກະຕິ
 */

export interface ColumnSpec<K extends string = string> {
  key: K;
  /** ຫົວຖັນພາສາລາວ (ໃຊ້ເປັນ key ແປພາສາ) */
  lo: string;
  /** ຊື່ອື່ນທີ່ຮັບໄດ້ ເຊັ່ນ ພາສາອັງກິດ */
  aliases: readonly string[];
  required?: boolean;
  width?: number;
}

export const CASE_COLUMNS = [
  { key: 'old_number', lo: 'ເລກເຄສເກົ່າ', aliases: ['Old case no.', 'old case number', 'old number'], width: 16 },
  { key: 'received_date', lo: 'ວັນທີຮັບເລື່ອງ', aliases: ['Received date', 'received'], width: 14 },
  { key: 'title', lo: 'ຫົວຂໍ້ເລື່ອງ', aliases: ['Title', 'Subject'], required: true, width: 32 },
  { key: 'description', lo: 'ລາຍລະອຽດ', aliases: ['Description', 'Details'], width: 40 },
  { key: 'category', lo: 'ປະເພດເຄສ', aliases: ['Category', 'ປະເພດ'], required: true, width: 18 },
  { key: 'reporter', lo: 'ຊື່ຜູ້ແຈ້ງ', aliases: ['Reporter', 'Reporter name', 'ຜູ້ແຈ້ງ'], required: true, width: 20 },
  { key: 'department', lo: 'ໜ່ວຍງານ/ພະແນກ', aliases: ['Department', 'ໜ່ວຍງານ', 'ພະແນກ'], width: 18 },
  { key: 'company', lo: 'BU & ບໍລິສັດ', aliases: ['BU & Company', 'Company', 'BU', 'ບໍລິສັດ'], width: 20 },
  { key: 'module', lo: 'Module', aliases: [], width: 16 },
  { key: 'function', lo: 'Function', aliases: [], width: 20 },
  { key: 'priority', lo: 'ລະດັບຄວາມສຳຄັນ', aliases: ['Priority'], width: 14 },
  { key: 'status', lo: 'ສະຖານະ', aliases: ['Status'], width: 16 },
  { key: 'assignee', lo: 'ຜູ້ຮັບຜິດຊອບ', aliases: ['Assignee', 'Assigned to'], width: 20 },
  { key: 'due_date', lo: 'ວັນທີກຳນົດສຳເລັດ', aliases: ['Due date', 'Due'], width: 14 },
  { key: 'resolution', lo: 'ແນວທາງແກ້ໄຂ', aliases: ['Resolution'], width: 32 },
  { key: 'note', lo: 'ໝາຍເຫດ', aliases: ['Note', 'Notes', 'Remark'], width: 24 },
] as const satisfies readonly ColumnSpec[];

export type CaseColumnKey = (typeof CASE_COLUMNS)[number]['key'];

export const STATUS_WORDS: Record<CaseStatus, string[]> = {
  new: ['ເຄສໃໝ່', 'ໃໝ່', 'New'],
  pending: ['ລໍຖ້າດຳເນີນການ', 'ລໍຖ້າ', 'Pending'],
  in_progress: ['ກຳລັງດຳເນີນການ', 'In progress', 'in-progress'],
  resolved: ['ແກ້ໄຂແລ້ວ', 'Resolved', 'Done'],
  closed: ['ປິດເຄສ', 'ປິດແລ້ວ', 'Closed'],
  rejected: ['ບໍ່ຮັບດຳເນີນການ', 'Rejected'],
};
export const PRIORITY_WORDS: Record<Priority, string[]> = {
  low: ['ຕ່ຳ', 'Low'],
  medium: ['ປານກາງ', 'ກາງ', 'Medium', 'Normal'],
  high: ['ສູງ', 'High'],
  urgent: ['ຮີບດ່ວນ', 'ດ່ວນ', 'Urgent'],
};


/** ຖັນຊື່ ສຳລັບນຳເຂົ້າ ໜ່ວຍງານ/ພະແນກ ແລະ BU & ບໍລິສັດ */
export const NAME_COLUMN: ColumnSpec<'name'> = {
  key: 'name', lo: 'ຊື່',
  aliases: ['Name', 'ໜ່ວຍງານ/ພະແນກ', 'ໜ່ວຍງານ', 'ພະແນກ', 'Department', 'BU & ບໍລິສັດ', 'ບໍລິສັດ', 'BU & Company', 'Company'],
};
