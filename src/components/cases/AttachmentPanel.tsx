import { useState } from 'react';
import { Download, Eye, FileText, Trash2, Upload } from 'lucide-react';
import type { Attachment } from '../../types/database';
import { useAuth } from '../../contexts/AuthContext';
import { useLookups } from '../../contexts/LookupsContext';
import { useToast } from '../../contexts/ToastContext';
import { deleteAttachment, getAttachmentUrl, uploadAttachment } from '../../services/attachments';
import { formatBytes, formatDateTime } from '../../utils/format';
import { toThaiError } from '../../utils/errors';
import { ConfirmDialog } from '../ui/Modal';
import { EmptyState } from '../ui/States';
import { FilePicker } from './FilePicker';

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

  const open = async (a: Attachment, download: boolean) => {
    // เปิดหน้าต่างก่อนเพื่อไม่ให้ถูก popup blocker บล็อก แล้วค่อยใส่ URL
    const win = download ? null : window.open('about:blank', '_blank');
    if (win) win.opener = null;
    try {
      const url = await getAttachmentUrl(a.file_path, download ? a.file_name : undefined);
      if (win) win.location.href = url;
      else window.location.href = url;
    } catch (e) {
      win?.close();
      toast.error(toThaiError(e));
    }
  };

  const upload = async () => {
    setBusy(true);
    const failed: string[] = [];
    let ok = 0;
    for (const f of pending) {
      try {
        await uploadAttachment(caseId, caseNumber, f);
        ok++;
      } catch (e) {
        failed.push(`${f.name}: ${toThaiError(e)}`);
      }
    }
    setBusy(false);
    setPending(failed.length ? pending.filter((f) => failed.some((m) => m.startsWith(f.name))) : []);
    if (ok) toast.success(`อัปโหลดสำเร็จ ${ok} ไฟล์`);
    if (failed.length) toast.error(`อัปโหลดไม่สำเร็จ: ${failed.join(' / ')}`);
    onChanged();
  };

  const remove = async () => {
    if (!toDelete) return;
    setBusy(true);
    try {
      await deleteAttachment(toDelete);
      toast.success(`ลบไฟล์ ${toDelete.file_name} แล้ว`);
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
        <EmptyState title="ยังไม่มีไฟล์แนบ" />
      ) : (
        <ul className="list-group list-group-flush mb-3">
          {items.map((a) => {
            const canDelete = isAdmin || a.uploaded_by === profile?.id;
            const viewable = a.file_type.startsWith('image/') || a.file_type === 'application/pdf' || a.file_type === 'text/plain';
            return (
              <li key={a.id} className="list-group-item px-0 d-flex align-items-center gap-2">
                <FileText size={18} className="text-secondary flex-shrink-0" />
                <div className="min-w-0 flex-grow-1">
                  <div className="text-truncate" title={a.file_name}>{a.file_name}</div>
                  <div className="small text-secondary">{formatBytes(a.file_size)} · {a.uploader?.full_name ?? '-'} · {formatDateTime(a.created_at)}</div>
                </div>
                {viewable && (
                  <button type="button" className="btn btn-sm btn-light" title="เปิดดู" aria-label={`เปิดดู ${a.file_name}`} onClick={() => void open(a, false)}><Eye size={16} /></button>
                )}
                <button type="button" className="btn btn-sm btn-light" title="ดาวน์โหลด" aria-label={`ดาวน์โหลด ${a.file_name}`} onClick={() => void open(a, true)}><Download size={16} /></button>
                {canDelete && (
                  <button type="button" className="btn btn-sm btn-light text-danger" title="ลบ" aria-label={`ลบ ${a.file_name}`} onClick={() => setToDelete(a)}><Trash2 size={16} /></button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <FilePicker files={pending} onChange={setPending} onReject={(m) => toast.error(m.join(' / '))} maxBytes={maxBytes} disabled={busy} />
      {pending.length > 0 && (
        <button type="button" className="btn btn-primary btn-sm mt-2" onClick={() => void upload()} disabled={busy}>
          {busy ? <span className="spinner-border spinner-border-sm me-2" /> : <Upload size={14} className="me-1" />}อัปโหลด {pending.length} ไฟล์
        </button>
      )}
      {toDelete && (
        <ConfirmDialog title="ลบไฟล์แนบ" danger busy={busy} confirmLabel="ลบไฟล์"
          message={<>ต้องการลบไฟล์ <strong>{toDelete.file_name}</strong> ใช่หรือไม่? การลบจะถูกบันทึกในประวัติ</>}
          onConfirm={() => void remove()} onClose={() => setToDelete(null)} />
      )}
    </div>
  );
}
