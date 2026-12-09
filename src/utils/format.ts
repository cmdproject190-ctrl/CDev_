const TZ = 'Asia/Bangkok';

const dateFmt = new Intl.DateTimeFormat('th-TH', { timeZone: TZ, day: 'numeric', month: 'short', year: 'numeric' });
const dateTimeFmt = new Intl.DateTimeFormat('th-TH', {
  timeZone: TZ, day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
});
const monthFmt = new Intl.DateTimeFormat('th-TH', { timeZone: 'UTC', month: 'short', year: '2-digit' });
const dayFmt = new Intl.DateTimeFormat('th-TH', { timeZone: 'UTC', day: 'numeric', month: 'short' });
const numFmt = new Intl.NumberFormat('th-TH');

/** 'YYYY-MM-DD' (date only, ไม่มีเขตเวลา) -> Date ที่เวลาเที่ยงวัน UTC เพื่อไม่ให้วันเลื่อน */
function parseDateOnly(d: string): Date {
  return new Date(`${d.slice(0, 10)}T12:00:00Z`);
}

export function formatDate(d: string | null | undefined): string {
  if (!d) return '-';
  return dateFmt.format(d.length <= 10 ? parseDateOnly(d) : new Date(d));
}

export function formatDateTime(d: string | null | undefined): string {
  if (!d) return '-';
  return dateTimeFmt.format(new Date(d));
}

export function formatPeriod(d: string, bucket: 'day' | 'week' | 'month'): string {
  const date = parseDateOnly(d);
  return bucket === 'month' ? monthFmt.format(date) : dayFmt.format(date);
}

export function formatNumber(n: number): string {
  return numFmt.format(n);
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

/** วันนี้ตามเวลาไทยในรูปแบบ YYYY-MM-DD */
export function todayBangkok(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(now);
}

export function addDays(isoDate: string, days: number): string {
  const d = parseDateOnly(isoDate);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function isOverdue(dueDate: string | null, status: string, today = todayBangkok()): boolean {
  return !!dueDate && dueDate < today && !['resolved', 'closed', 'rejected'].includes(status);
}
