import { Search, X } from 'lucide-react';
import { useLookups } from '../../contexts/LookupsContext';
import type { CaseFilters as Filters } from '../../services/cases';
import { PRIORITIES, PRIORITY_LABEL, STATUSES, STATUS_LABEL } from '../../utils/labels';

interface Props {
  value: Filters;
  onChange: (f: Filters) => void;
}

export function CaseFilters({ value, onChange }: Props) {
  const { categories, members } = useLookups();
  const set = (patch: Partial<Filters>) => onChange({ ...value, ...patch });
  const active = Object.entries(value).some(([k, v]) => k !== 'q' && !!v);

  return (
    <div className="filter-bar">
      <div className="input-group search-input">
        <span className="input-group-text bg-white"><Search size={16} aria-hidden="true" /></span>
        <input
          type="search"
          className="form-control"
          placeholder="ค้นหารหัสเคส ชื่อเรื่อง ผู้แจ้ง หน่วยงาน ประเภท ผู้รับผิดชอบ"
          aria-label="ค้นหา"
          value={value.q ?? ''}
          onChange={(e) => set({ q: e.target.value })}
        />
      </div>
      <div className="filter-row">
        <select className="form-select form-select-sm" aria-label="สถานะ" value={value.status ?? ''} onChange={(e) => set({ status: e.target.value as Filters['status'] })}>
          <option value="">ทุกสถานะ</option>
          {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
        </select>
        <select className="form-select form-select-sm" aria-label="ระดับความสำคัญ" value={value.priority ?? ''} onChange={(e) => set({ priority: e.target.value as Filters['priority'] })}>
          <option value="">ทุกระดับความสำคัญ</option>
          {PRIORITIES.map((p) => <option key={p} value={p}>{PRIORITY_LABEL[p]}</option>)}
        </select>
        <select className="form-select form-select-sm" aria-label="ประเภทเคส" value={value.categoryId ?? ''} onChange={(e) => set({ categoryId: e.target.value })}>
          <option value="">ทุกประเภท</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <select className="form-select form-select-sm" aria-label="ผู้รับผิดชอบ" value={value.assignedTo ?? ''} onChange={(e) => set({ assignedTo: e.target.value })}>
          <option value="">ผู้รับผิดชอบทั้งหมด</option>
          <option value="none">ยังไม่มอบหมาย</option>
          {members.map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}
        </select>
        <div className="d-flex align-items-center gap-1">
          <input type="date" className="form-control form-control-sm" aria-label="รับเรื่องตั้งแต่" value={value.from ?? ''} onChange={(e) => set({ from: e.target.value })} />
          <span className="text-secondary small">ถึง</span>
          <input type="date" className="form-control form-control-sm" aria-label="รับเรื่องถึง" value={value.to ?? ''} min={value.from || undefined} onChange={(e) => set({ to: e.target.value })} />
        </div>
        <div className="form-check form-switch m-0 d-flex align-items-center gap-2">
          <input id="f-overdue" className="form-check-input m-0" type="checkbox" checked={!!value.overdueOnly} onChange={(e) => set({ overdueOnly: e.target.checked })} />
          <label htmlFor="f-overdue" className="form-check-label small text-nowrap">เฉพาะเกินกำหนด</label>
        </div>
        {active && (
          <button type="button" className="btn btn-sm btn-link text-decoration-none" onClick={() => onChange({ q: value.q })}>
            <X size={14} />ล้างตัวกรอง
          </button>
        )}
      </div>
    </div>
  );
}
