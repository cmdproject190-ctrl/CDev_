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

const COLUMNS: ExportColumn<CaseReportRow>[] = [
  { header: 'รหัสเคส', value: (r) => r.case_number, width: 18 },
  { header: 'วันที่รับเรื่อง', value: (r) => r.received_date, width: 14 },
  { header: 'ชื่อเรื่อง', value: (r) => r.title, width: 40 },
  { header: 'ประเภท', value: (r) => r.category_name, width: 18 },
  { header: 'ชื่อผู้แจ้ง', value: (r) => r.reporter_name, width: 20 },
  { header: 'หน่วยงาน', value: (r) => r.department, width: 18 },
  { header: 'ความสำคัญ', value: (r) => PRIORITY_LABEL[r.priority], width: 12 },
  { header: 'สถานะ', value: (r) => STATUS_LABEL[r.status], width: 16 },
  { header: 'ผู้รับผิดชอบ', value: (r) => r.assignee_name ?? 'ยังไม่มอบหมาย', width: 20 },
  { header: 'กำหนดเสร็จ', value: (r) => r.due_date, width: 14 },
  { header: 'เกินกำหนด', value: (r) => (r.is_overdue ? 'ใช่' : ''), width: 10 },
  { header: 'แนวทางแก้ไข', value: (r) => r.resolution, width: 40 },
  { header: 'สร้างโดย', value: (r) => r.created_by_name, width: 18 },
  { header: 'แก้ไขล่าสุด', value: (r) => formatDateTime(r.updated_at), width: 20 },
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
  const { categories, members, settings } = useLookups();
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
      byAssignee: groupCount(rows, (r) => r.assignee_name ?? 'ยังไม่มอบหมาย'),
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
      else await exportXlsx(rows, COLUMNS, `${fileBase}.xlsx`, 'รายงานเคส');
      toast.success(`ส่งออก ${formatNumber(rows.length)} รายการแล้ว`);
    } catch (e) {
      toast.error(toThaiError(e));
    } finally {
      setExporting(false);
    }
  };

  const set = (p: Partial<CaseFilters>) => setF((x) => ({ ...x, ...p }));

  return (
    <>
      <PageHeader title="รายงาน" subtitle="สรุปเคสตามเงื่อนไข ส่งออกเป็น Excel, CSV หรือพิมพ์/บันทึกเป็น PDF"
        actions={rows && rows.length > 0 && (
          <div className="d-flex gap-2 no-print">
            <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => void doExport('xlsx')} disabled={exporting}><FileSpreadsheet size={14} className="me-1" />Excel</button>
            <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => void doExport('csv')} disabled={exporting}><FileDown size={14} className="me-1" />CSV</button>
            <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => window.print()} title="เลือก 'บันทึกเป็น PDF' ในหน้าต่างพิมพ์"><Printer size={14} className="me-1" />PDF</button>
          </div>
        )} />

      <div className="card panel mb-3 no-print">
        <div className="panel-body">
          <div className="filter-row">
            <div className="d-flex align-items-center gap-1">
              <span className="small text-secondary text-nowrap">รับเรื่อง</span>
              <input type="date" className="form-control form-control-sm" aria-label="ตั้งแต่" value={f.from ?? ''} onChange={(e) => set({ from: e.target.value })} />
              <span className="small text-secondary">ถึง</span>
              <input type="date" className="form-control form-control-sm" aria-label="ถึง" value={f.to ?? ''} min={f.from || undefined} onChange={(e) => set({ to: e.target.value })} />
            </div>
            <select className="form-select form-select-sm" aria-label="สถานะ" value={f.status ?? ''} onChange={(e) => set({ status: e.target.value as CaseStatus | '' })}>
              <option value="">ทุกสถานะ</option>
              {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
            </select>
            <select className="form-select form-select-sm" aria-label="ประเภท" value={f.categoryId ?? ''} onChange={(e) => set({ categoryId: e.target.value })}>
              <option value="">ทุกประเภท</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <select className="form-select form-select-sm" aria-label="ผู้รับผิดชอบ" value={f.assignedTo ?? ''} onChange={(e) => set({ assignedTo: e.target.value })}>
              <option value="">ผู้รับผิดชอบทั้งหมด</option>
              <option value="none">ยังไม่มอบหมาย</option>
              {members.map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}
            </select>
            <div className="form-check form-switch m-0 d-flex align-items-center gap-2">
              <input id="r-overdue" className="form-check-input m-0" type="checkbox" checked={!!f.overdueOnly} onChange={(e) => set({ overdueOnly: e.target.checked })} />
              <label htmlFor="r-overdue" className="form-check-label small text-nowrap">เฉพาะเกินกำหนด</label>
            </div>
            <button type="button" className="btn btn-sm btn-primary" onClick={() => void run()} disabled={loading}>
              {loading ? <span className="spinner-border spinner-border-sm me-1" /> : <Play size={14} className="me-1" />}สร้างรายงาน
            </button>
          </div>
        </div>
      </div>

      {error ? <ErrorState error={error} onRetry={() => void run()} />
        : loading ? <LoadingState label="กำลังรวบรวมข้อมูล..." />
          : !rows || !summary ? <EmptyState title="เลือกเงื่อนไขแล้วกด 'สร้างรายงาน'" />
            : (
              <div className="report-print">
                <div className="print-only mb-3">
                  <h1 className="h5">{settings.organization_name} — รายงานเคส</h1>
                  <div className="small">วันที่รับเรื่อง {formatDate(ran?.from)} ถึง {formatDate(ran?.to)} · พิมพ์เมื่อ {formatDateTime(new Date().toISOString())}</div>
                </div>
                <div className="stat-grid mb-3">
                  <div className="stat-tile"><span className="stat-label">เคสทั้งหมด</span><span className="stat-value">{formatNumber(rows.length)}</span></div>
                  <div className={`stat-tile stat-overdue${summary.overdue.length ? ' has-overdue' : ''}`}><span className="stat-label">เกินกำหนด</span><span className="stat-value">{formatNumber(summary.overdue.length)}</span></div>
                </div>
                {rows.length === 0 ? <EmptyState title="ไม่มีเคสตามเงื่อนไข" /> : (
                  <>
                    <div className="row g-3 mb-3">
                      <div className="col-md-6 col-xl-3"><SummaryTable title="ตามสถานะ" rows={summary.byStatus} total={rows.length} /></div>
                      <div className="col-md-6 col-xl-3"><SummaryTable title="ตามประเภท" rows={summary.byCategory} total={rows.length} /></div>
                      <div className="col-md-6 col-xl-3"><SummaryTable title="ตามผู้รับผิดชอบ" rows={summary.byAssignee} total={rows.length} /></div>
                      <div className="col-md-6 col-xl-3"><SummaryTable title="ตามเดือนที่รับเรื่อง" rows={summary.byMonth} total={rows.length} /></div>
                    </div>
                    <section className="card panel report-block">
                      <div className="panel-header"><h2 className="h6 mb-0">เคสที่เกินกำหนด ({formatNumber(summary.overdue.length)})</h2></div>
                      <div className="panel-body">
                        {summary.overdue.length === 0 ? <div className="text-secondary small">ไม่มีเคสเกินกำหนด</div> : (
                          <div className="table-responsive">
                            <table className="table table-sm align-middle mb-0">
                              <thead><tr><th>รหัสเคส</th><th>ชื่อเรื่อง</th><th>ผู้รับผิดชอบ</th><th>สถานะ</th><th>กำหนดเสร็จ</th></tr></thead>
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
