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
import { HistoryFeed } from '../components/cases/HistoryFeed';
import { ACTION_LABEL } from '../utils/labels';
import type { HistoryAction } from '../types/database';
import { t } from '../i18n';

export function HistoryPage() {
  const { members } = useLookups();
  const [f, setF] = useState<HistoryFilters>({});
  const [page, setPage] = useState(1);
  const pageSize = 10;
  const caseNumber = useDebounce(f.caseNumber ?? '');
  const eff = useMemo(() => ({ ...f, caseNumber }), [f, caseNumber]);
  const key = JSON.stringify(eff);
  const { data, error, loading, reload } = useAsync(() => listHistory(eff, page, pageSize), [key, page]);
  const rt = useRealtime([{ table: 'case_history' }], () => { if (page === 1) void reload(true); });
  const set = (p: Partial<HistoryFilters>) => { setF((x) => ({ ...x, ...p })); setPage(1); };

  return (
    <>
      <PageHeader title={t('ປະຫວັດການດຳເນີນງານ')} subtitle={t('ບັນທຶກທຸກການປ່ຽນແປງຂອງທຸກເຄສ ແກ້ໄຂ ຫຼື ລຶບຍ້ອນຫຼັງບໍ່ໄດ້')}
        actions={<RealtimeIndicator status={rt} onRefresh={() => void reload()} refreshing={loading} />} />
      <div className="card panel">
        <div className="panel-body">
          <div className="filter-row mb-3">
            <input type="search" className="form-control form-control-sm" placeholder={t('ລະຫັດເຄສ')} aria-label={t('ລະຫັດເຄສ')} value={f.caseNumber ?? ''} onChange={(e) => set({ caseNumber: e.target.value })} />
            <select className="form-select form-select-sm" aria-label={t('ການກະທຳ')} value={f.action ?? ''} onChange={(e) => set({ action: e.target.value as HistoryAction | '' })}>
              <option value="">{t('ທຸກການກະທຳ')}</option>
              {(Object.keys(ACTION_LABEL) as HistoryAction[]).map((a) => <option key={a} value={a}>{ACTION_LABEL[a]}</option>)}
            </select>
            <select className="form-select form-select-sm" aria-label={t('ຜູ້ດຳເນີນການ')} value={f.changedBy ?? ''} onChange={(e) => set({ changedBy: e.target.value })}>
              <option value="">{t('ທຸກຄົນ')}</option>
              {members.map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}
            </select>
            <div className="d-flex align-items-center gap-1">
              <input type="date" className="form-control form-control-sm" aria-label={t('ຕັ້ງແຕ່ວັນທີ')} value={f.from ?? ''} onChange={(e) => set({ from: e.target.value })} />
              <span className="small text-secondary">{t('ເຖິງ')}</span>
              <input type="date" className="form-control form-control-sm" aria-label={t('ເຖິງວັນທີ')} value={f.to ?? ''} min={f.from || undefined} onChange={(e) => set({ to: e.target.value })} />
            </div>
          </div>
          {error && !data ? <ErrorState error={error} onRetry={() => void reload()} />
            : !data ? <LoadingState />
              : data.rows.length === 0 ? <EmptyState title={t('ບໍ່ພົບປະຫວັດຕາມເງື່ອນໄຂ')} />
                : <div className={loading ? 'opacity-50' : ''}><HistoryFeed rows={data.rows} /></div>}
          {data && data.total > 0 && <Pagination page={page} pageSize={pageSize} total={data.total} onPage={setPage} />}
        </div>
      </div>
    </>
  );
}
