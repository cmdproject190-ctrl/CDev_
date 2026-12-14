import type { CaseStatus } from '../../types/database';
import type { CaseFilters as Filters } from '../../services/cases';
import { STATUSES, STATUS_LABEL } from '../../utils/labels';
import { formatNumber } from '../../utils/format';
import { t } from '../../i18n';

const DOT: Record<CaseStatus, string> = {
  new: '#3b82f6', pending: '#d97706', in_progress: '#7c3aed', resolved: '#0f9f6e', closed: '#a1a1aa', rejected: '#e5484d',
};

interface Props {
  value: Filters;
  counts: Record<CaseStatus | 'all' | 'open', number> | null;
  meId?: string;
  onChange: (f: Filters) => void;
}

/** ແຖບສະຖານະ (ພ້ອມຈຳນວນ) + ປຸ່ມກອງດ່ວນ */
export function CaseStatusTabs({ value, counts, meId, onChange }: Props) {
  const set = (patch: Partial<Filters>) => onChange({ ...value, ...patch });
  const tab = (key: CaseStatus | 'open' | '', label: string, n: number | undefined, dot?: string) => {
    const on = (value.status ?? '') === key;
    return (
      <button key={key || 'all'} type="button" role="tab" aria-selected={on} className={`status-tab${on ? ' active' : ''}`} onClick={() => set({ status: key })}>
        {dot && <span className="status-dot" style={{ background: dot }} aria-hidden="true" />}
        {label}
        {n !== undefined && <span className="status-count">{formatNumber(n)}</span>}
      </button>
    );
  };
  const chip = (label: string, on: boolean, patch: Partial<Filters>, tone = '') => (
    <button type="button" className={`quick-chip${tone ? ` quick-chip-${tone}` : ''}${on ? ' active' : ''}`} aria-pressed={on} onClick={() => set(patch)}>{label}</button>
  );

  return (
    <div className="mb-3">
      <div className="status-tabs" role="tablist" aria-label={t('ສະຖານະ')}>
        {tab('', t('ທັງໝົດ'), counts?.all)}
        {tab('open', t('ຍັງຄ້າງ'), counts?.open)}
        {STATUSES.map((s) => tab(s, STATUS_LABEL[s], counts?.[s], DOT[s]))}
      </div>
      <div className="d-flex flex-wrap align-items-center gap-2 mt-2">
        <span className="small text-secondary">{t('ກອງດ່ວນ:')}</span>
        {chip(t('ກາຍກຳນົດ'), !!value.overdueOnly, { overdueOnly: !value.overdueOnly }, 'danger')}
        {chip(t('ຍັງບໍ່ມອບໝາຍ'), value.assignedTo === 'none', { assignedTo: value.assignedTo === 'none' ? '' : 'none' })}
        {meId && chip(t('ເຄສຂອງຂ້ອຍ'), value.assignedTo === meId, { assignedTo: value.assignedTo === meId ? '' : meId })}
      </div>
    </div>
  );
}
