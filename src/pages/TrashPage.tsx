import { useState } from 'react';
import { ArchiveRestore, FileText, FolderKanban, Trash2 } from 'lucide-react';
import { useToast } from '../contexts/ToastContext';
import { useAsync } from '../hooks/useAsync';
import { listTrash, purgeExpiredTrash, purgeTrash, restoreTrash, TRASH_DAYS, type TrashItem } from '../services/trash';
import { formatBytes, formatDateTime } from '../utils/format';
import { toThaiError } from '../utils/errors';
import { PageHeader } from '../components/ui/PageHeader';
import { EmptyState, ErrorState, LoadingState } from '../components/ui/States';
import { DeleteConfirm } from '../components/ui/DeleteConfirm';
import { t } from '../i18n';

const DAY_MS = 24 * 60 * 60 * 1000;

function daysLeft(deletedAt: string): number {
  return Math.max(0, Math.ceil(TRASH_DAYS - (Date.now() - Date.parse(deletedAt)) / DAY_MS));
}

export function TrashPage() {
  const toast = useToast();
  // ລຶບລາຍການທີ່ໝົດອາຍຸກ່ອນ ແລ້ວຈຶ່ງສະແດງລາຍການທີ່ເຫຼືອ
  const { data, error, loading, reload } = useAsync(async () => {
    await purgeExpiredTrash().catch((e) => console.warn('purge expired trash failed', e));
    return listTrash();
  }, []);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toPurge, setToPurge] = useState<TrashItem | null>(null);

  const restore = async (it: TrashItem) => {
    setBusyId(it.id);
    try {
      await restoreTrash(it.kind, it.id);
      toast.success(it.kind === 'case' ? t('ກູ້ຄືນເຄສ {0} ແລ້ວ', it.case_number) : t('ກູ້ຄືນໄຟລ໌ {0} ແລ້ວ', it.label));
      await reload(true);
    } catch (e) {
      toast.error(toThaiError(e));
    } finally {
      setBusyId(null);
    }
  };

  const purge = async () => {
    if (!toPurge) return;
    setBusyId(toPurge.id);
    try {
      const failed = await purgeTrash(toPurge.kind, toPurge.id);
      toast.success(t('ລຶບຖາວອນແລ້ວ'));
      if (failed) toast.error(t('ລຶບໄຟລ໌ໃນ Storage ບໍ່ສຳເລັດ {0} ໄຟລ໌ (ບໍ່ກະທົບຂໍ້ມູນເຄສ)', failed));
      setToPurge(null);
      await reload(true);
    } catch (e) {
      toast.error(toThaiError(e));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <>
      <PageHeader title={t('ຖັງຂີ້ເຫຍື້ອ')}
        subtitle={t('ເຄສ ແລະ ໄຟລ໌ແນບທີ່ຖືກລຶບ ກູ້ຄືນໄດ້ພາຍໃນ {0} ວັນ ຫຼັງຈາກນັ້ນຈະຖືກລຶບຖາວອນອັດຕະໂນມັດ', TRASH_DAYS)} />
      <div className="card panel">
        <div className="panel-body">
          {error && !data ? <ErrorState error={error} onRetry={() => void reload()} />
            : loading && !data ? <LoadingState />
              : !data?.length ? <EmptyState title={t('ຖັງຂີ້ເຫຍື້ອວ່າງ')} />
                : (
                  <div className="table-responsive">
                    <table className="table align-middle data-table mb-0">
                      <thead><tr><th>{t('ລາຍການທີ່ຖືກລຶບ')}</th><th>{t('ລຶບໂດຍ')}</th><th>{t('ລຶບເມື່ອ')}</th><th>{t('ເຫຼືອ')}</th><th className="text-end">{t('ຈັດການ')}</th></tr></thead>
                      <tbody>
                        {data.map((it) => {
                          const left = daysLeft(it.deleted_at);
                          const busy = busyId === it.id;
                          return (
                            <tr key={`${it.kind}-${it.id}`}>
                              <td>
                                <div className="d-flex align-items-start gap-2">
                                  {it.kind === 'case'
                                    ? <FolderKanban size={18} className="text-secondary flex-shrink-0 mt-1" aria-label={t('ເຄສ')} />
                                    : <FileText size={18} className="text-secondary flex-shrink-0 mt-1" aria-label={t('ໄຟລ໌ແນບ')} />}
                                  <div className="min-w-0">
                                    <div className="fw-semibold text-break">{it.kind === 'case' ? it.case_number : it.label}</div>
                                    <div className="small text-secondary text-break">
                                      {it.kind === 'case'
                                        ? <>{it.label}{it.file_count > 0 && <> · {t('ໄຟລ໌ແນບ {0} ໄຟລ໌', it.file_count)} ({formatBytes(it.file_size)})</>}</>
                                        : <>{t('ຈາກເຄສ {0}', it.case_number)} · {formatBytes(it.file_size)}</>}
                                    </div>
                                  </div>
                                </div>
                              </td>
                              <td className="small">{it.deleted_by_name ?? '-'}</td>
                              <td className="small text-nowrap">{formatDateTime(it.deleted_at)}</td>
                              <td className={`small text-nowrap${left <= 3 ? ' text-danger fw-semibold' : ''}`}>{t('{0} ວັນ', left)}</td>
                              <td className="text-end text-nowrap">
                                <button type="button" className="btn btn-sm btn-light" disabled={busy}
                                  title={t('ກູ້ຄືນ')} aria-label={t('ກູ້ຄືນ {0}', it.kind === 'case' ? it.case_number : it.label)} onClick={() => void restore(it)}>
                                  {busy && !toPurge ? <span className="spinner-border spinner-border-sm" /> : <ArchiveRestore size={14} />}
                                  <span className="ms-1 d-none d-md-inline">{t('ກູ້ຄືນ')}</span>
                                </button>
                                <button type="button" className="btn btn-sm btn-light text-danger ms-1" disabled={busy}
                                  title={t('ລຶບຖາວອນ')} aria-label={t('ລຶບຖາວອນ {0}', it.kind === 'case' ? it.case_number : it.label)} onClick={() => setToPurge(it)}>
                                  <Trash2 size={14} />
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
        </div>
      </div>
      {toPurge && (
        <DeleteConfirm title={t('ລຶບຖາວອນ')} busy={busyId === toPurge.id} confirmLabel={t('ລຶບຖາວອນ')}
          subject={toPurge.kind === 'case' ? toPurge.case_number : toPurge.label}
          finalNote={toPurge.kind === 'case' ? t('ເຄສ ແລະ ໄຟລ໌ແນບຈະຖືກລຶບຖາວອນ ກູ້ຄືນບໍ່ໄດ້') : t('ໄຟລ໌ຈະຖືກລຶບຖາວອນ ກູ້ຄືນບໍ່ໄດ້')}
          message={toPurge.kind === 'case'
            ? <>{t('ລຶບເຄສ')} <strong>{toPurge.case_number}</strong> {t('ແລະ ໄຟລ໌ແນບທັງໝົດອອກຈາກລະບົບຖາວອນ? ປະຫວັດການດຳເນີນງານຈະຍັງຖືກເກັບໄວ້')}</>
            : <>{t('ລຶບໄຟລ໌')} <strong>{toPurge.label}</strong> {t('ອອກຈາກລະບົບຖາວອນ?')}</>}
          onConfirm={() => void purge()} onClose={() => { if (busyId !== toPurge.id) setToPurge(null); }} />
      )}
    </>
  );
}
