import { useEffect, useId, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { t } from '../../i18n';

interface Props {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg';
  /** ป้องกันการปิดระหว่างบันทึก */
  busy?: boolean;
}

export function Modal({ title, onClose, children, footer, size = 'md', busy }: Props) {
  const titleId = useId();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    const first = ref.current?.querySelector<HTMLElement>('input, select, textarea, button:not(.modal-x)');
    first?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose();
    };
    document.addEventListener('keydown', onKey);
    document.body.classList.add('modal-open-lock');
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.classList.remove('modal-open-lock');
      prev?.focus?.();
    };
  }, [onClose, busy]);

  return (
    <div className="app-modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <div ref={ref} className={`app-modal app-modal-${size}`} role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <div className="app-modal-header">
          <h2 id={titleId} className="h6 mb-0">{title}</h2>
          <button type="button" className="btn-close-plain modal-x" aria-label={t('ປິດ')} onClick={onClose} disabled={busy}><X size={18} /></button>
        </div>
        <div className="app-modal-body">{children}</div>
        {footer && <div className="app-modal-footer">{footer}</div>}
      </div>
    </div>
  );
}

interface ConfirmProps {
  title: string;
  message: ReactNode;
  confirmLabel?: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

export function ConfirmDialog({ title, message, confirmLabel = t('ຢືນຢັນ'), danger, busy, onConfirm, onClose }: ConfirmProps) {
  return (
    <Modal
      title={title}
      onClose={onClose}
      busy={busy}
      size="sm"
      footer={(
        <>
          <button type="button" className="btn btn-light" onClick={onClose} disabled={busy}>{t('ຍົກເລີກ')}</button>
          <button type="button" className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`} onClick={onConfirm} disabled={busy}>
            {busy && <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />}{confirmLabel}
          </button>
        </>
      )}
    >
      <div>{message}</div>
    </Modal>
  );
}
