import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { FilePlus2, Trash2 } from 'lucide-react';
import { countCasesByStatus, deleteCase, listCases, type CaseFilters as Filters, type CaseSort } from '../services/cases';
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
import { DeleteConfirm } from '../components/ui/DeleteConfirm';
import { useToast } from '../contexts/ToastContext';
import { toThaiError } from '../utils/errors';
import type { CaseReportRow } from '../types/database';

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

  const { profile, isAdmin } = useAuth();
  const toast = useToast();
  const [toDelete, setToDelete] = useState<CaseReportRow[] | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [progress, setProgress] = useState(0);
  // เลือกได้เฉพาะในหน้าที่เห็นอยู่ เปลี่ยนหน้า/ตัวกรอง/การเรียง แล้วล้างการเลือก
  const [selected, setSelected] = useState<Map<string, CaseReportRow>>(() => new Map());
  const { data, error, loading, reload } = useAsync(() => listCases(effective, page, pageSize, sort), [key, page, pageSize, sort]);
  const countKey = JSON.stringify({ ...effective, status: '' });
  const countsQ = useAsync(() => countCasesByStatus(effective), [countKey]);
  const rt = useRealtime([{ table: 'cases' }], () => { void reload(true); void countsQ.reload(true); });

  useEffect(() => { setSelected(new Map()); }, [key, page, pageSize, sort]);

  const selection = isAdmin && data ? {
    selected: new Set(selected.keys()),
    onToggle: (r: CaseReportRow) => setSelected((m) => { const n = new Map(m); if (n.has(r.id)) n.delete(r.id); else n.set(r.id, r); return n; }),
    onTogglePage: (on: boolean) => setSelected(on ? new Map(data.rows.map((r) => [r.id, r])) : new Map()),
  } : undefined;

  // ลบทีละเคสตามลำดับ (Edge Function รับครั้งละ 1 เคส) — เคสที่ลบไม่สำเร็จยังคงถูกเลือกไว้ให้ลองใหม่
  const doDelete = async () => {
    if (!toDelete) return;
    setDeleting(true);
    setProgress(0);
    const done: string[] = [];
    const failed: { row: CaseReportRow; err: unknown }[] = [];
    let filesFailed = 0;
    for (const row of toDelete) {
      try {
        const r = await deleteCase(row.id);
        done.push(row.id);
        filesFailed += r.files_failed.length;
      } catch (err) {
        failed.push({ row, err });
      }
      setProgress((p) => p + 1);
    }
    setDeleting(false);
    setToDelete(null);
    setSelected((m) => { const n = new Map(m); for (const id of done) n.delete(id); return n; });
    if (done.length === 1 && toDelete.length === 1) toast.success(t('ລຶບເຄສ {0} ແລ້ວ', toDelete[0].case_number));
    else if (done.length) toast.success(t('ລຶບແລ້ວ {0} ເຄສ', done.length));
    if (failed.length) toast.error(t('ລຶບບໍ່ສຳເລັດ {0} ເຄສ: {1}', failed.length, `${failed[0].row.case_number} – ${toThaiError(failed[0].err)}`));
    if (filesFailed) toast.error(t('ລຶບໄຟລ໌ໃນ Storage ບໍ່ສຳເລັດ {0} ໄຟລ໌ (ບໍ່ກະທົບຂໍ້ມູນເຄສ)', filesFailed));
    if (done.length) {
      // ลบหมดทั้งหน้า ให้ถอยกลับไปหน้าก่อน
      if (data && done.length >= data.rows.length && page > 1) setPage(page - 1); else void reload(true);
      void countsQ.reload(true);
    }
  };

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
                  {selected.size > 0 && (
                    <div className="bulk-bar" role="region" aria-label={t('ເຄສທີ່ເລືອກ')}>
                      <span className="fw-medium">{t('ເລືອກແລ້ວ {0} ເຄສ', selected.size)}</span>
                      <button type="button" className="btn btn-sm btn-light ms-auto" onClick={() => setSelected(new Map())}>{t('ຍົກເລີກການເລືອກ')}</button>
                      <button type="button" className="btn btn-sm btn-danger" onClick={() => setToDelete([...selected.values()])}>
                        <Trash2 size={14} className="me-1" />{t('ລຶບທີ່ເລືອກ ({0})', selected.size)}
                      </button>
                    </div>
                  )}
                  <CaseTable rows={data.rows} onDelete={isAdmin ? (r) => setToDelete([r]) : undefined} selection={selection} />
                </div>
              )}
          {data && data.total > 0 && (
            <Pagination page={page} pageSize={pageSize} total={data.total} onPage={setPage} onPageSize={(n) => { setPageSize(n); setPage(1); }} />
          )}
        </div>
      </div>
      {toDelete && (
        <DeleteConfirm title={toDelete.length === 1 ? t('ລຶບເຄສ') : t('ລຶບ {0} ເຄສ', toDelete.length)} busy={deleting}
          busyLabel={t('ກຳລັງລຶບ {0}/{1}', progress, toDelete.length)}
          confirmLabel={toDelete.length === 1 ? t('ລຶບເຄສຖາວອນ') : t('ລຶບ {0} ເຄສຖາວອນ', toDelete.length)}
          subject={toDelete.length === 1 ? toDelete[0].case_number : t('{0} ເຄສ', toDelete.length)}
          message={toDelete.length === 1
            ? <>{t('ຕ້ອງການລຶບເຄສ')} <strong>{toDelete[0].case_number}</strong> {t('ແລະ ໄຟລ໌ແນບທັງໝົດແທ້ບໍ່? ການລຶບບໍ່ສາມາດຍ້ອນກັບໄດ້ ແຕ່ປະຫວັດການດຳເນີນງານຈະຍັງຖືກເກັບໄວ້')}</>
            : <>
              <p className="mb-2">{t('ຕ້ອງການລຶບ {0} ເຄສນີ້ ແລະ ໄຟລ໌ແນບທັງໝົດແທ້ບໍ່? ການລຶບບໍ່ສາມາດຍ້ອນກັບໄດ້ ແຕ່ປະຫວັດການດຳເນີນງານຈະຍັງຖືກເກັບໄວ້', toDelete.length)}</p>
              <ul className="bulk-list">
                {toDelete.slice(0, 10).map((r) => <li key={r.id}><strong>{r.case_number}</strong> <span className="text-secondary">{r.title}</span></li>)}
                {toDelete.length > 10 && <li className="text-secondary">{t('ແລະ ອີກ {0} ເຄສ', toDelete.length - 10)}</li>}
              </ul>
            </>}
          onConfirm={() => void doDelete()} onClose={() => { if (!deleting) setToDelete(null); }} />
      )}
    </>
  );
}
