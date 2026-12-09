import { useRef } from 'react';
import { Paperclip, X } from 'lucide-react';
import { ACCEPT_ATTR, ALLOWED_TYPES, checkFile } from '../../utils/files';
import { formatBytes } from '../../utils/format';

interface Props {
  files: File[];
  onChange: (files: File[]) => void;
  onReject: (messages: string[]) => void;
  maxBytes: number;
  disabled?: boolean;
}

export function FilePicker({ files, onChange, onReject, maxBytes, disabled }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const add = (list: FileList | null) => {
    if (!list) return;
    const ok: File[] = [];
    const bad: string[] = [];
    for (const f of Array.from(list)) {
      const err = checkFile(f, maxBytes);
      if (err) bad.push(err);
      else ok.push(f);
    }
    if (bad.length) onReject(bad);
    onChange([...files, ...ok].slice(0, 10));
    if (input.current) input.current.value = '';
  };
  return (
    <div>
      <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => input.current?.click()} disabled={disabled}>
        <Paperclip size={14} className="me-1" />ເລືອກໄຟລ໌
      </button>
      <input ref={input} type="file" multiple hidden accept={ACCEPT_ATTR} onChange={(e) => add(e.target.files)} />
      <div className="form-text">
        ຮອງຮັບ {Array.from(new Set(Object.values(ALLOWED_TYPES))).join(', ')} ຂະໜາດບໍ່ເກີນ {Math.round(maxBytes / 1024 / 1024)} MB ຕໍ່ໄຟລ໌ ສູງສຸດ 10 ໄຟລ໌
      </div>
      {files.length > 0 && (
        <ul className="list-group list-group-flush mt-2 border rounded">
          {files.map((f, i) => (
            <li key={`${f.name}-${i}`} className="list-group-item d-flex align-items-center gap-2 small">
              <Paperclip size={14} className="text-secondary" />
              <span className="text-truncate flex-grow-1">{f.name}</span>
              <span className="text-secondary text-nowrap">{formatBytes(f.size)}</span>
              <button type="button" className="btn-close-plain" aria-label={`ເອົາ ${f.name} ອອກ`} disabled={disabled}
                onClick={() => onChange(files.filter((_, j) => j !== i))}><X size={14} /></button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
