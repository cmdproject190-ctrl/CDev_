import { useState } from 'react';
import { AlertTriangle, CheckCircle2, DatabaseBackup, FileJson, FileSpreadsheet } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useLookups } from '../contexts/LookupsContext';
import { useToast } from '../contexts/ToastContext';
import { BACKUP_TABLES, collectBackup, readLastBackup, recordLastBackup, type Backup, type BackupTable } from '../services/backup';
import { backupFileName, daysSince, toSheetRows } from '../utils/backupFormat';
import { downloadBlob } from '../utils/csv';
import { formatDateTime, formatNumber } from '../utils/format';
import { toThaiError } from '../utils/errors';
import { PageHeader } from '../components/ui/PageHeader';
import { InlineError } from '../components/ui/States';
import { t } from '../i18n';

const REMIND_DAYS = 7;

function tableLabel(tb: BackupTable): string {
  const m: Record<BackupTable, string> = {
    profiles: t('ຜູ້ໃຊ້ງານ'),
    system_settings: t('ຕັ້ງຄ່າລະບົບ'),
    case_categories: t('ປະເພດເຄສ'),
    case_modules: 'Module',
    case_functions: 'Function',
    departments: t('ໜ່ວຍງານ/ພະແນກ'),
    companies: t('BU & ບໍລິສັດ'),
    cases: t('ເຄສ'),
    case_history: t('ປະຫວັດການດຳເນີນງານ'),
    case_attachments: t('ລາຍການໄຟລ໌ແນບ (ບໍ່ລວມຕົວໄຟລ໌)'),
  };
  return m[tb];
}

async function writeXlsx(b: Backup, fileName: string): Promise<number> {
  const { default: writeXlsxFile } = await import('write-excel-file/browser');
  let truncated = 0;
  const bold = (v: string) => ({ value: v, fontWeight: 'bold' as const });
  const summary = [
    [bold(t('ໄຟລ໌ສຳຮອງຂໍ້ມູນ')), { value: b.source }],
    [bold(t('ສ້າງເມື່ອ')), { value: formatDateTime(b.created_at) }],
    [bold(t('ສ້າງໂດຍ')), { value: b.created_by?.name ?? '-' }],
    [null, null],
    [bold(t('ຕາຕະລາງ (sheet)')), bold(t('ຈຳນວນແຖວ'))],
    ...BACKUP_TABLES.map((tb) => [{ value: `${tb} – ${tableLabel(tb)}` }, { value: b.counts[tb] }]),
  ];
  const sheets = BACKUP_TABLES.map((tb) => {
    const s = toSheetRows(b.tables[tb]);
    truncated += s.truncatedCells;
    const header = s.header.length ? s.header.map(bold) : [{ value: t('(ບໍ່ມີຂໍ້ມູນ)') }];
    return {
      sheet: tb,
      data: [header, ...s.data.map((row) => row.map((v) => (v === null ? null : { value: v })))],
      columns: (s.header.length ? s.header : ['-']).map((k) => ({ width: /^(id|.*_id|.*_by)$/.test(k) ? 38 : k === 'title' || k === 'description' ? 40 : 20 })),
    };
  });
  await writeXlsxFile([
    { sheet: 'summary', data: summary, columns: [{ width: 44 }, { width: 40 }] },
    ...sheets,
  ]).toFile(fileName);
  return truncated;
}

