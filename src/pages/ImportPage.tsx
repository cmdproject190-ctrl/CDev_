import { useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, FileDown, FileSpreadsheet, Upload, AlertTriangle } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useLookups } from '../contexts/LookupsContext';
import { useToast } from '../contexts/ToastContext';
import { PageHeader } from '../components/ui/PageHeader';
import { ConfirmDialog } from '../components/ui/Modal';
import {
  CASE_COLUMNS, columnTitle, markExisting, parseCaseSheet, parseModuleSheet, parseNameSheet,
  type CaseImportRow, type ModuleRow, type NameRow, type NameState, type Sheet,
} from '../utils/importParse';
import {
  fetchExistingCaseKeys, importCases, importModules, importNames,
  type CaseImportResult, type ImportFailure,
} from '../services/importer';
import { PRIORITIES, PRIORITY_LABEL, STATUSES, STATUS_LABEL } from '../utils/labels';
import { formatDate, formatNumber, todayBangkok } from '../utils/format';
import { toThaiError } from '../utils/errors';
import { t } from '../i18n';

type Kind = 'cases' | 'modules' | 'departments' | 'companies';

/** ອ່ານແຜ່ນທຳອິດຂອງໄຟລ໌ Excel (ໂຫຼດໄລບຣາຣີເມື່ອໃຊ້ເທົ່ານັ້ນ) */
async function readFirstSheet(file: File): Promise<Sheet> {
  if (!/\.xlsx$/i.test(file.name)) throw new Error(t('ຮອງຮັບສະເພາະໄຟລ໌ Excel (.xlsx)'));
  if (file.size > 20 * 1024 * 1024) throw new Error(t('ໄຟລ໌ໃຫຍ່ເກີນ 20 MB'));
  const { readSheet } = await import('read-excel-file/browser');
  try {
    return (await readSheet(file)) as Sheet;
  } catch {
    throw new Error(t('ອ່ານໄຟລ໌ບໍ່ໄດ້ ກະລຸນາບັນທຶກເປັນ .xlsx ແລ້ວລອງໃໝ່'));
  }
}

async function downloadTemplate(sheets: { sheet: string; data: (string | null)[][]; widths?: number[] }[], fileName: string) {
  const { default: writeXlsxFile } = await import('write-excel-file/browser');
  await writeXlsxFile(sheets.map((s) => ({
    sheet: s.sheet,
    data: s.data.map((row, i) => row.map((v) => (v === null ? null : { value: v, fontWeight: i === 0 ? 'bold' as const : undefined }))),
    columns: (s.widths ?? s.data[0].map(() => 24)).map((width) => ({ width })),
  }))).toFile(fileName);
}

export function ImportPage() {
  const { isAdmin } = useAuth();
  const [kind, setKind] = useState<Kind>('cases');
  const tabs: { key: Kind; label: string }[] = [
    { key: 'cases', label: t('ເຄສ') },
    ...(isAdmin ? [
      { key: 'modules' as const, label: 'Module / Function' },
      { key: 'departments' as const, label: t('ໜ່ວຍງານ/ພະແນກ') },
      { key: 'companies' as const, label: t('BU & ບໍລິສັດ') },
    ] : []),
  ];
  return (
    <>
      <PageHeader title={t('ນຳເຂົ້າຂໍ້ມູນ')} subtitle={t('ນຳເຂົ້າຂໍ້ມູນຈຳນວນຫຼາຍຈາກໄຟລ໌ Excel')} />
      {tabs.length > 1 && (
        <div className="segmented import-tabs mb-3" role="tablist" aria-label={t('ປະເພດຂໍ້ມູນ')}>
          {tabs.map((x) => (
            <button key={x.key} type="button" role="tab" aria-selected={kind === x.key} className={kind === x.key ? 'active' : ''} onClick={() => setKind(x.key)}>{x.label}</button>
          ))}
        </div>
      )}
      {kind === 'cases' ? <CaseImport key="cases" /> : <ListImport key={kind} kind={kind} />}
    </>
  );
}

