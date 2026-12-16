import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  FilePlus2, Pencil, ArrowRightLeft, UserCheck, MessageSquare, Paperclip, Trash2, FileX2, ArchiveRestore, Ban, ChevronDown, ChevronUp,
} from 'lucide-react';
import type { CaseHistoryRow, CaseStatus, HistoryAction, Priority } from '../../types/database';
import { useLookups } from '../../contexts/LookupsContext';
import { ACTION_LABEL, FIELD_LABEL, PRIORITY_LABEL, STATUS_LABEL } from '../../utils/labels';
import { formatDate, formatDateTime, formatTime } from '../../utils/format';
import { t } from '../../i18n';

export const HISTORY_ICON: Record<HistoryAction, typeof Pencil> = {
  created: FilePlus2, updated: Pencil, status_changed: ArrowRightLeft, assigned: UserCheck,
  note_added: MessageSquare, attachment_added: Paperclip, attachment_deleted: FileX2, deleted: Trash2,
  restored: ArchiveRestore, purged: Ban, attachment_restored: ArchiveRestore,
};

/** ຊ່ອງຂໍ້ຄວາມຍາວ: ບໍ່ສະແດງເກົ່າ → ໃໝ່ ເຕັມໆ ແຕ່ພັບໄວ້ໃຫ້ກົດເບິ່ງ */
const LONG_TEXT = new Set(['description', 'resolution', 'note']);

function useDisplayValue() {
  const { categories, memberName, moduleName, functionName, companyName } = useLookups();
  return (key: string, v: unknown, full = false): string => {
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
    return !full && s.length > 120 ? `${s.slice(0, 120)}…` : s;
  };
}

function FieldChange({ k, o, n }: { k: string; o: unknown; n: unknown }) {
  const show = useDisplayValue();
  const label = FIELD_LABEL[k] ?? k;
  if (LONG_TEXT.has(k)) {
    return (
      <li>
        <details className="hist-diff">
          <summary><span className="text-secondary">{label}:</span> {t('ແກ້ໄຂຂໍ້ຄວາມ')} <span className="hist-diff-toggle">{t('ເບິ່ງການປ່ຽນແປງ')}</span></summary>
          <div className="hist-diff-old"><span className="hist-diff-tag">{t('ເກົ່າ')}</span>{show(k, o, true)}</div>
          <div className="hist-diff-new"><span className="hist-diff-tag">{t('ໃໝ່')}</span>{show(k, n, true)}</div>
        </details>
      </li>
    );
  }
  return <li><span className="text-secondary">{label}:</span> {show(k, o)} → <strong>{show(k, n)}</strong></li>;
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
          {Object.keys(n).map((k) => <FieldChange key={k} k={k} o={o[k]} n={n[k]} />)}
        </ul>
      );
    case 'attachment_added':
    case 'attachment_deleted':
    case 'attachment_restored':
      return <div className="small">{String((n.file_name ?? o.file_name) ?? '')}</div>;
    case 'created':
      return <div className="small text-secondary">{String(n.title ?? '')}</div>;
    case 'restored':
      return <div className="small text-secondary">{String(n.title ?? '')}</div>;
    case 'deleted':
    case 'purged':
      return <div className="small text-secondary">{String(o.title ?? '')}</div>;
    default:
      return null;
  }
}

/** ການແກ້ໄຂທີ່ຕິດກັນ ຂອງຄົນດຽວກັນ ຫ່າງກັນບໍ່ເກີນນີ້ ຈະລວມເປັນລາຍການດຽວ */
const MERGE_GAP_MS = 60 * 60 * 1000;