export function BackupPage() {
  const { profile } = useAuth();
  const { rawSettings, reload } = useLookups();
  const toast = useToast();
  const [busy, setBusy] = useState<'xlsx' | 'json' | null>(null);
  const [progress, setProgress] = useState<Partial<Record<BackupTable, number>>>({});
  const [current, setCurrent] = useState<BackupTable | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [result, setResult] = useState<{ file: string; counts: Record<BackupTable, number>; recorded: boolean } | null>(null);

  const last = readLastBackup(rawSettings.find((s) => s.setting_key === 'last_backup')?.setting_value);
  const age = last ? daysSince(last.at) : null;

  const run = async (format: 'xlsx' | 'json') => {
    setBusy(format);
    setError(null);
    setResult(null);
    setProgress({});
    try {
      const b = await collectBackup(profile ? { id: profile.id, name: profile.full_name } : null, (tb, n) => {
        setCurrent(tb);
        setProgress((p) => ({ ...p, [tb]: n }));
      });
      setCurrent(null);
      const file = backupFileName(format);
      if (format === 'xlsx') {
        const truncated = await writeXlsx(b, file);
        if (truncated) toast.error(t('ມີ {0} ຊ່ອງທີ່ຂໍ້ຄວາມຍາວເກີນ Excel ຖືກຕັດ ແນະນຳໃຫ້ດາວໂຫຼດ JSON ເພີ່ມ', truncated));
      } else {
        downloadBlob(new Blob([JSON.stringify(b, null, 1)], { type: 'application/json' }), file);
      }
      // บันทึกเวลาสำรองล่าสุด (ถ้าไม่สำเร็จ ไฟล์ก็ดาวน์โหลดไปแล้ว แค่จะไม่มีการเตือน)
      let recorded = true;
      try {
        await recordLastBackup(b, format);
        void reload();
      } catch {
        recorded = false;
      }
      setResult({ file, counts: b.counts, recorded });
      toast.success(t('ດາວໂຫຼດ {0} ແລ້ວ', file));
    } catch (e) {
      setError(toThaiError(e));
    } finally {
      setBusy(null);
      setCurrent(null);
    }
  };

  return (
    <>
      <PageHeader title={t('ສຳຮອງຂໍ້ມູນ')} subtitle={t('ດາວໂຫຼດຂໍ້ມູນທັງໝົດຂອງລະບົບເກັບໄວ້ໃນຄອມພິວເຕີ')} />
      <div className="backup-grid">
        <div className="card panel">
          <div className="panel-body">
            {!last ? (
              <div className="backup-status warn"><AlertTriangle size={18} aria-hidden="true" /><div><strong>{t('ຍັງບໍ່ເຄີຍສຳຮອງຂໍ້ມູນ')}</strong><div className="small">{t('ແນະນຳໃຫ້ສຳຮອງຢ່າງໜ້ອຍອາທິດລະຄັ້ງ')}</div></div></div>
            ) : (
              <div className={`backup-status ${age !== null && age >= REMIND_DAYS ? 'warn' : 'ok'}`}>
                {age !== null && age >= REMIND_DAYS ? <AlertTriangle size={18} aria-hidden="true" /> : <CheckCircle2 size={18} aria-hidden="true" />}
                <div>
                  <strong>{t('ສຳຮອງຄັ້ງລ່າສຸດ {0}', formatDateTime(last.at))}</strong>
                  <div className="small">
                    {last.by ? t('ໂດຍ {0}', last.by) : ''}{last.counts.cases !== undefined ? ` · ${t('{0} ເຄສ', formatNumber(last.counts.cases))}` : ''}
                    {age !== null && age >= REMIND_DAYS ? ` · ${t('ຜ່ານມາ {0} ວັນແລ້ວ ຄວນສຳຮອງໃໝ່', age)}` : ''}
                  </div>
                </div>
              </div>
            )}

            <InlineError error={error} />

            <div className="backup-actions">
              <button type="button" className="btn btn-primary" onClick={() => void run('xlsx')} disabled={!!busy}>
                {busy === 'xlsx' ? <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" /> : <FileSpreadsheet size={16} className="me-2" />}
                {t('ດາວໂຫຼດເປັນ Excel')}
              </button>
              <button type="button" className="btn btn-outline-primary" onClick={() => void run('json')} disabled={!!busy}>
                {busy === 'json' ? <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" /> : <FileJson size={16} className="me-2" />}
                {t('ດາວໂຫຼດເປັນ JSON')}
              </button>
            </div>
            <ul className="small text-secondary backup-notes">
              <li>{t('Excel: ເປີດອ່ານໄດ້ທັນທີ 1 ຕາຕະລາງຕໍ່ 1 sheet')}</li>
              <li>{t('JSON: ຂໍ້ມູນຄົບຖ້ວນທຸກຕົວອັກສອນ ເໝາະສຳລັບກູ້ຄືນໃນອະນາຄົດ')}</li>
              <li>{t('ບໍ່ລວມໄຟລ໌ແນບ (ຮູບ/ເອກະສານ) ມີແຕ່ລາຍຊື່ໄຟລ໌')}</li>
              <li>{t('ໄຟລ໌ມີຂໍ້ມູນສ່ວນຕົວ ເຊັ່ນ ອີເມວຜູ້ໃຊ້ ກະລຸນາເກັບໄວ້ບ່ອນປອດໄພ')}</li>
            </ul>
          </div>
        </div>

        {(busy || result) && (
          <div className="card panel">
            <div className="panel-header">
              <div className="h6 mb-0 d-flex align-items-center gap-2"><DatabaseBackup size={16} aria-hidden="true" />{busy ? t('ກຳລັງດຶງຂໍ້ມູນ...') : t('ສຳຮອງສຳເລັດ')}</div>
            </div>
            <div className="panel-body">
              {result && (
                <div className="small mb-2">
                  {t('ໄຟລ໌')}: <strong>{result.file}</strong>
                  {!result.recorded && <div className="text-warning-emphasis mt-1">{t('ບັນທຶກເວລາສຳຮອງລ່າສຸດບໍ່ສຳເລັດ (ໄຟລ໌ດາວໂຫຼດແລ້ວ)')}</div>}
                </div>
              )}
              <table className="table table-sm mb-0 backup-table">
                <tbody>
                  {BACKUP_TABLES.map((tb) => {
                    const n = result ? result.counts[tb] : progress[tb];
                    return (
                      <tr key={tb} className={current === tb ? 'table-active' : undefined}>
                        <td>{tableLabel(tb)}</td>
                        <td className="text-end text-nowrap">
                          {n === undefined ? <span className="text-secondary">–</span> : formatNumber(n)}
                          {current === tb && <span className="spinner-border spinner-border-sm ms-2" aria-hidden="true" />}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
