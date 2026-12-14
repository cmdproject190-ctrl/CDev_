import { useMemo, useState } from 'react';
import { FileDown, FileSpreadsheet, Printer, Play } from 'lucide-react';
import { fetchAllCases, type CaseFilters } from '../services/cases';
import { useLookups } from '../contexts/LookupsContext';
import { useToast } from '../contexts/ToastContext';
import { PageHeader } from '../components/ui/PageHeader';
import { EmptyState, ErrorState, LoadingState } from '../components/ui/States';
import { OverdueBadge, StatusBadge } from '../components/ui/Badges';
import type { CaseReportRow, CaseStatus } from '../types/database';
import { PRIORITY_LABEL, STATUSES, STATUS_LABEL } from '../utils/labels';
import { formatDate, formatDateTime, formatNumber, todayBangkok } from '../utils/format';
import { exportCsv, exportXlsx, type ExportColumn } from '../utils/csv';
import { toThaiError } from '../utils/errors';
import { t } from '../i18n';

const COLUMNS: ExportColumn<CaseReportRow>[] = [
  { header: t('ລະຫັດເຄສ'), value: (r) => r.case_number, width: 18 },
  { header: t('ວັນທີຮັບເລື່ອງ'), value: (r) => r.received_date, width: 14 },
  { header: t('ຫົວຂໍ້ເລື່ອງ'), value: (r) => r.title, width: 40 },
  { header: t('BU & ບໍລິສັດ'), value: (r) => r.company_name, width: 32 },
  { header: t('ປະເພດ'), value: (r) => r.category_name, width: 18 },
  { header: 'Module', value: (r) => r.module_name, width: 18 },
  { header: 'Function', value: (r) => r.function_name, width: 32 },
  { header: t('ຊື່ຜູ້ແຈ້ງ'), value: (r) => r.reporter_name, width: 20 },
  { header: t('ໜ່ວຍງານ/ພະແນກ'), value: (r) => r.department, width: 18 },
  { header: t('ຄວາມສຳຄັນ'), value: (r) => PRIORITY_LABEL[r.priority], width: 12 },
  { header: t('ສະຖານະ'), value: (r) => STATUS_LABEL[r.status], width: 16 },
  { header: t('ຜູ້ຮັບຜິດຊອບ'), value: (r) => r.assignee_name ?? t('ຍັງບໍ່ມອບໝາຍ'), width: 20 },
  { header: t('ກຳນົດສຳເລັດ'), value: (r) => r.due_date, width: 14 },
  { header: t('ກາຍກຳນົດ'), value: (r) => (r.is_overdue ? t('ແມ່ນ') : ''), width: 10 },
  { header: t('ແນວທາງແກ້ໄຂ'), value: (r) => r.resolution, width: 40 },
  { header: t('ສ້າງໂດຍ'), value: (r) => r.created_by_name, width: 18 },
  { header: t('ແກ້ໄຂຫຼ້າສຸດ'), value: (r) => formatDateTime(r.updated_at), width: 20 },
];