/** rows ຮຽງຈາກໃໝ່ຫາເກົ່າ */
export function groupEdits(rows: CaseHistoryRow[]): CaseHistoryRow[][] {
  const out: CaseHistoryRow[][] = [];
  for (const h of rows) {
    const g = out[out.length - 1];
    const prev = g?.[g.length - 1];
    if (prev && h.action === 'updated' && prev.action === 'updated' && h.changed_by === prev.changed_by
      && h.case_id === prev.case_id && !h.note && !prev.note
      && Date.parse(prev.created_at) - Date.parse(h.created_at) <= MERGE_GAP_MS) g.push(h);
    else out.push([h]);
  }
  return out;
}

/** ລວມຫຼາຍການແກ້ໄຂເປັນອັນດຽວ: ຄ່າເກົ່າສຸດ → ຄ່າໃໝ່ສຸດ ຂອງແຕ່ລະຊ່ອງ, ຕັດຊ່ອງທີ່ກັບມາຄືເກົ່າອອກ */
function netChange(group: CaseHistoryRow[]): CaseHistoryRow {
  const o: Record<string, unknown> = {};
  const n: Record<string, unknown> = {};
  for (let i = group.length - 1; i >= 0; i--) {
    const r = group[i];
    for (const k of Object.keys(r.new_value ?? {})) {
      if (!(k in o)) o[k] = r.old_value?.[k];
      n[k] = r.new_value?.[k];
    }
  }
  for (const k of Object.keys(n)) if (JSON.stringify(o[k] ?? null) === JSON.stringify(n[k] ?? null)) { delete o[k]; delete n[k]; }
  return { ...group[0], old_value: o, new_value: n };
}

export function HistoryTimeline({ rows, showCase }: { rows: CaseHistoryRow[]; showCase?: boolean }) {
  const [open, setOpen] = useState<Set<string>>(new Set());
  const toggle = (key: string) => setOpen((s) => {
    const next = new Set(s);
    if (next.has(key)) next.delete(key); else next.add(key);
    return next;
  });
  return (
    <ol className="timeline">
      {groupEdits(rows).map((group) => {
        const h = group[0];
        const Icon = HISTORY_ICON[h.action];
        const many = group.length > 1;
        const expanded = open.has(h.id);
        const oldest = group[group.length - 1].created_at;
        return (
          <li key={h.id} className={`timeline-item tl-${h.action}`}>
            <span className="timeline-icon" aria-hidden="true"><Icon size={14} /></span>
            <div className="timeline-body">
              <div className="d-flex flex-wrap gap-2 align-items-baseline">
                <strong>{h.actor?.full_name ?? t('ລະບົບ')}</strong>
                <span>{many ? t('ແກ້ໄຂຂໍ້ມູນ {0} ຄັ້ງ', group.length) : ACTION_LABEL[h.action]}</span>
                {showCase && (h.case_id
                  ? <Link to={`/cases/${h.case_id}`} className="small">{h.case_number}</Link>
                  : <span className="small text-secondary">{h.case_number}</span>)}
                <span className="small text-secondary ms-auto text-nowrap">
                  {many && formatDate(oldest) === formatDate(h.created_at)
                    ? `${formatDateTime(oldest)}–${formatTime(h.created_at)}`
                    : formatDateTime(h.created_at)}
                </span>
              </div>
              {!many && <HistoryDetail h={h} />}
              {many && !expanded && <HistoryDetail h={netChange(group)} />}
              {many && expanded && (
                <ol className="hist-sub">
                  {group.map((r) => (
                    <li key={r.id}>
                      <span className="small text-secondary">{formatTime(r.created_at)}</span>
                      <HistoryDetail h={r} />
                    </li>
                  ))}
                </ol>
              )}
              {many && (
                <button type="button" className="feed-more" aria-expanded={expanded} onClick={() => toggle(h.id)}>
                  {expanded
                    ? <><ChevronUp size={14} aria-hidden="true" /> {t('ຍຸບລົງ')}</>
                    : <><ChevronDown size={14} aria-hidden="true" /> {t('ເບິ່ງແຕ່ລະຄັ້ງ')}</>}
                </button>
              )}
              {h.note && <div className="timeline-note">{h.note}</div>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
