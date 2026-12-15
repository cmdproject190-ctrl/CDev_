// แปลงข้อมูลสำรองเป็นรูปแบบที่เขียนลง Excel ได้ (ไม่มีการเรียก network ในไฟล์นี้ เพื่อให้ทดสอบได้)

export type Row = Record<string, unknown>;
export type Cell = string | number | boolean | null;

/** Excel เก็บข้อความได้สูงสุด 32,767 ตัวอักษรต่อช่อง */
export const EXCEL_CELL_MAX = 32767;

/** รวมชื่อคอลัมน์จากทุกแถวตามลำดับที่พบ (บางแถวอาจไม่มีบางคอลัมน์) */
export function columnsOf(rows: Row[]): string[] {
  const seen = new Set<string>();
  for (const r of rows) for (const k of Object.keys(r)) seen.add(k);
  return [...seen];
}

/** ค่า 1 ช่อง: object/array เก็บเป็น JSON, ข้อความยาวเกินถูกตัด (คืน truncated=true ให้แจ้งผู้ใช้) */
export function toCell(v: unknown): { value: Cell; truncated: boolean } {
  if (v === null || v === undefined) return { value: null, truncated: false };
  if (typeof v === 'number' || typeof v === 'boolean') return { value: v, truncated: false };
  const s = typeof v === 'string' ? v : JSON.stringify(v);
  if (s.length > EXCEL_CELL_MAX) return { value: s.slice(0, EXCEL_CELL_MAX), truncated: true };
  return { value: s, truncated: false };
}

/** ตารางหนึ่ง -> แถวหัว + ข้อมูล; ตารางว่างได้แถวหัวว่าง */
export function toSheetRows(rows: Row[]): { header: string[]; data: Cell[][]; truncatedCells: number } {
  const header = columnsOf(rows);
  let truncatedCells = 0;
  const data = rows.map((r) => header.map((k) => {
    const c = toCell(r[k]);
    if (c.truncated) truncatedCells++;
    return c.value;
  }));
  return { header, data, truncatedCells };
}

/** ชื่อไฟล์ เช่น cmd-backup-20261215-1430.xlsx (เวลาไทย) */
export function backupFileName(ext: 'xlsx' | 'json', now: Date = new Date()): string {
  const p = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(now);
  const g = (t: string) => p.find((x) => x.type === t)?.value ?? '';
  return `cmd-backup-${g('year')}${g('month')}${g('day')}-${g('hour')}${g('minute')}.${ext}`;
}

/** จำนวนวันตั้งแต่สำรองครั้งล่าสุด (ปัดลง) */
export function daysSince(iso: string, now: Date = new Date()): number {
  return Math.floor((now.getTime() - new Date(iso).getTime()) / 86_400_000);
}
