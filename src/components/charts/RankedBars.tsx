import { Link } from 'react-router-dom';
import { formatNumber } from '../../utils/format';
import { t } from '../../i18n';

export interface RankedItem {
  key: string;
  label: string;
  value: number;
  detail?: string;
  /** ລິ້ງໄປໜ້າລາຍການເຄສທີ່ກອງແລ້ວ */
  to?: string;
  /** ແຖວຮອງ ເຊັ່ນ ບໍ່ລະບຸ / ອື່ນໆ (ສີຈາງລົງ) */
  muted?: boolean;
}

/**
 * แท่งแนวนอนเรียงจากมากไปน้อย สีเดียว ค่าที่ปลายแท่ง
 * ใช้ HTML ล้วนเพื่อให้ชื่อภาษาไทยยาวๆ ตัดบรรทัดได้ดีบนมือถือ
 */
export function RankedBars({ items, emptyText = t('ບໍ່ມີຂໍ້ມູນ') }: { items: RankedItem[]; emptyText?: string }) {
  if (!items.length) return <div className="text-secondary small py-4 text-center">{emptyText}</div>;
  const max = Math.max(...items.map((i) => i.value), 1);
  return (
    <ul className="ranked-bars">
      {items.map((it) => (
        <li key={it.key} className={`ranked-row${it.muted ? ' ranked-muted' : ''}`} title={it.detail ? `${it.label}: ${it.detail}` : `${it.label}: ${formatNumber(it.value)}`}>
          <span className="ranked-label">{it.to ? <Link to={it.to}>{it.label}</Link> : it.label}</span>
          <span className="ranked-track">
            <span className="ranked-bar" style={{ width: `${Math.max(2, (it.value / max) * 100)}%` }} />
            <span className="ranked-value tabular">{formatNumber(it.value)}</span>
          </span>
          {it.detail && <span className="ranked-detail">{it.detail}</span>}
        </li>
      ))}
    </ul>
  );
}
