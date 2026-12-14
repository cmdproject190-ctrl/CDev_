import { Link } from 'react-router-dom';
import type { CaseStatus } from '../../types/database';
import { STATUSES, STATUS_LABEL } from '../../utils/labels';
import { formatNumber } from '../../utils/format';
import { VIZ } from './theme';
import { t } from '../../i18n';

export const STATUS_COLOR: Record<CaseStatus, string> = {
  new: VIZ.statusNew, pending: VIZ.statusPending, in_progress: VIZ.statusProgress,
  resolved: VIZ.resolved, closed: '#a1a1aa', rejected: '#e5484d',
};

const R = 58;
const C = 2 * Math.PI * R;
const GAP = 2.5;

/** ວົງມົນສະຖານະເຄສ: ຈຳນວນລວມຢູ່ກາງ, ຕົວເລກແຕ່ລະສະຖານະຢູ່ຂ້າງ (ກົດຊື່ເພື່ອເບິ່ງລາຍການ) */
export function StatusDonut({ counts, total, link }: {
  counts: Partial<Record<CaseStatus, number>>;
  total: number;
  link: (status: CaseStatus) => string;
}) {
  const parts = STATUSES.map((s) => ({ s, n: counts[s] ?? 0 })).filter((p) => p.n > 0);
  const single = parts.length === 1;
  let offset = 0;
  return (
    <div className="donut-wrap">
      <svg width="148" height="148" viewBox="0 0 148 148" role="img" aria-label={t('ເຄສຕາມສະຖານະ ທັງໝົດ {0} ເຄສ', formatNumber(total))} className="flex-shrink-0">
        <circle cx="74" cy="74" r={R} fill="none" stroke="#f4f4f5" strokeWidth="16" />
        {parts.map(({ s, n }) => {
          const len = (n / total) * C;
          const dash = single ? `${C} 0` : `${Math.max(len - GAP, 0.5)} ${C - Math.max(len - GAP, 0.5)}`;
          const el = (
            <circle key={s} cx="74" cy="74" r={R} fill="none" stroke={STATUS_COLOR[s]} strokeWidth="16"
              strokeDasharray={dash} strokeDashoffset={-offset} transform="rotate(-90 74 74)">
              <title>{`${STATUS_LABEL[s]} ${formatNumber(n)}`}</title>
            </circle>
          );
          offset += len;
          return el;
        })}
        <text x="74" y="74" textAnchor="middle" fontSize="26" fontWeight="600" fill={VIZ.textPrimary}>{formatNumber(total)}</text>
        <text x="74" y="94" textAnchor="middle" fontSize="12" fill={VIZ.textSecondary}>{t('ເຄສ')}</text>
      </svg>
      <ul className="donut-legend">
        {STATUSES.map((s) => (
          <li key={s}>
            <span className="status-dot" style={{ background: STATUS_COLOR[s] }} aria-hidden="true" />
            <Link to={link(s)}>{STATUS_LABEL[s]}</Link>
            <span className="ms-auto fw-semibold tabular">{formatNumber(counts[s] ?? 0)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
