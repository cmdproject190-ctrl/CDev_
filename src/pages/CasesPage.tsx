import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { FilePlus2 } from 'lucide-react';
import { countCasesByStatus, listCases, type CaseFilters as Filters, type CaseSort } from '../services/cases';
import { useAuth } from '../contexts/AuthContext';
import { CaseStatusTabs } from '../components/cases/CaseStatusTabs';
import { useAsync } from '../hooks/useAsync';
import { useDebounce } from '../hooks/useDebounce';
import { useRealtime } from '../hooks/useRealtime';
import { PageHeader } from '../components/ui/PageHeader';
import { EmptyState, ErrorState, LoadingState } from '../components/ui/States';
import { Pagination } from '../components/ui/Pagination';
import { RealtimeIndicator } from '../components/ui/RealtimeIndicator';
import { CaseFilters } from '../components/cases/CaseFilters';
import { CaseTable } from '../components/cases/CaseTable';
import { t } from '../i18n';

const FILTER_KEYS = ['q', 'status', 'priority', 'categoryId', 'moduleId', 'companyId', 'department', 'assignedTo', 'from', 'to'] as const;

function readFilters(sp: URLSearchParams): Filters {
  const f: Filters = {};
  for (const k of FILTER_KEYS) {
    const v = sp.get(k);
    if (v) (f as Record<string, string>)[k] = v;
  }
  if (sp.get('overdue') === '1') f.overdueOnly = true;
  return f;
}

function writeFilters(f: Filters, page: number, size: number, sort: CaseSort): URLSearchParams {
  const sp = new URLSearchParams();
  for (const k of FILTER_KEYS) {
    const v = f[k];
    if (v) sp.set(k, String(v));
  }
  if (f.overdueOnly) sp.set('overdue', '1');
  if (page > 1) sp.set('page', String(page));
  if (size !== 20) sp.set('size', String(size));
  if (sort !== 'created_desc') sp.set('sort', sort);
  return sp;
}

export function CasesPage() {
  const [sp, setSp] = useSearchParams();
  const [filters, setFilters] = useState<Filters>(() => readFilters(sp));
  const [page, setPage] = useState(() => Math.max(1, Number(sp.get('page')) || 1));
  const [pageSize, setPageSize] = useState(() => Number(sp.get('size')) || 20);
  const [sort, setSort] = useState<CaseSort>(() => (sp.get('sort') as CaseSort) || 'created_desc');
  const debouncedQ = useDebounce(filters.q ?? '');
  const effective = useMemo(() => ({ ...filters, q: debouncedQ }), [filters, debouncedQ]);
  const key = JSON.stringify(effective);

  useEffect(() => {
    setSp(writeFilters(effective, page, pageSize, sort), { replace: true });
  }, [key, page, pageSize, sort]); // eslint-disable-line react-hooks/exhaustive-deps

  const { profile } = useAuth();
  const { data, error, loading, reload } = useAsync(() => listCases(effective, page, pageSize, sort), [key, page, pageSize, sort]);
  const countKey = JSON.stringify({ ...effective, status: '' });
  const countsQ = useAsync(() => countCasesByStatus(effective), [countKey]);
  const rt = useRealtime([{ table: 'cases' }], () => { void reload(true); void countsQ.reload(true); });

  const onFilters = (f: Filters) => {
    setFilters(f);
    setPage(1);
  };

  return (
    <>
      <PageHeader
        title={t('ຈັດການເຄສ')}
        subtitle={t('ເຄສທັງໝົດໃນລະບົບ ສະມາຊິກທຸກຄົນເຫັນລາຍການດຽວກັນ')}
        actions={(
          <>
            <RealtimeIndicator status={rt} onRefresh={() => { void reload(); void countsQ.reload(); }} refreshing={loading} />
            <Link to="/cases/new" className="btn btn-primary btn-sm"><FilePlus2 size={14} className="me-1" />{t('ເພີ່ມເຄສ')}</Link>
          </>
        )}
      />
      <div className="card panel">
        <div className="panel-body">
          <CaseStatusTabs value={filters} counts={countsQ.data ?? null} meId={profile?.id} onChange={onFilters} />
          <CaseFilters value={filters} onChange={onFilters} />
          <div className="d-flex justify-content-end mb-2">
            <select className="form-select form-select-sm w-auto" aria-label={t('ຈັດລຽງລຳດັບ')} value={sort} onChange={(e) => { setSort(e.target.value as CaseSort); setPage(1); }}>
              <option value="created_desc">{t('ສ້າງຫຼ້າສຸດກ່ອນ')}</option>
              <option value="updated_desc">{t('ແກ້ໄຂຫຼ້າສຸດກ່ອນ')}</option>
              <option value="received_desc">{t('ວັນທີຮັບເລື່ອງຫຼ້າສຸດກ່ອນ')}</option>
              <option value="due_asc">{t('ໃກ້ຄົບກຳນົດກ່ອນ')}</option>
              <option value="created_asc">{t('ສ້າງເກົ່າສຸດກ່ອນ')}</option>
            </select>
          </div>
          {error && !data ? <ErrorState error={error} onRetry={() => void reload()} />
            : !data ? <LoadingState />
              : data.rows.length === 0 ? (
                <EmptyState
                  title={Object.values(effective).some(Boolean) ? t('ບໍ່ພົບເຄສທີ່ຕົງກັບເງື່ອນໄຂ') : t('ຍັງບໍ່ມີເຄສໃນລະບົບ')}
                  action={<Link to="/cases/new" className="btn btn-sm btn-primary mt-2">{t('ເພີ່ມເຄສທຳອິດ')}</Link>}
                />
              ) : (
                <div className={loading ? 'opacity-50' : ''}>
                  <CaseTable rows={data.rows} />
                </div>
              )}
          {data && data.total > 0 && (
            <Pagination page={page} pageSize={pageSize} total={data.total} onPage={setPage} onPageSize={(n) => { setPageSize(n); setPage(1); }} />
          )}
        </div>
      </div>
    </>
  );
}