function groupCount<T>(rows: T[], key: (r: T) => string): [string, number][] {
  const m = new Map<string, number>();
  for (const r of rows) m.set(key(r), (m.get(key(r)) ?? 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
}

function SummaryTable({ title, rows, total }: { title: string; rows: [string, number][]; total: number }) {
  return (
    <section className="card panel h-100 report-block">
      <div className="panel-header"><h2 className="h6 mb-0">{title}</h2></div>
      <div className="panel-body">
        <table className="table table-sm mb-0">
          <tbody>
            {rows.map(([k, n]) => (
              <tr key={k}>
                <td>{k}</td>
                <td className="text-end tabular">{formatNumber(n)}</td>
                <td className="text-end tabular text-secondary" style={{ width: 70 }}>{total ? `${Math.round((n / total) * 100)}%` : '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function ReportsPage() {
  const { categories, members, modules, companies, departmentNames, settings } = useLookups();
  const toast = useToast();
  const today = todayBangkok();
  const [f, setF] = useState<CaseFilters>({ from: `${today.slice(0, 4)}-01-01`, to: today });
  const [rows, setRows] = useState<CaseReportRow[] | null>(null);
  const [ran, setRan] = useState<CaseFilters | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [exporting, setExporting] = useState(false);

  const run = async () => {
    setLoading(true);
    setError(null);
    try {
      setRows(await fetchAllCases(f));
      setRan(f);
    } catch (e) {
      setError(e);
    } finally {
      setLoading(false);
    }
  };

  const summary = useMemo(() => {
    if (!rows) return null;
    const byStatus = STATUSES.map((s) => [STATUS_LABEL[s], rows.filter((r) => r.status === s).length] as [string, number]);
    const byMonth = groupCount(rows, (r) => r.received_date.slice(0, 7)).sort((a, b) => a[0].localeCompare(b[0]))
      .map(([k, n]) => [formatDate(`${k}-01`).replace(/^1 /, ''), n] as [string, number]);
    return {
      byStatus,
      byCategory: groupCount(rows, (r) => r.category_name),
      byAssignee: groupCount(rows, (r) => r.assignee_name ?? t('ຍັງບໍ່ມອບໝາຍ')),
      byMonth,
      overdue: rows.filter((r) => r.is_overdue),
    };
  }, [rows]);

  const fileBase = `case-report_${ran?.from ?? 'all'}_${ran?.to ?? today}`;
  const doExport = async (kind: 'csv' | 'xlsx') => {
    if (!rows) return;
    setExporting(true);
    try {
      if (kind === 'csv') exportCsv(rows, COLUMNS, `${fileBase}.csv`);
      else await exportXlsx(rows, COLUMNS, `${fileBase}.xlsx`, t('ລາຍງານເຄສ'));
      toast.success(t('ສົ່ງອອກ {0} ລາຍການແລ້ວ', formatNumber(rows.length)));
    } catch (e) {
      toast.error(toThaiError(e));
    } finally {
      setExporting(false);
    }
  };

  const set = (p: Partial<CaseFilters>) => setF((x) => ({ ...x, ...p }));

  return (
    <>
      <PageHeader title={t('ລາຍງານ')} subtitle={t('ສະຫຼຸບເຄສຕາມເງື່ອນໄຂ ສົ່ງອອກເປັນ Excel, CSV ຫຼື ພິມ/ບັນທຶກເປັນ PDF')}
        actions={rows && rows.length > 0 && (
          <div className="d-flex gap-2 no-print">
            <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => void doExport('xlsx')} disabled={exporting}><FileSpreadsheet size={14} className="me-1" />Excel</button>
            <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => void doExport('csv')} disabled={exporting}><FileDown size={14} className="me-1" />CSV</button>
            <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => window.print()} title={t('ເລືອກ \'ບັນທຶກເປັນ PDF\' ໃນໜ້າຕ່າງພິມ')}><Printer size={14} className="me-1" />PDF</button>
          </div>
        )} />

      <div className="card panel mb-3 no-print">
        <div className="panel-body">
          <div className="filter-row">
            <div className="d-flex align-items-center gap-1">
              <span className="small text-secondary text-nowrap">{t('ຮັບເລື່ອງ')}</span>
              <input type="date" className="form-control form-control-sm" aria-label={t('ຕັ້ງແຕ່')} value={f.from ?? ''} onChange={(e) => set({ from: e.target.value })} />
              <span className="small text-secondary">{t('ເຖິງ')}</span>
              <input type="date" className="form-control form-control-sm" aria-label={t('ເຖິງ')} value={f.to ?? ''} min={f.from || undefined} onChange={(e) => set({ to: e.target.value })} />
            </div>
            <select className="form-select form-select-sm" aria-label={t('ສະຖານະ')} value={f.status ?? ''} onChange={(e) => set({ status: e.target.value as CaseStatus | '' })}>
              <option value="">{t('ທຸກສະຖານະ')}</option>
              {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
            </select>
            <select className="form-select form-select-sm" aria-label={t('ປະເພດ')} value={f.categoryId ?? ''} onChange={(e) => set({ categoryId: e.target.value })}>
              <option value="">{t('ທຸກປະເພດ')}</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <select className="form-select form-select-sm" aria-label={t('BU & ບໍລິສັດ')} value={f.companyId ?? ''} onChange={(e) => set({ companyId: e.target.value })}>
              <option value="">{t('ທຸກບໍລິສັດ')}</option>
              {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <select className="form-select form-select-sm" aria-label="Module" value={f.moduleId ?? ''} onChange={(e) => set({ moduleId: e.target.value })}>
              <option value="">{t('ທຸກ Module')}</option>
              {modules.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
            <select className="form-select form-select-sm" aria-label={t('ໜ່ວຍງານ/ພະແນກ')} value={f.department ?? ''} onChange={(e) => set({ department: e.target.value })}>
              <option value="">{t('ທຸກໜ່ວຍງານ/ພະແນກ')}</option>
              {departmentNames(f.department).map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
            <select className="form-select form-select-sm" aria-label={t('ຜູ້ຮັບຜິດຊອບ')} value={f.assignedTo ?? ''} onChange={(e) => set({ assignedTo: e.target.value })}>
              <option value="">{t('ຜູ້ຮັບຜິດຊອບທັງໝົດ')}</option>
              <option value="none">{t('ຍັງບໍ່ມອບໝາຍ')}</option>
              {members.map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}
            </select>
            <div className="form-check form-switch m-0 d-flex align-items-center gap-2">
              <input id="r-overdue" className="form-check-input m-0" type="checkbox" checked={!!f.overdueOnly} onChange={(e) => set({ overdueOnly: e.target.checked })} />
              <label htmlFor="r-overdue" className="form-check-label small text-nowrap">{t('ສະເພາະກາຍກຳນົດ')}</label>
            </div>
            <button type="button" className="btn btn-sm btn-primary" onClick={() => void run()} disabled={loading}>
              {loading ? <span className="spinner-border spinner-border-sm me-1" /> : <Play size={14} className="me-1" />}{t('ສ້າງລາຍງານ')}
            </button>
          </div>
        </div>
      </div>

      {error ? <ErrorState error={error} onRetry={() => void run()} />
        : loading ? <LoadingState label={t('ກຳລັງຮວບຮວມຂໍ້ມູນ...')} />
          : !rows || !summary ? <EmptyState title={t('ເລືອກເງື່ອນໄຂແລ້ວກົດ \'ສ້າງລາຍງານ\'')} />
            : (
              <div className="report-print">
                <div className="print-only mb-3">
                  <h1 className="h5">{settings.organization_name} {t('— ລາຍງານເຄສ')}</h1>
                  <div className="small">{t('ວັນທີຮັບເລື່ອງ')} {formatDate(ran?.from)} {t('ເຖິງ')} {formatDate(ran?.to)} {t('· ພິມເມື່ອ')} {formatDateTime(new Date().toISOString())}</div>
                </div>
                <div className="stat-grid mb-3">
                  <div className="stat-tile"><span className="stat-label">{t('ເຄສທັງໝົດ')}</span><span className="stat-value">{formatNumber(rows.length)}</span></div>
                  <div className={`stat-tile stat-overdue${summary.overdue.length ? ' has-overdue' : ''}`}><span className="stat-label">{t('ກາຍກຳນົດ')}</span><span className="stat-value">{formatNumber(summary.overdue.length)}</span></div>
                </div>
                {rows.length === 0 ? <EmptyState title={t('ບໍ່ມີເຄສຕາມເງື່ອນໄຂ')} /> : (
                  <>
                    <div className="row g-3 mb-3">
                      <div className="col-md-6 col-xl-3"><SummaryTable title={t('ຕາມສະຖານະ')} rows={summary.byStatus} total={rows.length} /></div>
                      <div className="col-md-6 col-xl-3"><SummaryTable title={t('ຕາມປະເພດ')} rows={summary.byCategory} total={rows.length} /></div>
                      <div className="col-md-6 col-xl-3"><SummaryTable title={t('ຕາມຜູ້ຮັບຜິດຊອບ')} rows={summary.byAssignee} total={rows.length} /></div>
                      <div className="col-md-6 col-xl-3"><SummaryTable title={t('ຕາມເດືອນທີ່ຮັບເລື່ອງ')} rows={summary.byMonth} total={rows.length} /></div>
                    </div>
                    <section className="card panel report-block">
                      <div className="panel-header"><h2 className="h6 mb-0">{t('ເຄສທີ່ກາຍກຳນົດ (')}{formatNumber(summary.overdue.length)})</h2></div>
                      <div className="panel-body">
                        {summary.overdue.length === 0 ? <div className="text-secondary small">{t('ບໍ່ມີເຄສກາຍກຳນົດ')}</div> : (
                          <div className="table-responsive">
                            <table className="table table-sm align-middle mb-0">
                              <thead><tr><th>{t('ລະຫັດເຄສ')}</th><th>{t('ຫົວຂໍ້ເລື່ອງ')}</th><th>{t('ຜູ້ຮັບຜິດຊອບ')}</th><th>{t('ສະຖານະ')}</th><th>{t('ກຳນົດສຳເລັດ')}</th></tr></thead>
                              <tbody>
                                {summary.overdue.map((r) => (
                                  <tr key={r.id}>
                                    <td className="text-nowrap">{r.case_number}</td>
                                    <td>{r.title}</td>
                                    <td>{r.assignee_name ?? '-'}</td>
                                    <td><StatusBadge status={r.status} /></td>
                                    <td className="text-nowrap">{formatDate(r.due_date)} <OverdueBadge /></td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    </section>
                  </>
                )}
              </div>
            )}
    </>
  );
}
