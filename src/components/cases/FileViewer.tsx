import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, X } from 'lucide-react';
import type { Attachment } from '../../types/database';
import { getAttachmentUrl } from '../../services/attachments';
import { toThaiError } from '../../utils/errors';
import { t } from '../../i18n';

interface Props {
  items: Attachment[];
  index: number;
  onIndex: (i: number) => void;
  onDownload: (a: Attachment) => void;
  onClose: () => void;
}

/** เปิดดูไฟล์แนบในหน้าเดิม (ภาพ / PDF / ข้อความ) ไม่ต้องเปิดแท็บใหม่ */
export function FileViewer({ items, index, onIndex, onDownload, onClose }: Props) {
  const a = items[index];
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    setUrl(null);
    setError(null);
    getAttachmentUrl(a.file_path)
      .then((u) => { if (alive) setUrl(u); })
      .catch((e) => { if (alive) setError(toThaiError(e)); });
    return () => { alive = false; };
  }, [a.file_path]);

  const hasPrev = index > 0;
  const hasNext = index < items.length - 1;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowLeft' && hasPrev) onIndex(index - 1);
      else if (e.key === 'ArrowRight' && hasNext) onIndex(index + 1);
    };
    document.addEventListener('keydown', onKey);
    document.body.classList.add('modal-open-lock');
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.classList.remove('modal-open-lock');
    };
  }, [index, hasPrev, hasNext, onIndex, onClose]);

  const isImage = a.file_type.startsWith('image/');

  return (
    <div className="viewer-backdrop" role="dialog" aria-modal="true" aria-label={a.file_name}
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="viewer-bar">
        <span className="text-truncate">{a.file_name}{items.length > 1 && <span className="viewer-count"> · {index + 1}/{items.length}</span>}</span>
        <div className="d-flex gap-1 flex-shrink-0">
          <button type="button" className="viewer-btn" title={t('ດາວໂຫຼດ')} aria-label={t('ດາວໂຫຼດ {0}', a.file_name)} onClick={() => onDownload(a)}><Download size={18} /></button>
          <button type="button" className="viewer-btn" title={t('ປິດ')} aria-label={t('ປິດ')} onClick={onClose}><X size={20} /></button>
        </div>
      </div>
      <div className="viewer-stage" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
        {error ? <div className="text-white">{error}</div>
          : !url ? <span className="spinner-border text-light" />
          : isImage ? <img src={url} alt={a.file_name} />
          : <iframe src={url} title={a.file_name} />}
      </div>
      {hasPrev && <button type="button" className="viewer-nav prev" aria-label={t('ໜ້າກ່ອນ')} onClick={() => onIndex(index - 1)}><ChevronLeft size={28} /></button>}
      {hasNext && <button type="button" className="viewer-nav next" aria-label={t('ໜ້າຖັດໄປ')} onClick={() => onIndex(index + 1)}><ChevronRight size={28} /></button>}
    </div>
  );
}