// ---------------------------------------------------------------------------
// ສ່ວນທີ່ໃຊ້ຮ່ວມກັນ
// ---------------------------------------------------------------------------

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <section className="card panel mb-3">
      <div className="panel-header"><h2 className="h6 mb-0"><span className="import-step">{n}</span>{title}</h2></div>
      <div className="panel-body">{children}</div>
    </section>
  );
}

function FileStep({ n, onFile, busy, fileName }: { n: number; onFile: (f: File) => void; busy: boolean; fileName?: string }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <Step n={n} title={t('ເລືອກໄຟລ໌ Excel')}>
      <div className="d-flex flex-wrap align-items-center gap-2">
        <input ref={ref} id="import-file" type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="d-none"
          onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onFile(f); }} />
        <button type="button" className="btn btn-outline-primary btn-sm" onClick={() => ref.current?.click()} disabled={busy}>
          {busy ? <span className="spinner-border spinner-border-sm me-1" /> : <Upload size={14} className="me-1" />}{t('ເລືອກໄຟລ໌ .xlsx')}
        </button>
        {fileName && <span className="small text-secondary"><FileSpreadsheet size={14} className="me-1" />{fileName}</span>}
      </div>
      <div className="small text-secondary mt-2">{t('ລະບົບຈະອ່ານແຜ່ນທຳອິດຂອງໄຟລ໌ ແລະ ກວດທຸກແຖວກ່ອນ ຍັງບໍ່ບັນທຶກຈົນກວ່າຈະກົດຢືນຢັນ')}</div>
    </Step>
  );
}

const STATE_BADGE: Record<NameState | 'ready' | 'dupe', [string, string]> = {
  ready: ['badge-status badge-status-resolved', t('ພ້ອມນຳເຂົ້າ')],
  new: ['badge-status badge-status-resolved', t('ພ້ອມນຳເຂົ້າ')],
  dupe: ['badge-status badge-status-pending', t('ອາດຊ້ຳ')],
  exists: ['badge-status badge-status-closed', t('ມີແລ້ວ ຂ້າມ')],
  file: ['badge-status badge-status-closed', t('ຊ້ຳໃນໄຟລ໌ ຂ້າມ')],
  error: ['badge-status badge-status-rejected', t('ມີບັນຫາ')],
};
const StateBadge = ({ s }: { s: keyof typeof STATE_BADGE }) => <span className={STATE_BADGE[s][0]}>{STATE_BADGE[s][1]}</span>;

function Progress({ done, total }: { done: number; total: number }) {
  const pct = total ? Math.round((done / total) * 100) : 0;
  return (
    <div className="mt-3" aria-live="polite">
      <div className="progress" role="progressbar" aria-label={t('ຄວາມຄືບໜ້າການນຳເຂົ້າ')} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <div className="progress-bar" style={{ width: `${pct}%` }} />
      </div>
      <div className="small text-secondary mt-1">{t('ກຳລັງບັນທຶກ {0} / {1}', formatNumber(done), formatNumber(total))}</div>
    </div>
  );
}

function Failures({ list }: { list: ImportFailure[] }) {
  if (!list.length) return null;
  return (
    <div className="mt-3">
      <div className="fw-semibold small text-danger mb-1">{t('ບັນທຶກບໍ່ສຳເລັດ {0} ແຖວ', list.length)}</div>
      <div className="table-responsive import-table">
        <table className="dash-table">
          <thead><tr><th>{t('ແຖວ')}</th><th>{t('ຂໍ້ມູນ')}</th><th>{t('ສາເຫດ')}</th></tr></thead>
          <tbody>{list.map((f) => <tr key={`${f.line}-${f.label}`}><td>{f.line}</td><td>{f.label}</td><td className="text-danger">{f.message}</td></tr>)}</tbody>
        </table>
      </div>
    </div>
  );
}

const SHOW_MAX = 300;

