import { Search, X } from 'lucide-react';
import { useLookups } from '../../contexts/LookupsContext';
import type { CaseFilters as Filters } from '../../services/cases';
import { PRIORITIES, PRIORITY_LABEL, STATUSES, STATUS_LABEL } from '../../utils/labels';
import { t } from '../../i18n';

interface Props {
  value: Filters;
  onChange: (f: Filters) => void;
}

export function CaseFilters({ value, onChange }: Props) {
  const { categories, members, modules, companies } = useLookups();
  const set = (patch: Partial<Filters>) => onChange({ ...value, ...patch });
  const active = Object.entries(value).some(([k, v]) => k !== 'q' && !!v);

  return (
    <div className="filter-bar">
      <div className="input-group search-input">
        <span className="input-group-text bg-white"><Search size={16} aria-hidden="true" /></span>
        <input
          type="search"
          className="form-control"
          placeholder={t('ຄົ້ນຫາລະຫັດເຄສ ຫົວຂໍ້ເລື່ອງ ຜູ້ແຈ້ງ ໜ່ວຍງານ ປະເພດ ຜູ້ຮັບຜິດຊອບ')}
          aria-label={t('ຄົ້ນຫາ')}
          value={value.q ?? ''}
          onChange={(e) => set({ q: e.target.value })}
        />
      </div>
      <div className="filter-row">
        <select className="form-select form-select-sm" aria-label={t('ສະຖານະ')} value={value.status ?? ''} onChange={(e) => set({ status: e.target.value as Filters['status'] })}>
          <option value="">{t('ທຸກສະຖານະ')}</option>
          {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
        </select>
        <select className="form-select form-select-sm" aria-label={t('ລະດັບຄວາມສຳຄັນ')} value={value.priority ?? ''} onChange={(e) => set({ priority: e.target.value as Filters['priority'] })}>
          <option value="">{t('ທຸກລະດັບຄວາມສຳຄັນ')}</option>
          {PRIORITIES.map((p) => <option key={p} value={p}>{PRIORITY_LABEL[p]}</option>)}
        </select>
        <select className="form-select form-select-sm" aria-label={t('ປະເພດເຄສ')} value={value.categoryId ?? ''} onChange={(e) => set({ categoryId: e.target.value })}>
          <option value="">{t('ທຸກປະເພດ')}</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <select className="form-select form-select-sm" aria-label={t('BU & ບໍລິສັດ')} value={value.companyId ?? ''} onChange={(e) => set({ companyId: e.target.value })}>
          <option value="">{t('ທຸກບໍລິສັດ')}</option>
          {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <select className="form-select form-select-sm" aria-label="Module" value={value.moduleId ?? ''} onChange={(e) => set({ moduleId: e.target.value })}>
          <option value="">{t('ທຸກ Module')}</option>
          {modules.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
        <select className="form-select form-select-sm" aria-label={t('ຜູ້ຮັບຜິດຊອບ')} value={value.assignedTo ?? ''} onChange={(e) => set({ assignedTo: e.target.value })}>
          <option value="">{t('ຜູ້ຮັບຜິດຊອບທັງໝົດ')}</option>
          <option value="none">{t('ຍັງບໍ່ມອບໝາຍ')}</option>
          {members.map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}
        </select>
        <div className="d-flex align-items-center gap-1">
          <input type="date" className="form-control form-control-sm" aria-label={t('ຮັບເລື່ອງຕັ້ງແຕ່')} value={value.from ?? ''} onChange={(e) => set({ from: e.target.value })} />
          <span className="text-secondary small">{t('ເຖິງ')}</span>
          <input type="date" className="form-control form-control-sm" aria-label={t('ຮັບເລື່ອງເຖິງ')} value={value.to ?? ''} min={value.from || undefined} onChange={(e) => set({ to: e.target.value })} />
        </div>
        <div className="form-check form-switch m-0 d-flex align-items-center gap-2">
          <input id="f-overdue" className="form-check-input m-0" type="checkbox" checked={!!value.overdueOnly} onChange={(e) => set({ overdueOnly: e.target.checked })} />
          <label htmlFor="f-overdue" className="form-check-label small text-nowrap">{t('ສະເພາະກາຍກຳນົດ')}</label>
        </div>
        {active && (
          <button type="button" className="btn btn-sm btn-link text-decoration-none" onClick={() => onChange({ q: value.q })}>
            <X size={14} />{t('ລ້າງຕົວກອງ')}
          </button>
        )}
      </div>
    </div>
  );
}
