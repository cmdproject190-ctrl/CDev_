import { PRIORITIES, STATUSES } from './labels';
import { t } from '../i18n';

export interface CaseFormValues {
  received_date: string;
  title: string;
  category_id: string;
  module_id: string;
  function_id: string;
  company_id: string;
  reporter_name: string;
  department: string;
  description: string;
  priority: string;
  status: string;
  assigned_to: string;
  resolution: string;
  due_date: string;
  note: string;
}

export type FormErrors<T> = Partial<Record<keyof T, string>>;

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** ตรวจข้อมูลฝั่ง Frontend ให้ตรงกับข้อจำกัดใน Database */
export function validateCase(v: CaseFormValues): FormErrors<CaseFormValues> {
  const e: FormErrors<CaseFormValues> = {};
  const len = (s: string) => s.trim().length;

  if (!DATE.test(v.received_date)) e.received_date = t('ກະລຸນາລະບຸວັນທີຮັບເລື່ອງ');
  if (len(v.title) < 3) e.title = t('ຫົວຂໍ້ເລື່ອງຕ້ອງມີຢ່າງໜ້ອຍ 3 ຕົວອັກສອນ');
  else if (len(v.title) > 200) e.title = t('ຫົວຂໍ້ເລື່ອງຍາວເກີນ 200 ຕົວອັກສອນ');
  if (!v.category_id) e.category_id = t('ກະລຸນາເລືອກປະເພດເຄສ');
  if (len(v.reporter_name) < 1) e.reporter_name = t('ກະລຸນາລະບຸຊື່ຜູ້ແຈ້ງ');
  else if (len(v.reporter_name) > 120) e.reporter_name = t('ຊື່ຜູ້ແຈ້ງຍາວເກີນ 120 ຕົວອັກສອນ');
  if (len(v.department) > 120) e.department = t('ຊື່ໜ່ວຍງານຍາວເກີນ 120 ຕົວອັກສອນ');
  if (v.description.length > 10000) e.description = t('ລາຍລະອຽດຍາວເກີນ 10,000 ຕົວອັກສອນ');
  if (!PRIORITIES.includes(v.priority as never)) e.priority = t('ກະລຸນາເລືອກລະດັບຄວາມສຳຄັນ');
  if (!STATUSES.includes(v.status as never)) e.status = t('ກະລຸນາເລືອກສະຖານະ');
  if (v.resolution.length > 10000) e.resolution = t('ແນວທາງແກ້ໄຂຍາວເກີນ 10,000 ຕົວອັກສອນ');
  if (v.note.length > 5000) e.note = t('ໝາຍເຫດຍາວເກີນ 5,000 ຕົວອັກສອນ');
  if (v.due_date) {
    if (!DATE.test(v.due_date)) e.due_date = t('ຮູບແບບວັນທີບໍ່ຖືກຕ້ອງ');
    else if (DATE.test(v.received_date) && v.due_date < v.received_date) {
      e.due_date = t('ວັນທີກຳນົດສຳເລັດຕ້ອງບໍ່ກ່ອນວັນທີຮັບເລື່ອງ');
    }
  }
  return e;
}

/** แปลงค่าจากฟอร์มเป็น payload สำหรับ Supabase (สตริงว่าง -> null) */
export function toCasePayload(v: CaseFormValues) {
  const n = (s: string) => (s.trim() === '' ? null : s.trim());
  return {
    received_date: v.received_date,
    title: v.title.trim(),
    category_id: v.category_id,
    module_id: v.module_id || null,
    function_id: v.module_id ? v.function_id || null : null,
    company_id: v.company_id || null,
    reporter_name: v.reporter_name.trim(),
    department: n(v.department),
    description: n(v.description),
    priority: v.priority,
    status: v.status,
    assigned_to: v.assigned_to || null,
    resolution: n(v.resolution),
    due_date: v.due_date || null,
    note: n(v.note),
  };
}

export function validatePassword(p: string): string | null {
  if (p.length < 8 || p.length > 72) return t('ລະຫັດຜ່ານຕ້ອງຍາວ 8–72 ຕົວອັກສອນ');
  if (!/[A-Za-z]/.test(p) || !/[0-9]/.test(p)) return t('ລະຫັດຜ່ານຕ້ອງມີທັງຕົວອັກສອນ ແລະ ຕົວເລກ');
  return null;
}

export function validateEmail(s: string): string | null {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim()) ? null : t('ຮູບແບບອີເມວບໍ່ຖືກຕ້ອງ');
}