// ---------------------------------------------------------------------------
// ນຳເຂົ້າເຄສ
// ---------------------------------------------------------------------------

function CaseImport() {
  const lk = useLookups();
  const toast = useToast();
  const [fileName, setFileName] = useState<string>();
  const [reading, setReading] = useState(false);
  const [fileError, setFileError] = useState<string>();
  const [rows, setRows] = useState<CaseImportRow[] | null>(null);
  const [includeDupes, setIncludeDupes] = useState(false);
  const [onlyProblems, setOnlyProblems] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [result, setResult] = useState<CaseImportResult | null>(null);

  const template = () => {
    const active = <T extends { is_active: boolean }>(l: T[]) => l.filter((x) => x.is_active);
    const lists: (string | null)[][] = [];
    const cols: [string, string[]][] = [
      [t('ປະເພດເຄສ'), active(lk.categories).map((c) => c.name)],
      [t('ໜ່ວຍງານ/ພະແນກ'), active(lk.departments).map((d) => d.name)],
      [t('BU & ບໍລິສັດ'), active(lk.companies).map((c) => c.name)],
      ['Module', active(lk.modules).map((m) => m.name)],
      ['Function', active(lk.functions).map((f) => `${lk.moduleName(f.module_id)} › ${f.name}`)],
      [t('ລະດັບຄວາມສຳຄັນ'), PRIORITIES.map((p) => PRIORITY_LABEL[p])],
      [t('ສະຖານະ'), STATUSES.map((s) => STATUS_LABEL[s])],
      [t('ຜູ້ຮັບຜິດຊອບ'), lk.activeMembers.map((m) => m.full_name)],
    ];
    lists.push(cols.map((c) => c[0]));
    const depth = Math.max(...cols.map((c) => c[1].length));
    for (let i = 0; i < depth; i++) lists.push(cols.map((c) => c[1][i] ?? null));
    void downloadTemplate([
      { sheet: 'Cases', data: [CASE_COLUMNS.map(columnTitle)], widths: CASE_COLUMNS.map((c) => c.width ?? 18) },
      { sheet: t('ຄ່າທີ່ໃຊ້ໄດ້'), data: lists, widths: cols.map(() => 26) },
    ], 'import-cases-template.xlsx').catch((e) => toast.error(toThaiError(e)));
  };

  const onFile = async (f: File) => {
    setFileName(f.name); setFileError(undefined); setRows(null); setResult(null); setReading(true);
    try {
      const sheet = await readFirstSheet(f);
      const parsed = parseCaseSheet(sheet, {
        categories: lk.categories, companies: lk.companies, modules: lk.modules, functions: lk.functions,
        departments: lk.departments, members: lk.members, defaultDueDays: lk.settings.default_due_days, today: todayBangkok(),
      });
      if (parsed.fileError) { setFileError(parsed.fileError); return; }
      if (!parsed.rows.length) { setFileError(t('ບໍ່ພົບຂໍ້ມູນໃນໄຟລ໌')); return; }
      const dates = parsed.rows.flatMap((r) => (r.payload ? [r.payload.received_date] : [])).sort();
      if (dates.length) markExisting(parsed.rows, await fetchExistingCaseKeys(dates[0], dates[dates.length - 1]));
      setRows(parsed.rows);
    } catch (e) {
      setFileError(toThaiError(e));
    } finally {
      setReading(false);
    }
  };

  const ready = rows?.filter((r) => r.payload && !r.duplicate) ?? [];
  const dupes = rows?.filter((r) => r.payload && r.duplicate) ?? [];
  const bad = rows?.filter((r) => !r.payload) ?? [];
  const toImport = includeDupes ? [...ready, ...dupes] : ready;
  const shown = (onlyProblems ? rows?.filter((r) => !r.payload || r.duplicate) : rows) ?? [];

  const run = async () => {
    setConfirming(false);
    setProgress({ done: 0, total: toImport.length });
    try {
      const res = await importCases(toImport.map((r) => ({ line: r.line, payload: r.payload! })), (done, total) => setProgress({ done, total }));
      setResult(res);
      setRows(null);
      if (res.saved.length) toast.success(t('ບັນທຶກເຄສແລ້ວ {0} ເຄສ', res.saved.length));
      if (res.failed.length) toast.error(t('ບັນທຶກບໍ່ສຳເລັດ {0} ແຖວ', res.failed.length));
    } catch (e) {
      toast.error(toThaiError(e));
    } finally {
      setProgress(null);
    }
  };

  const numbers = result?.saved.map((s) => s.case_number).sort() ?? [];

  return (
    <>
      <Step n={1} title={t('ດາວໂຫຼດແບບຟອມ')}>
        <p className="small text-secondary mb-2">
          {t('ກອກຂໍ້ມູນ 1 ແຖວຕໍ່ 1 ເຄສ. ຖັນທີ່ມີ * ຕ້ອງກອກ. ຊື່ປະເພດເຄສ ໜ່ວຍງານ/ພະແນກ ບໍລິສັດ Module ແລະ ຜູ້ຮັບຜິດຊອບ ຕ້ອງກົງກັບໃນລະບົບ (ເບິ່ງແຜ່ນ "ຄ່າທີ່ໃຊ້ໄດ້"). ວັນທີໃຊ້ dd/mm/yyyy. ເລກເຄສຈະອອກໃໝ່ໂດຍລະບົບ ເລກເກົ່າຈະເກັບໄວ້ໃນໝາຍເຫດ')}
        </p>
        <button type="button" className="btn btn-light btn-sm border" onClick={template}><FileDown size={14} className="me-1" />{t('ດາວໂຫຼດແບບຟອມເຄສ')}</button>
      </Step>

      <FileStep n={2} onFile={(f) => void onFile(f)} busy={reading || !!progress} fileName={fileName} />

      {fileError && <div className="alert alert-danger small" role="alert">{fileError}</div>}

      {rows && (
        <Step n={3} title={t('ກວດສອບ ແລະ ນຳເຂົ້າ')}>
          <div className="import-summary">
            <div><strong>{formatNumber(ready.length)}</strong><span>{t('ພ້ອມນຳເຂົ້າ')}</span></div>
            <div className={dupes.length ? 'warn' : ''}><strong>{formatNumber(dupes.length)}</strong><span>{t('ອາດຊ້ຳກັບເຄສທີ່ມີ')}</span></div>
            <div className={bad.length ? 'bad' : ''}><strong>{formatNumber(bad.length)}</strong><span>{t('ມີບັນຫາ (ຈະບໍ່ນຳເຂົ້າ)')}</span></div>
          </div>

          <div className="d-flex flex-wrap gap-3 my-3">
            {dupes.length > 0 && (
              <div className="form-check m-0">
                <input id="imp-dupes" className="form-check-input" type="checkbox" checked={includeDupes} onChange={(e) => setIncludeDupes(e.target.checked)} />
                <label htmlFor="imp-dupes" className="form-check-label small">{t('ນຳເຂົ້າແຖວທີ່ອາດຊ້ຳດ້ວຍ')}</label>
              </div>
            )}
            {(dupes.length > 0 || bad.length > 0) && (
              <div className="form-check m-0">
                <input id="imp-problems" className="form-check-input" type="checkbox" checked={onlyProblems} onChange={(e) => setOnlyProblems(e.target.checked)} />
                <label htmlFor="imp-problems" className="form-check-label small">{t('ສະແດງສະເພາະແຖວທີ່ມີບັນຫາ')}</label>
              </div>
            )}
          </div>

          <div className="table-responsive import-table">
            <table className="dash-table">
              <thead><tr><th>{t('ແຖວ')}</th><th>{t('ຜົນກວດ')}</th><th>{t('ວັນທີຮັບເລື່ອງ')}</th><th>{t('ຫົວຂໍ້ເລື່ອງ')}</th><th>{t('ຊື່ຜູ້ແຈ້ງ')}</th><th>{t('ປະເພດເຄສ')}</th><th>{t('ບັນຫາ')}</th></tr></thead>
              <tbody>
                {shown.slice(0, SHOW_MAX).map((r) => (
                  <tr key={r.line}>
                    <td>{r.line}</td>
                    <td><StateBadge s={!r.payload ? 'error' : r.duplicate ? 'dupe' : 'ready'} /></td>
                    <td className="text-nowrap">{formatDate(r.view.received)}</td>
                    <td>{r.view.title}</td>
                    <td>{r.view.reporter}</td>
                    <td>{r.view.category}</td>
                    <td className="small">
                      {r.errors.length > 0 && <ul className="mb-0 ps-3 text-danger">{r.errors.map((e) => <li key={e}>{e}</li>)}</ul>}
                      {r.duplicate === 'existing' && <span className="text-warning-emphasis">{t('ມີເຄສວັນທີ ຫົວຂໍ້ ແລະ ຜູ້ແຈ້ງດຽວກັນຢູ່ແລ້ວ')}</span>}
                      {r.duplicate === 'file' && <span className="text-warning-emphasis">{t('ຊ້ຳກັບແຖວອື່ນໃນໄຟລ໌')}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {shown.length > SHOW_MAX && <div className="small text-secondary mt-2">{t('ສະແດງ {0} ແຖວທຳອິດ ຈາກ {1} ແຖວ', SHOW_MAX, formatNumber(shown.length))}</div>}

          <div className="d-flex justify-content-end mt-3">
            <button type="button" className="btn btn-primary" disabled={!toImport.length || !!progress} onClick={() => setConfirming(true)}>
              <Upload size={16} className="me-1" />{t('ນຳເຂົ້າ {0} ເຄສ', formatNumber(toImport.length))}
            </button>
          </div>
          {progress && <Progress {...progress} />}
        </Step>
      )}

      {result && (
        <section className="card panel mb-3">
          <div className="panel-body">
            {result.saved.length > 0 && (
              <div className="d-flex align-items-start gap-2">
                <CheckCircle2 className="text-success flex-shrink-0" size={20} />
                <div>
                  <div className="fw-semibold">{t('ບັນທຶກເຄສແລ້ວ {0} ເຄສ', formatNumber(result.saved.length))}</div>
                  <div className="small text-secondary">{numbers.length > 1 ? `${numbers[0]} – ${numbers[numbers.length - 1]}` : numbers[0]}</div>
                  <Link to="/cases" className="small">{t('ໄປໜ້າຈັດການເຄສ')}</Link>
                </div>
              </div>
            )}
            {result.stopped && (
              <div className="alert alert-warning small mt-3 mb-0 d-flex gap-2"><AlertTriangle size={16} className="flex-shrink-0" />
                {t('ການເຊື່ອມຕໍ່ຂາດລະຫວ່າງນຳເຂົ້າ ຈຶ່ງຢຸດໄວ້. ກະລຸນາເລືອກໄຟລ໌ເດີມອີກຄັ້ງ ລະບົບຈະໝາຍແຖວທີ່ບັນທຶກແລ້ວເປັນ "ອາດຊ້ຳ" ໃຫ້')}
              </div>
            )}
            <Failures list={result.failed} />
          </div>
        </section>
      )}

      {confirming && (
        <ConfirmDialog
          title={t('ຢືນຢັນການນຳເຂົ້າ')}
          message={t('ຈະເພີ່ມ {0} ເຄສໃໝ່ເຂົ້າລະບົບ ພ້ອມອອກເລກເຄສໃໝ່. ຕ້ອງການດຳເນີນການຕໍ່ບໍ?', formatNumber(toImport.length))}
          confirmLabel={t('ນຳເຂົ້າ')}
          onConfirm={() => void run()}
          onClose={() => setConfirming(false)}
        />
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// ນຳເຂົ້າລາຍການຕັ້ງຄ່າ (Admin)
// ---------------------------------------------------------------------------

const LIST_CFG = {
  departments: { heading: t('ໜ່ວຍງານ/ພະແນກ'), maxLen: 120, file: 'import-departments-template.xlsx' },
  companies: { heading: t('BU & ບໍລິສັດ'), maxLen: 200, file: 'import-companies-template.xlsx' },
} as const;

function ListImport({ kind }: { kind: Exclude<Kind, 'cases'> }) {
  const lk = useLookups();
  const toast = useToast();
  const [fileName, setFileName] = useState<string>();
  const [reading, setReading] = useState(false);
  const [fileError, setFileError] = useState<string>();
  const [rows, setRows] = useState<(NameRow | ModuleRow)[] | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [result, setResult] = useState<{ text: string; failed: ImportFailure[] } | null>(null);
  const isModules = kind === 'modules';
  const label = isModules ? 'Module / Function' : LIST_CFG[kind].heading;

  const template = () => {
    const data = isModules ? [['Module', 'Function'], ['Accounting', 'General Ledger'], [null, 'Accounts Payable']] : [[t('ຊື່')]];
    void downloadTemplate([{ sheet: 'Import', data, widths: isModules ? [24, 32] : [40] }],
      isModules ? 'import-modules-template.xlsx' : LIST_CFG[kind].file).catch((e) => toast.error(toThaiError(e)));
  };

  const onFile = async (f: File) => {
    setFileName(f.name); setFileError(undefined); setRows(null); setResult(null); setReading(true);
    try {
      const sheet = await readFirstSheet(f);
      const parsed = isModules
        ? parseModuleSheet(sheet, lk.modules, lk.functions)
        : parseNameSheet(sheet, (kind === 'departments' ? lk.departments : lk.companies).map((x) => x.name), LIST_CFG[kind].maxLen);
      if (parsed.fileError) setFileError(parsed.fileError);
      else if (!parsed.rows.length) setFileError(t('ບໍ່ພົບຂໍ້ມູນໃນໄຟລ໌'));
      else setRows(parsed.rows);
    } catch (e) {
      setFileError(toThaiError(e));
    } finally {
      setReading(false);
    }
  };

  const fresh = rows?.filter((r) => r.state === 'new') ?? [];
  const skipped = rows?.filter((r) => r.state === 'exists' || r.state === 'file') ?? [];
  const bad = rows?.filter((r) => r.state === 'error') ?? [];

  const run = async () => {
    setConfirming(false);
    setProgress({ done: 0, total: fresh.length });
    try {
      if (isModules) {
        const res = await importModules(fresh as ModuleRow[], lk.modules, Math.max(0, ...lk.modules.map((m) => m.sort_order)),
          (id) => lk.functions.filter((f) => f.module_id === id).length);
        setResult({ text: t('ເພີ່ມ Module {0} ລາຍການ ແລະ Function {1} ລາຍການແລ້ວ', res.modules, res.functions), failed: res.failed });
        if (res.modules + res.functions) toast.success(t('ເພີ່ມ Module {0} ລາຍການ ແລະ Function {1} ລາຍການແລ້ວ', res.modules, res.functions));
      } else {
        const list = kind === 'departments' ? lk.departments : lk.companies;
        const res = await importNames(kind, fresh as NameRow[], Math.max(0, ...list.map((x) => x.sort_order)), (done, total) => setProgress({ done, total }));
        setResult({ text: t('ເພີ່ມ{0}ແລ້ວ {1} ລາຍການ', label, res.saved), failed: res.failed });
        if (res.saved) toast.success(t('ເພີ່ມ{0}ແລ້ວ {1} ລາຍການ', label, res.saved));
      }
      setRows(null);
      await lk.reload();
    } catch (e) {
      toast.error(toThaiError(e));
    } finally {
      setProgress(null);
    }
  };

  return (
    <>
      <Step n={1} title={t('ດາວໂຫຼດແບບຟອມ')}>
        <p className="small text-secondary mb-2">
          {isModules
            ? t('ຖັນ Module ແລະ Function: 1 ແຖວຕໍ່ 1 Function. Module ທີ່ຍັງບໍ່ມີຈະຖືກສ້າງໃຫ້. ຖ້າຖັນ Module ວ່າງ ຈະໃຊ້ Module ຂອງແຖວກ່ອນ')
            : t('ກອກຊື່ 1 ແຖວຕໍ່ 1 ລາຍການ. ຊື່ທີ່ມີຢູ່ແລ້ວຈະຖືກຂ້າມ')}
        </p>
        <button type="button" className="btn btn-light btn-sm border" onClick={template}><FileDown size={14} className="me-1" />{t('ດາວໂຫຼດແບບຟອມ {0}', label)}</button>
      </Step>

      <FileStep n={2} onFile={(f) => void onFile(f)} busy={reading || !!progress} fileName={fileName} />
      {fileError && <div className="alert alert-danger small" role="alert">{fileError}</div>}

      {rows && (
        <Step n={3} title={t('ກວດສອບ ແລະ ນຳເຂົ້າ')}>
          <div className="import-summary">
            <div><strong>{formatNumber(fresh.length)}</strong><span>{t('ພ້ອມນຳເຂົ້າ')}</span></div>
            <div><strong>{formatNumber(skipped.length)}</strong><span>{t('ມີແລ້ວ ຫຼື ຊ້ຳ (ຂ້າມ)')}</span></div>
            <div className={bad.length ? 'bad' : ''}><strong>{formatNumber(bad.length)}</strong><span>{t('ມີບັນຫາ (ຈະບໍ່ນຳເຂົ້າ)')}</span></div>
          </div>
          <div className="table-responsive import-table mt-3">
            <table className="dash-table">
              <thead><tr><th>{t('ແຖວ')}</th><th>{t('ຜົນກວດ')}</th>{isModules ? <><th>Module</th><th>Function</th></> : <th>{t('ຊື່')}</th>}<th>{t('ບັນຫາ')}</th></tr></thead>
              <tbody>
                {rows.slice(0, SHOW_MAX).map((r) => (
                  <tr key={r.line}>
                    <td>{r.line}</td>
                    <td><StateBadge s={r.state} /></td>
                    {'module' in r
                      ? <><td>{r.module}{r.newModule && <span className="small text-secondary"> ({t('ໃໝ່')})</span>}</td><td>{r.fn || '-'}</td></>
                      : <td>{r.name}</td>}
                    <td className="small text-danger">{r.error}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {rows.length > SHOW_MAX && <div className="small text-secondary mt-2">{t('ສະແດງ {0} ແຖວທຳອິດ ຈາກ {1} ແຖວ', SHOW_MAX, formatNumber(rows.length))}</div>}
          <div className="d-flex justify-content-end mt-3">
            <button type="button" className="btn btn-primary" disabled={!fresh.length || !!progress} onClick={() => setConfirming(true)}>
              <Upload size={16} className="me-1" />{t('ນຳເຂົ້າ {0} ລາຍການ', formatNumber(fresh.length))}
            </button>
          </div>
          {progress && <Progress {...progress} />}
        </Step>
      )}

      {result && (
        <section className="card panel mb-3">
          <div className="panel-body">
            <div className="d-flex align-items-center gap-2"><CheckCircle2 className="text-success" size={20} /><span className="fw-semibold">{result.text}</span></div>
            <Failures list={result.failed} />
          </div>
        </section>
      )}

      {confirming && (
        <ConfirmDialog
          title={t('ຢືນຢັນການນຳເຂົ້າ')}
          message={t('ຈະເພີ່ມ {0} ລາຍການເຂົ້າ {1}. ຕ້ອງການດຳເນີນການຕໍ່ບໍ?', formatNumber(fresh.length), label)}
          confirmLabel={t('ນຳເຂົ້າ')}
          onConfirm={() => void run()}
          onClose={() => setConfirming(false)}
        />
      )}
    </>
  );
}
