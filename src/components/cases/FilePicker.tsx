import { useEffect, useRef, useState, type DragEvent } from 'react';
import { ClipboardPaste, Paperclip, X } from 'lucide-react';
import { ACCEPT_ATTR, ALLOWED_TYPES, checkFile } from '../../utils/files';
import { formatBytes } from '../../utils/format';
import { t } from '../../i18n';

export const MAX_FILES = 10;

interface Props {
  files: File[];
  onChange: (files: File[]) => void;
  onReject: (messages: string[]) => void;
  maxBytes: number;
  disabled?: boolean;
  /**
   * ถ้ากำหนด: ไฟล์ที่ได้จากการวาง (Ctrl+V) หรือลากมาวาง จะถูกส่งมาที่นี่ทันทีแทนการเข้าคิว
   * (ใช้ในหน้ารายละเอียดเคสเพื่ออัปโหลดทันที)
   */
  onInstant?: (files: File[]) => void;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** ตั้งชื่อภาพจาก clipboard ให้อ่านง่าย เช่น screenshot-20261210-143005.png */
export function screenshotName(type: string, d = new Date(), seq = 0): string {
  const ext = type === 'image/jpeg' ? 'jpg' : type === 'image/webp' ? 'webp' : 'png';
  const stamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
  return `screenshot-${stamp}${seq ? `-${seq + 1}` : ''}.${ext}`;
}

function Thumb({ file }: { file: File }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!file.type.startsWith('image/')) return;
    const u = URL.createObjectURL(file);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  return url
    ? <img src={url} alt="" className="file-thumb" />
    : <Paperclip size={14} className="text-secondary flex-shrink-0" />;
}

function isEditable(el: EventTarget | null): boolean {
  const e = el as HTMLElement | null;
  if (!e) return false;
  return e.tagName === 'INPUT' || e.tagName === 'TEXTAREA' || e.isContentEditable;
}

export function FilePicker({ files, onChange, onReject, maxBytes, disabled, onInstant }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const validate = (list: File[]) => {
    const ok: File[] = [];
    const bad: string[] = [];
    for (const f of list) {
      const err = checkFile(f, maxBytes);
      if (err) bad.push(err);
      else ok.push(f);
    }
    if (bad.length) onReject(bad);
    return ok;
  };

  const queue = (list: File[]) => {
    const ok = validate(list);
    const room = MAX_FILES - files.length;
    if (ok.length > room) onReject([t('ແນບໄດ້ສູງສຸດ {0} ໄຟລ໌', MAX_FILES)]);
    if (ok.length && room > 0) onChange([...files, ...ok.slice(0, room)]);
  };

  const receive = (list: File[]) => {
    if (!list.length) return;
    if (onInstant) {
      const ok = validate(list);
      if (ok.length > MAX_FILES) onReject([t('ແນບໄດ້ສູງສຸດ {0} ໄຟລ໌ຕໍ່ຄັ້ງ', MAX_FILES)]);
      if (ok.length) onInstant(ok.slice(0, MAX_FILES));
    } else {
      queue(list);
    }
  };

  // วางภาพจาก clipboard (Ctrl+V) ได้ทั้งหน้า
  const receiveRef = useRef(receive);
  receiveRef.current = receive;
  useEffect(() => {
    if (disabled) return;
    const onPaste = (e: ClipboardEvent) => {
      const dt = e.clipboardData;
      if (!dt) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest?.('[role="dialog"]')) return; // ไม่แย่งการวางใน modal
      const items = Array.from(dt.files);
      if (!items.length) return;
      // มีทั้งข้อความและไฟล์ ขณะพิมพ์อยู่ในช่องข้อความ: ให้วางข้อความตามปกติ
      if (isEditable(target) && dt.types.includes('text/plain')) return;
      e.preventDefault();
      const now = new Date();
      const named = items.map((f, i) => (f.type.startsWith('image/') && (!f.name || /^image\.\w+$/i.test(f.name))
        ? new File([f], screenshotName(f.type, now, i), { type: f.type, lastModified: f.lastModified })
        : f));
      receiveRef.current(named);
    };
    document.addEventListener('paste', onPaste);
    return () => document.removeEventListener('paste', onPaste);
  }, [disabled]);

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    if (!disabled) receive(Array.from(e.dataTransfer.files));
  };

  return (
    <div>
      <div
        className={`file-drop${dragging ? ' dragging' : ''}${disabled ? ' disabled' : ''}`}
        onDragOver={(e) => { if (disabled || !e.dataTransfer.types.includes('Files')) return; e.preventDefault(); setDragging(true); }}
        onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragging(false); }}
        onDrop={onDrop}
      >
        <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => input.current?.click()} disabled={disabled}>
          <Paperclip size={14} className="me-1" />{t('ເລືອກໄຟລ໌')}
        </button>
        <span className="file-drop-hint">
          <ClipboardPaste size={14} className="me-1" aria-hidden="true" />
          {t('ຫຼື ແຄັບໜ້າຈໍແລ້ວກົດ')} <kbd>Ctrl</kbd> + <kbd>V</kbd> {t('/ ລາກໄຟລ໌ມາວາງທີ່ນີ້')}
          {onInstant && <span className="text-secondary"> {t('(ອັບໂຫຼດທັນທີ)')}</span>}
        </span>
        <input ref={input} type="file" multiple hidden accept={ACCEPT_ATTR} onChange={(e) => { queue(Array.from(e.target.files ?? [])); e.target.value = ''; }} />
      </div>
      <div className="form-text">
        {t('ຮອງຮັບ')} {Array.from(new Set(Object.values(ALLOWED_TYPES))).join(', ')} {t('ຂະໜາດບໍ່ເກີນ')} {Math.round(maxBytes / 1024 / 1024)} {t('MB ຕໍ່ໄຟລ໌ ສູງສຸດ')} {MAX_FILES} {t('ໄຟລ໌')}
      </div>
      {files.length > 0 && (
        <ul className="list-group list-group-flush mt-2 border rounded">
          {files.map((f, i) => (
            <li key={`${f.name}-${i}`} className="list-group-item d-flex align-items-center gap-2 small">
              <Thumb file={f} />
              <span className="text-truncate flex-grow-1">{f.name}</span>
              <span className="text-secondary text-nowrap">{formatBytes(f.size)}</span>
              <button type="button" className="btn-close-plain" aria-label={t('ເອົາ {0} ອອກ', f.name)} disabled={disabled}
                onClick={() => onChange(files.filter((_, j) => j !== i))}><X size={14} /></button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
