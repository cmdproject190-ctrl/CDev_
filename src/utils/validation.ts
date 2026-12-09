import { PRIORITIES, STATUSES } from './labels';

export interface CaseFormValues {
  received_date: string;
  title: string;
  category_id: string;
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

  if (!DATE.test(v.received_date)) e.received_date = 'กรุณาระบุวันที่รับเรื่อง';
  if (len(v.title) < 3) e.title = 'ชื่อเรื่องต้องมีอย่างน้อย 3 ตัวอักษร';
  else if (len(v.title) > 200) e.title = 'ชื่อเรื่องยาวเกิน 200 ตัวอักษร';
  if (!v.category_id) e.category_id = 'กรุณาเลือกประเภทเคส';
  if (len(v.reporter_name) < 1) e.reporter_name = 'กรุณาระบุชื่อผู้แจ้ง';
  else if (len(v.reporter_name) > 120) e.reporter_name = 'ชื่อผู้แจ้งยาวเกิน 120 ตัวอักษร';
  if (len(v.department) > 120) e.department = 'ชื่อหน่วยงานยาวเกิน 120 ตัวอักษร';
  if (v.description.length > 10000) e.description = 'รายละเอียดยาวเกิน 10,000 ตัวอักษร';
  if (!PRIORITIES.includes(v.priority as never)) e.priority = 'กรุณาเลือกระดับความสำคัญ';
  if (!STATUSES.includes(v.status as never)) e.status = 'กรุณาเลือกสถานะ';
  if (v.resolution.length > 10000) e.resolution = 'แนวทางแก้ไขยาวเกิน 10,000 ตัวอักษร';
  if (v.note.length > 5000) e.note = 'หมายเหตุยาวเกิน 5,000 ตัวอักษร';
  if (v.due_date) {
    if (!DATE.test(v.due_date)) e.due_date = 'รูปแบบวันที่ไม่ถูกต้อง';
    else if (DATE.test(v.received_date) && v.due_date < v.received_date) {
      e.due_date = 'วันที่กำหนดเสร็จต้องไม่ก่อนวันที่รับเรื่อง';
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
  if (p.length < 8 || p.length > 72) return 'รหัสผ่านต้องยาว 8–72 ตัวอักษร';
  if (!/[A-Za-z]/.test(p) || !/[0-9]/.test(p)) return 'รหัสผ่านต้องมีทั้งตัวอักษรและตัวเลข';
  return null;
}

export function validateEmail(s: string): string | null {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim()) ? null : 'รูปแบบอีเมลไม่ถูกต้อง';
}
