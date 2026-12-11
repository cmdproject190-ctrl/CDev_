import { ChevronLeft, ChevronRight } from 'lucide-react';
import { formatNumber } from '../../utils/format';
import { t } from '../../i18n';

interface Props {
  page: number;
  pageSize: number;
  total: number;
  onPage: (p: number) => void;
  onPageSize?: (n: number) => void;
}

export function Pagination({ page, pageSize, total, onPage, onPageSize }: Props) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  return (
    <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 pt-3">
      <div className="text-secondary small">
        {t('ສະແດງ')} {formatNumber(from)}–{formatNumber(to)} {t('ຈາກ')} {formatNumber(total)} {t('ລາຍການ')}
      </div>
      <div className="d-flex align-items-center gap-2">
        {onPageSize && (
          <select className="form-select form-select-sm w-auto" value={pageSize} aria-label={t('ຈຳນວນຕໍ່ໜ້າ')}
            onChange={(e) => onPageSize(Number(e.target.value))}>
            {[10, 20, 50, 100].map((n) => <option key={n} value={n}>{n} {t('/ ໜ້າ')}</option>)}
          </select>
        )}
        <button type="button" className="btn btn-sm btn-outline-secondary" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label={t('ໜ້າກ່ອນ')}>
          <ChevronLeft size={16} />
        </button>
        <span className="small text-nowrap">{t('ໜ້າ')} {page} / {pages}</span>
        <button type="button" className="btn btn-sm btn-outline-secondary" disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label={t('ໜ້າຖັດໄປ')}>
          <ChevronRight size={16} />
        </button>
      </div>
    </div>
  );
}
