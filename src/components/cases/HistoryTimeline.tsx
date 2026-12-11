import { Link } from 'react-router-dom';
import {
  FilePlus2, Pencil, ArrowRightLeft, UserCheck, MessageSquare, Paperclip, Trash2, FileX2,
} from 'lucide-react';
import type { CaseHistoryRow, CaseStatus, HistoryAction, Priority } from '../../types/database';
import { useLookups } from '../../contexts/LookupsContext';
import { ACTION_LABEL, FIELD_LABEL, PRIORITY_LABEL, STATUS_LABEL } from '../../utils/labels';
import { formatDate, formatDateTime } from '../../utils/format';
import { t } from '../../i18n';

export const HISTORY_ICON: Record<HistoryAction, typeof Pencil> = {
  created: FilePlus2, updated: Pencil, status_changed: ArrowRightLeft, assigned: UserCheck,
  note_added: MessageSquare, attachment_added: Paperclip, attachment_deleted: FileX2, deleted: Trash2,
};

function useDisplayValue() {
  const { categories, memberName, moduleName, functionName, companyName } = useLookups();
  return (key: string, v: unknown): string => {
    if (v === null || v === undefined || v === '') return t('(ວ່າງ)');
    if (key === 'status') return STATUS_LABEL[v as CaseStatus] ?? String(v);
    if (key === 'priority') return PRIORITY_LABEL[v as Priority] ?? String(v);
    if (key === 'assigned_to') return memberName(String(v));
    if (key === 'category_id') return categories.find((c) => c.id === v)?.name ?? t('ປະເພດທີ່ຖືກລຶບ');
    if (key === 'company_id') return companyName(String(v));
    if (key === 'module_id') return moduleName(String(v));
    if (key === 'function_id') return functionName(String(v));
    if (key.endsWith('_date')) return formatDate(String(v));
    const s = String(v);
    return s.length > 120 ? `${s.slice(0, 120)}…` : s;
  };
}

export function HistoryDetail({ h }: { h: CaseHistoryRow }) {
  const show = useDisplayValue();
  const o = h.old_value ?? {};
  const n = h.new_value ?? {};
  switch (h.action) {
    case 'status_changed':
      return <div>{show('status', o.status)} → <strong>{show('status', n.status)}</strong></div>;
    case 'assigned':
      return <div>{show('assigned_to', o.assigned_to)} → <strong>{show('assigned_to', n.assigned_to)}</strong></div>;
    case 'updated':
      return (
        <ul className="mb-0 ps-3 small">
          {Object.keys(n).map((k) => (
            <li key={k}><span className="text-secondary">{FIELD_LABEL[k] ?? k}:</span> {show(k, o[k])} → <strong>{show(k, n[k])}</strong></li>
          ))}
        </ul>
      );
    case 'attachment_added':
    case 'attachment_deleted':
      return <div className="small">{String((n.file_name ?? o.file_name) ?? '')}</div>;
    case 'created':
      return <div className="small text-secondary">{String(n.title ?? '')}</div>;
    case 'deleted':
      return <div className="small text-secondary">{String(o.title ?? '')}</div>;
    default:
      return null;
  }
}

export function HistoryTimeline({ rows, showCase }: { rows: CaseHistoryRow[]; showCase?: boolean }) {
  return (
    <ol className="timeline">
      {rows.map((h) => {
        const Icon = HISTORY_ICON[h.action];
        return (
          <li key={h.id} className={`timeline-item tl-${h.action}`}>
            <span className="timeline-icon" aria-hidden="true"><Icon size={14} /></span>
            <div className="timeline-body">
              <div className="d-flex flex-wrap gap-2 align-items-baseline">
                <strong>{h.actor?.full_name ?? t('ລະບົບ')}</strong>
                <span>{ACTION_LABEL[h.action]}</span>
                {showCase && (h.case_id
                  ? <Link to={`/cases/${h.case_id}`} className="small">{h.case_number}</Link>
                  : <span className="small text-secondary">{h.case_number}</span>)}
                <span className="small text-secondary ms-auto text-nowrap">{formatDateTime(h.created_at)}</span>
              </div>
              <HistoryDetail h={h} />
              {h.note && <div className="timeline-note">{h.note}</div>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
