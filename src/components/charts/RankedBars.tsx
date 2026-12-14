import { Link } from 'react-router-dom';
import { formatNumber } from '../../utils/format';
import { t } from '../../i18n';

export interface RankedItem {
  key: string;
  label: string;
  value: number;
  /** ຂໍ້ຄວາມສັ້ນຕໍ່ທ້າຍຕົວເລກ (ໃຊ້ເມື່ອບໍ່ມີ open) */
  detail?: string;
  /** ຈຳນວນທີ່ຍັງຄ້າງ: ແຖບສີເຂັ້ມພາຍໃນແຖບທັງໝົດ */
  open?: number;
  /** ລິ້ງໄປໜ້າລາຍການເຄສທີ່ກອງແລ້ວ */
  to?: string;
  /** ແຖວຮອງ ເຊັ່ນ ບໍ່ລະບຸ / ອື່ນໆ (ສີຈາງລົງ) */
  muted?: boolean;
}

/**
 * ແຖບແນວນອນຮຽງຈາກຫຼາຍຫາໜ້ອຍ: ຊື່ ແລະ ຕົວເລກຢູ່ແຖວດຽວ ແຖບບາງຢູ່ລຸ່ມ
 * ຖ້າມີ open: ສ່ວນທີ່ຍັງຄ້າງເປັນສີເຂັ້ມ ສ່ວນທີ່ເຫຼືອເປັນສີອ່ອນ (ມີ legend)
 */
export function RankedBars({ items, emptyText = t('ບໍ່ມີຂໍ້ມູນ') }: { items: RankedItem[]; emptyText?: string }) {
  if (!items.length) return <div className="text-secondary small py-4 text-center">{emptyText}</div>;
  const max = Math.max(...items.map((i) => i.value), 1);
  const split = items.some((i) => i.open !== undefined);
  return (
    <>
      <ul className={`ranked-bars${split ? ' ranked-split' : ''}`}>
        {items.map((it) => {
          const note = it.open !== undefined
            ? (it.open > 0 ? t('ຄ້າງ {0}', formatNumber(it.open)) : t('ສຳເລັດທັງໝົດ'))
            : it.detail;
          return (
            <li key={it.key} className={`ranked-row${it.muted ? ' ranked-muted' : ''}`} title={`${it.label}: ${formatNumber(it.value)}${note ? ` · ${note}` : ''}`}>
              <div className="ranked-top">
                <span className="ranked-label">{it.to ? <Link to={it.to}>{it.label}</Link> : it.label}</span>
                <span className="ranked-value tabular">
                  {formatNumber(it.value)}
                  {note && <span className={`ranked-note${it.open === 0 ? ' ranked-done' : ''}`}> · {note}</span>}
                </span>
              </div>
              <div className="ranked-track">
                <span className="ranked-bar" style={{ width: `${Math.max(2, (it.value / max) * 100)}%` }}>
                  {split && (it.open ?? 0) > 0 && <span className="ranked-bar-open" style={{ width: `${((it.open ?? 0) / Math.max(it.value, 1)) * 100}%` }} />}
                </span>
              </div>
            </li>
          );
        })}
      </ul>
      {split && (
        <div className="chart-legend mt-3" aria-hidden="true">
          <span><span className="legend-swatch ranked-swatch-open" />{t('ຍັງຄ້າງ')}</span>
          <span><span className="legend-swatch ranked-swatch-all" />{t('ທັງໝົດ')}</span>
        </div>
      )}
    </>
  );
}
