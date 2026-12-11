import { AlertTriangle, Inbox, RefreshCw } from 'lucide-react';
import type { ReactNode } from 'react';
import { toThaiError } from '../../utils/errors';
import { t } from '../../i18n';

export function LoadingState({ label = t('ກຳລັງໂຫຼດຂໍ້ມູນ...') }: { label?: string }) {
  return (
    <div className="state-box" role="status">
      <div className="spinner-border spinner-border-sm text-primary" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}

export function EmptyState({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="state-box state-empty">
      <Inbox size={32} strokeWidth={1.5} aria-hidden="true" />
      <div className="fw-semibold">{title}</div>
      {hint && <div className="text-secondary small">{hint}</div>}
      {action}
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  return (
    <div className="state-box state-error" role="alert">
      <AlertTriangle size={28} aria-hidden="true" />
      <div>{toThaiError(error)}</div>
      {onRetry && (
        <button type="button" className="btn btn-sm btn-outline-secondary" onClick={onRetry}>
          <RefreshCw size={14} className="me-1" />{t('ລອງອີກຄັ້ງ')}
        </button>
      )}
    </div>
  );
}

export function InlineError({ error }: { error: unknown }) {
  if (!error) return null;
  return <div className="alert alert-danger py-2 small mb-3" role="alert">{typeof error === 'string' ? error : toThaiError(error)}</div>;
}
