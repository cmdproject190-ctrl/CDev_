import { RefreshCw } from 'lucide-react';
import type { RealtimeStatus } from '../../hooks/useRealtime';

const LABEL: Record<RealtimeStatus, string> = {
  live: 'อัปเดตอัตโนมัติ',
  connecting: 'กำลังเชื่อมต่อ...',
  offline: 'อัปเดตอัตโนมัติไม่พร้อม',
};

export function RealtimeIndicator({ status, onRefresh, refreshing }: { status: RealtimeStatus; onRefresh: () => void; refreshing?: boolean }) {
  return (
    <div className="d-flex align-items-center gap-2">
      <span className={`rt-dot rt-${status}`} aria-hidden="true" />
      <span className="small text-secondary d-none d-sm-inline">{LABEL[status]}</span>
      <button type="button" className="btn btn-sm btn-outline-secondary" onClick={onRefresh} disabled={refreshing} title="ดึงข้อมูลล่าสุด">
        <RefreshCw size={14} className={refreshing ? 'spin' : ''} />
        <span className="ms-1">รีเฟรช</span>
      </button>
    </div>
  );
}
