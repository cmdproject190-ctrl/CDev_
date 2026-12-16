import { useEffect, useState } from 'react';
import { Download, FileText, Trash2, Upload } from 'lucide-react';
import type { Attachment } from '../../types/database';
import { useAuth } from '../../contexts/AuthContext';
import { useLookups } from '../../contexts/LookupsContext';
import { useToast } from '../../contexts/ToastContext';
import { deleteAttachment, getAttachmentUrl, getAttachmentUrls, uploadAttachment } from '../../services/attachments';
import { formatBytes, formatDateTime } from '../../utils/format';
import { toThaiError } from '../../utils/errors';
import { ConfirmDialog } from '../ui/Modal';
import { EmptyState } from '../ui/States';
import { FilePicker } from './FilePicker';
import { FileViewer } from './FileViewer';
import { TRASH_DAYS } from '../../services/trash';
import { t } from '../../i18n';

interface Props {
  caseId: string;
  caseNumber: string;
  items: Attachment[];
  onChanged: () => void;
}

export function AttachmentPanel({ caseId, caseNumber, items, onChanged }: Props) {
  const { profile, isAdmin } = useAuth();
  const { settings } = useLookups();
  const toast = useToast();
  const [pending, setPending] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [toDelete, setToDelete] = useState<Attachment | null>(null);
  const maxBytes = settings.max_upload_mb * 1024 * 1024;
  const [thumbs, setThumbs] = useState<Record<string, string>>({});

  // ขอลิงก์ภาพย่อของไฟล์รูปทั้งหมดในครั้งเดียว
  const imagePaths = items.filter((a) => a.file_type.startsWith('image/')).map((a) => a.file_path).join('|');
  useEffect(() => {
    if (!imagePaths) { setThumbs({}); return; }
    let alive = true;
    getAttachmentUrls(imagePaths.split('|'))
      .then((m) => { if (alive) setThumbs(m); })
      .catch((e) => console.warn('thumbnail urls failed', e));
    return () => { alive = false; };
  }, [imagePaths]);

  const isViewable = (a: Attachment) => a.file_type.startsWith('image/') || a.file_type === 'application/pdf' || a.file_type === 'text/plain';
  const viewables = items.filter(isViewable);
  const [viewIndex, setViewIndex] = useState<number | null>(null);

  const download = async (a: Attachment) => {
    try {
      window.location.href = await getAttachmentUrl(a.file_path, a.file_name);
    } catch (e) {
      toast.error(toThaiError(e));
    }
  };

  const open = (a: Attachment) => {
    const i = viewables.findIndex((v) => v.id === a.id);
    if (i >= 0) setViewIndex(i);
    else void download(a);
  };

  const upload = async (list: File[], fromQueue: boolean) => {
    setBusy(true);
    const failed: string[] = [];
    let ok = 0;
    for (const f of list) {
      try {
        await uploadAttachment(caseId, caseNumber, f);
        ok++;
      } catch (e) {
        failed.push(`${f.name}: ${toThaiError(e)}`);
      }
    }
    setBusy(false);
    const failedFiles = list.filter((f) => failed.some((m) => m.startsWith(f.name)));
    // ไฟล์ที่วาง/ลากมาแล้วอัปโหลดไม่สำเร็จ ให้ค้างไว้ในคิวเพื่อกดลองใหม่ได้
    setPending((p) => (fromQueue ? failedFiles : [...p, ...failedFiles]));
    if (ok) toast.success(t('ອັບໂຫຼດສຳເລັດ {0} ໄຟລ໌', ok));
    if (failed.length) toast.error(t('ອັບໂຫຼດບໍ່ສຳເລັດ: {0}', failed.join(' / ')));
    onChanged();
  };

  const remove = async () => {
    if (!toDelete) return;
    setBusy(true);
    try {
      await deleteAttachment(toDelete);
      toast.success(t('ຍ້າຍໄຟລ໌ {0} ໄປຖັງຂີ້ເຫຍື້ອແລ້ວ', toDelete.file_name));
      setToDelete(null);
      onChanged();
    } catch (e) {
      toast.error(toThaiError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      {items.length === 0 ? (
        <EmptyState title={t('ຍັງບໍ່ມີໄຟລ໌ແນບ')} />
      ) : (
        <div className="att-grid mb-3">
          {items.map((a) => {
            const canDelete = isAdmin || a.uploaded_by === profile?.id;
            const viewable = isViewable(a);
            const thumb = a.file_type.startsWith('image/') ? thumbs[a.file_path] : undefined;
            const ext = (a.file_name.split('.').pop() ?? '').toUpperCase().slice(0, 5);
            const info = `${a.file_name}\n${formatBytes(a.file_size)} · ${a.uploader?.full_name ?? '-'} · ${formatDateTime(a.created_at)}`;
            return (
              <div key={a.id} className="att-card" title={info}>
                <button type="button" className="att-preview" aria-label={viewable ? t('ເປີດເບິ່ງ {0}', a.file_name) : t('ດາວໂຫຼດ {0}', a.file_name)}
                  onClick={() => open(a)}>
                  {thumb
                    ? <img src={thumb} alt={a.file_name} loading="lazy" />
                    : <span className="att-icon"><FileText size={32} /><span>{ext}</span></span>}
                </button>
                <div className="att-actions">
                  <button type="button" className="btn btn-sm btn-light" title={t('ດາວໂຫຼດ')} aria-label={t('ດາວໂຫຼດ {0}', a.file_name)} onClick={() => void download(a)}><Download size={14} /></button>
                  {canDelete && (
                    <button type="button" className="btn btn-sm btn-light text-danger" title={t('ລຶບ')} aria-label={t('ລຶບ {0}', a.file_name)} onClick={() => setToDelete(a)}><Trash2 size={14} /></button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
      <FilePicker files={pending} onChange={setPending} onReject={(m) => toast.error(m.join(' / '))} maxBytes={maxBytes} disabled={busy}
        onInstant={(list) => void upload(list, false)} />
      {pending.length > 0 && (
        <button type="button" className="btn btn-primary btn-sm mt-2" onClick={() => void upload(pending, true)} disabled={busy}>
          {busy ? <span className="spinner-border spinner-border-sm me-2" /> : <Upload size={14} className="me-1" />}{t('ອັບໂຫຼດ')} {pending.length} {t('ໄຟລ໌')}
        </button>
      )}
      {viewIndex !== null && viewables[viewIndex] && (
        <FileViewer items={viewables} index={viewIndex} onIndex={setViewIndex}
          onDownload={(a) => void download(a)} onClose={() => setViewIndex(null)} />
      )}
      {toDelete && (
        <ConfirmDialog title={t('ລຶບໄຟລ໌ແນບ')} danger busy={busy} confirmLabel={t('ລຶບໄຟລ໌')}
          message={<>{t('ຕ້ອງການລຶບໄຟລ໌')} <strong>{toDelete.file_name}</strong> {t('ແທ້ບໍ່? ໄຟລ໌ຈະຢູ່ໃນຖັງຂີ້ເຫຍື້ອ {0} ວັນ ຜູ້ດູແລລະບົບກູ້ຄືນໄດ້', TRASH_DAYS)}</>}
          onConfirm={() => void remove()} onClose={() => setToDelete(null)} />
      )}
    </div>
  );
}
