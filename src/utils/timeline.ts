// เติมช่วงเวลาที่ไม่มีเคสให้เป็น 0 เพื่อไม่ให้แกนเวลาของกราฟกระโดดข้ามช่วง
export type Bucket = 'day' | 'week' | 'month';
export interface TimelineRow { period: string; created: number; resolved?: number }

const iso = (d: Date) => d.toISOString().slice(0, 10);
const parse = (s: string) => new Date(`${s.slice(0, 10)}T00:00:00Z`);

/** ต้นช่วงแบบเดียวกับ date_trunc ของ Postgres (สัปดาห์เริ่มวันจันทร์) */
export function truncDate(s: string, bucket: Bucket): string {
  const d = parse(s);
  if (bucket === 'month') return `${s.slice(0, 7)}-01`;
  if (bucket === 'week') d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return iso(d);
}

function next(s: string, bucket: Bucket): string {
  const d = parse(s);
  if (bucket === 'day') d.setUTCDate(d.getUTCDate() + 1);
  else if (bucket === 'week') d.setUTCDate(d.getUTCDate() + 7);
  else d.setUTCMonth(d.getUTCMonth() + 1);
  return iso(d);
}

/**
 * from = วันเริ่มของช่วงที่เลือก (null = ตั้งแต่ข้อมูลแรก), today = วันนี้ (ใช้เป็นช่วงสุดท้าย)
 * ไม่มีข้อมูลเลย คืนรายการว่าง (ให้หน้าเว็บแสดง "ไม่มีข้อมูล" ตามเดิม)
 */
export function fillTimeline(rows: TimelineRow[], bucket: Bucket, from: string | null, today: string): TimelineRow[] {
  if (!rows.length) return [];
  const twoSeries = rows.some((r) => r.resolved !== undefined);
  // รวมตามต้นช่วง (กันกรณีวันที่ไม่ตรงต้นช่วงพอดี)
  const byPeriod = new Map<string, TimelineRow>();
  for (const r of rows) {
    const k = truncDate(r.period, bucket);
    const prev = byPeriod.get(k);
    byPeriod.set(k, prev
      ? { period: k, created: prev.created + r.created, ...(twoSeries ? { resolved: (prev.resolved ?? 0) + (r.resolved ?? 0) } : {}) }
      : { ...r, period: k });
  }
  const keys = [...byPeriod.keys()].sort();
  let cur = [from ? truncDate(from, bucket) : keys[0], keys[0]].sort()[0];
  const end = [truncDate(today, bucket), keys[keys.length - 1]].sort()[1];
  const out: TimelineRow[] = [];
  for (let guard = 0; cur <= end && guard < 2000; guard++, cur = next(cur, bucket)) {
    out.push(byPeriod.get(cur) ?? { period: cur, created: 0, ...(twoSeries ? { resolved: 0 } : {}) });
  }
  return out;
}
