import { RefreshCw } from 'lucide-react';
import type { RealtimeStatus } from '../../hooks/useRealtime';

const LABEL: Record<RealtimeStatus, string> = {
  live: 'ອັບເດດອັດຕະໂນມັດ',
  connecting: 'ກຳລັງເຊື່ອມຕໍ່...',
  offline: 'ອັບເດດອັດຕະໂນມັດບໍ່ພ້ອມ',
};

export function RealtimeIndicator({ status, onRefresh, refreshing }: { status: RealtimeStatus; onRefresh: () => void; refreshing?: boolean }) {
  return (
    <div className="d-flex align-items-center gap-2">
      <span className={`rt-dot rt-${status}`} aria-hidden="true" />
      <span className="small text-secondary d-none d-sm-inline">{LABEL[status]}</span>
      <button type="button" className="btn btn-sm btn-outline-secondary" onClick={onRefresh} disabled={refreshing} title="ດຶງຂໍ້ມູນຫຼ້າສຸດ">
        <RefreshCw size={14} className={refreshing ? 'spin' : ''} />
        <span className="ms-1">ໂຫຼດໃໝ່</span>
      </button>
    </div>
  );
}
