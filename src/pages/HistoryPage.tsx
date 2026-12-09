import { useMemo, useState } from 'react';
import { listHistory, type HistoryFilters } from '../services/history';
import { useLookups } from '../contexts/LookupsContext';
import { useAsync } from '../hooks/useAsync';
import { useDebounce } from '../hooks/useDebounce';
import { useRealtime } from '../hooks/useRealtime';
import { PageHeader } from '../components/ui/PageHeader';
import { EmptyState, ErrorState, LoadingState } from '../components/ui/States';
import { Pagination } from '../components/ui/Pagination';
import { RealtimeIndicator } from '../components/ui/RealtimeIndicator';
import { HistoryTimeline } from '../components/cases/HistoryTimeline';
import { ACTION_LABEL } from '../utils/labels';
import type { HistoryAction } from '../types/database';

export function HistoryPage() {
  const { members } = useLookups();
  const [f, setF] = useState<HistoryFilters>({});
  const [page, setPage] = useState(1);
  const pageSize = 30;
  const caseNumber = useDebounce(f.caseNumber ?? '');
  const eff = useMemo(() => ({ ...f, caseNumber }), [f, caseNumber]);
  const key = JSON.stringify(eff);
  const { data, error, loading, reload } = useAsync(() => listHistory(eff, page, pageSize), [key, page]);
  const rt = useRealtime([{ table: 'case_history' }], () => { if (page === 1) void reload(true); });
  const set = (p: Partial<HistoryFilters>) => { setF((x) => ({ ...x, ...p })); setPage(1); };

  return (
    <>
      <PageHeader title="ประวัติการดำเนินงาน" subtitle="บันทึกทุกการเปลี่ยนแปลงของทุกเคส แก้ไขหรือลบย้อนหลังไม่ได้"
        actions={<RealtimeIndicator status={rt} onRefresh={() => void reload()} refreshing={loading} />} />
      <div className="card panel">
        <div className="panel-body">
          <div className="filter-row mb-3">
            <input type="search" className="form-control form-control-sm" placeholder="รหัสเคส" aria-label="รหัสเคส" value={f.caseNumber ?? ''} onChange={(e) => set({ caseNumber: e.target.value })} />
            <select className="form-select form-select-sm" aria-label="การกระทำ" value={f.action ?? ''} onChange={(e) => set({ action: e.target.value as HistoryAction | '' })}>
              <option value="">ทุกการกระทำ</option>
              {(Object.keys(ACTION_LABEL) as HistoryAction[]).map((a) => <option key={a} value={a}>{ACTION_LABEL[a]}</option>)}
            </select>
            <select className="form-select form-select-sm" aria-label="ผู้ดำเนินการ" value={f.changedBy ?? ''} onChange={(e) => set({ changedBy: e.target.value })}>
              <option value="">ทุกคน</option>
              {members.map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}
            </select>
            <div className="d-flex align-items-center gap-1">
              <input type="date" className="form-control form-control-sm" aria-label="ตั้งแต่วันที่" value={f.from ?? ''} onChange={(e) => set({ from: e.target.value })} />
              <span className="small text-secondary">ถึง</span>
              <input type="date" className="form-control form-control-sm" aria-label="ถึงวันที่" value={f.to ?? ''} min={f.from || undefined} onChange={(e) => set({ to: e.target.value })} />
            </div>
          </div>
          {error && !data ? <ErrorState error={error} onRetry={() => void reload()} />
            : !data ? <LoadingState />
              : data.rows.length === 0 ? <EmptyState title="ไม่พบประวัติตามเงื่อนไข" />
                : <div className={loading ? 'opacity-50' : ''}><HistoryTimeline rows={data.rows} showCase /></div>}
          {data && data.total > 0 && <Pagination page={page} pageSize={pageSize} total={data.total} onPage={setPage} />}
        </div>
      </div>
    </>
  );
}
