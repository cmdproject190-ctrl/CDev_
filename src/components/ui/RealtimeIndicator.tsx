import { RefreshCw } from 'lucide-react';
import type { RealtimeStatus } from '../../hooks/useRealtime';
import { t } from '../../i18n';

const LABEL: Record<RealtimeStatus, string> = {
  live: t('ອັບເດດອັດຕະໂນມັດ'),
  connecting: t('ກຳລັງເຊື່ອມຕໍ່...'),
  offline: t('ອັບເດດອັດຕະໂນມັດບໍ່ພ້ອມ'),
};

export function RealtimeIndicator({ status, onRefresh, refreshing }: { status: RealtimeStatus; onRefresh: () => void; refreshing?: boolean }) {
  return (
    <div className="d-flex align-items-center gap-2">
      <span className={`rt-dot rt-${status}`} aria-hidden="true" />
      <span className="small text-secondary d-none d-sm-inline">{LABEL[status]}</span>
      <button type="button" className="btn btn-sm btn-outline-secondary" onClick={onRefresh} disabled={refreshing} title={t('ດຶງຂໍ້ມູນຫຼ້າສຸດ')}>
        <RefreshCw size={14} className={refreshing ? 'spin' : ''} />
        <span className="ms-1">{t('ໂຫຼດໃໝ່')}</span>
      </button>
    </div>
  );
}
