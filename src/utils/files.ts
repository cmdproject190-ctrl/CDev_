import { t } from '../i18n';
export const MAX_FILE_BYTES = 10 * 1024 * 1024;

export const ALLOWED_TYPES: Record<string, string> = {
  'application/pdf': 'PDF',
  'image/jpeg': 'JPG',
  'image/png': 'PNG',
  'image/webp': 'WEBP',
  'application/msword': 'DOC',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'DOCX',
  'application/vnd.ms-excel': 'XLS',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'XLSX',
  'text/plain': 'TXT',
  'text/csv': 'CSV',
};

const EXT_TO_TYPE: Record<string, string> = {
  pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  txt: 'text/plain', csv: 'text/csv',
};

export const ACCEPT_ATTR = Object.keys(EXT_TO_TYPE).map((e) => `.${e}`).join(',');

/** บางเบราว์เซอร์ให้ type ว่างหรือผิด (เช่น CSV บน Windows) จึงใช้นามสกุลช่วย */
export function resolveFileType(file: { name: string; type: string }): string | null {
  if (file.type && ALLOWED_TYPES[file.type]) return file.type;
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  return EXT_TO_TYPE[ext] ?? null;
}

export function checkFile(file: { name: string; type: string; size: number }, maxBytes = MAX_FILE_BYTES): string | null {
  if (!resolveFileType(file)) return t('ບໍ່ຮອງຮັບໄຟລ໌ຊະນິດນີ້ ({0})', file.name);
  if (file.size <= 0) return t('ໄຟລ໌ວ່າງ ({0})', file.name);
  if (file.size > maxBytes) return t('ໄຟລ໌ໃຫຍ່ເກີນ {0} MB ({1})', Math.round(maxBytes / 1024 / 1024), file.name);
  return null;
}

/** ชื่อไฟล์สำหรับ path ใน Storage: ตัด path, อักขระพิเศษ และจำกัดความยาว (ชื่อจริงเก็บใน DB) */
export function safeStorageName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? 'file';
  const dot = base.lastIndexOf('.');
  const ext = dot > 0 ? base.slice(dot + 1).toLowerCase().replace(/[^a-z0-9]/g, '') : '';
  const stem = (dot > 0 ? base.slice(0, dot) : base)
    .normalize('NFKD')
    .replace(/[^A-Za-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'file';
  return ext ? `${stem}.${ext}` : stem;
}
