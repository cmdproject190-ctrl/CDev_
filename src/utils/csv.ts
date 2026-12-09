export interface ExportColumn<T> {
  header: string;
  value: (row: T) => string | number | null | undefined;
  width?: number;
}

function escapeCsv(v: unknown): string {
  if (v === null || v === undefined) return '';
  let s = String(v);
  // กัน CSV/formula injection เมื่อเปิดใน Excel
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv<T>(rows: T[], columns: ExportColumn<T>[]): string {
  const lines = [columns.map((c) => escapeCsv(c.header)).join(',')];
  for (const r of rows) lines.push(columns.map((c) => escapeCsv(c.value(r))).join(','));
  // BOM ทำให้ Excel อ่านภาษาไทยถูกต้อง
  return '﻿' + lines.join('\r\n');
}

export function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportCsv<T>(rows: T[], columns: ExportColumn<T>[], fileName: string) {
  downloadBlob(new Blob([toCsv(rows, columns)], { type: 'text/csv;charset=utf-8' }), fileName);
}

/** โหลดไลบรารี Excel เมื่อจำเป็นเท่านั้น เพื่อไม่ให้หน้าเว็บหลักใหญ่ขึ้น */
export async function exportXlsx<T>(rows: T[], columns: ExportColumn<T>[], fileName: string, sheet = 'Cases') {
  const { default: writeXlsxFile } = await import('write-excel-file/browser');
  const header = columns.map((c) => ({ value: c.header, fontWeight: 'bold' as const }));
  const data = rows.map((r) => columns.map((c) => {
    const v = c.value(r);
    return v === null || v === undefined ? null : v;
  }));
  await writeXlsxFile([header, ...data], {
    sheet,
    columns: columns.map((c) => ({ width: c.width ?? 18 })),
  }).toFile(fileName);
}
