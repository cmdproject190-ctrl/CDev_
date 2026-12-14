import { t } from '../i18n';
const TZ = 'Asia/Vientiane';

const LAO_MONTHS = [
  t('ມ.ກ.'), t('ກ.ພ.'), t('ມີ.ນ.'), t('ມ.ສ.'), t('ພ.ພ.'), t('ມິ.ຖ.'),
  t('ກ.ລ.'), t('ສ.ຫ.'), t('ກ.ຍ.'), t('ຕ.ລ.'), t('ພ.ຈ.'), t('ທ.ວ.'),
];

const numFmt = new Intl.NumberFormat('en-US');

const partsFmt = new Intl.DateTimeFormat('en-GB', {
  timeZone: TZ,
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

function getTzParts(date: Date) {
  const m = new Map(partsFmt.formatToParts(date).map((p) => [p.type, p.value]));
  return {
    year: Number(m.get('year')),
    month: Number(m.get('month')),
    day: Number(m.get('day')),
    hour: m.get('hour') ?? '00',
    minute: m.get('minute') ?? '00',
  };
}

/** 'YYYY-MM-DD' (date only, ไม่มีเขตเวลา) -> Date ที่เวลาเที่ยงวัน UTC เพื่อไม่ให้วันเลื่อน */
function parseDateOnly(d: string): Date {
  return new Date(`${d.slice(0, 10)}T12:00:00Z`);
}

export function formatDate(d: string | null | undefined): string {
  if (!d) return '-';
  if (d.length <= 10) {
    const [y, m, day] = d.split('-').map(Number);
    return `${day} ${LAO_MONTHS[m - 1] ?? m} ${y}`;
  }
  const p = getTzParts(new Date(d));
  return `${p.day} ${LAO_MONTHS[p.month - 1] ?? p.month} ${p.year}`;
}

export function formatDateTime(d: string | null | undefined): string {
  if (!d) return '-';
  const p = getTzParts(new Date(d));
  return `${p.day} ${LAO_MONTHS[p.month - 1] ?? p.month} ${p.year} ${p.hour}:${p.minute}`;
}

/** ເວລາ HH:MM ຕາມເຂດເວລາລາວ */
export function formatTime(d: string): string {
  const p = getTzParts(new Date(d));
  return `${p.hour}:${p.minute}`;
}

/** ວັນທີ 'YYYY-MM-DD' ຂອງ timestamp ຕາມເຂດເວລາລາວ (ໃຊ້ຈັດກຸ່ມຕາມວັນ) */
export function dayKey(d: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date(d));
}

export function formatPeriod(d: string, bucket: 'day' | 'week' | 'month'): string {
  const date = parseDateOnly(d);
  const y = date.getUTCFullYear();
  const m = date.getUTCMonth();
  const day = date.getUTCDate();
  return bucket === 'month' ? `${LAO_MONTHS[m]} ${String(y).slice(-2)}` : `${day} ${LAO_MONTHS[m]}`;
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

/** ຈຳນວນວັນຈາກ from ຫາ to (YYYY-MM-DD) */
export function daysBetween(from: string, to: string): number {
  return Math.round((parseDateOnly(to).getTime() - parseDateOnly(from).getTime()) / 86_400_000);
}

export type DueTone = 'over' | 'soon' | 'normal';

/** ເວລາທີ່ເຫຼືອກ່ອນຄົບກຳນົດ (ສະເພາະເຄສທີ່ຍັງເປີດ): ເກີນ / ໃກ້ (≤ 3 ວັນ) / ປົກກະຕິ */
export function dueInfo(dueDate: string | null, status: string, today = todayBangkok()): { text: string; tone: DueTone } | null {
  if (!dueDate || ['resolved', 'closed', 'rejected'].includes(status)) return null;
  const d = daysBetween(today, dueDate.slice(0, 10));
  if (d < 0) return { text: t('ເກີນ {0} ວັນ', -d), tone: 'over' };
  if (d === 0) return { text: t('ຄົບກຳນົດມື້ນີ້'), tone: 'soon' };
  return { text: t('ອີກ {0} ວັນ', d), tone: d <= 3 ? 'soon' : 'normal' };
}
