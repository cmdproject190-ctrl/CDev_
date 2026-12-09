import type { ReactNode } from 'react';
import { useLookups } from '../../contexts/LookupsContext';
import { PRIORITIES, PRIORITY_LABEL, STATUSES, STATUS_LABEL } from '../../utils/labels';
import type { CaseFormValues, FormErrors } from '../../utils/validation';
import { FormField } from '../ui/FormField';

interface Props {
  values: CaseFormValues;
  errors: FormErrors<CaseFormValues>;
  onChange: (patch: Partial<CaseFormValues>) => void;
  caseNumber?: string;
  /** แก้ไขเคสเดิม: สถานะและผู้รับผิดชอบเปลี่ยนผ่านปุ่มเฉพาะ เพื่อบันทึกหมายเหตุในประวัติ */
  mode: 'create' | 'edit';
  /** ประเภทเดิมของเคสที่อาจถูกปิดใช้งานไปแล้ว */
  currentCategoryId?: string;
  disabled?: boolean;
  extra?: ReactNode;
}

export function CaseForm({ values, errors, onChange, caseNumber, mode, currentCategoryId, disabled, extra }: Props) {
  const { categories, activeMembers } = useLookups();
  const catOptions = categories.filter((c) => c.is_active || c.id === currentCategoryId);
  const field = (k: keyof CaseFormValues) => ({
    id: `f-${k}`,
    value: values[k],
    disabled,
    'aria-invalid': !!errors[k] || undefined,
    onChange: (e: { target: { value: string } }) => onChange({ [k]: e.target.value }),
  });
  const cls = (k: keyof CaseFormValues, base = 'form-control') => `${base}${errors[k] ? ' is-invalid' : ''}`;

  return (
    <div className="row g-x-3">
      <div className="col-md-4">
        <FormField label="รหัสเคส" htmlFor="f-case-number">
          <input id="f-case-number" className="form-control" value={caseNumber ?? 'สร้างอัตโนมัติเมื่อบันทึก'} readOnly disabled />
        </FormField>
      </div>
      <div className="col-md-4">
        <FormField label="วันที่รับเรื่อง" htmlFor="f-received_date" required error={errors.received_date}>
          <input type="date" className={cls('received_date')} {...field('received_date')} />
        </FormField>
      </div>
      <div className="col-md-4">
        <FormField label="วันที่กำหนดเสร็จ" htmlFor="f-due_date" error={errors.due_date}>
          <input type="date" className={cls('due_date')} min={values.received_date || undefined} {...field('due_date')} />
        </FormField>
      </div>

      <div className="col-12">
        <FormField label="ชื่อเรื่อง" htmlFor="f-title" required error={errors.title}>
          <input className={cls('title')} maxLength={200} placeholder="สรุปปัญหาหรือคำร้องสั้นๆ" {...field('title')} />
        </FormField>
      </div>

      <div className="col-md-6">
        <FormField label="ประเภทเคส" htmlFor="f-category_id" required error={errors.category_id}>
          <select className={cls('category_id', 'form-select')} {...field('category_id')}>
            <option value="">— เลือกประเภท —</option>
            {catOptions.map((c) => <option key={c.id} value={c.id}>{c.name}{c.is_active ? '' : ' (ปิดใช้งาน)'}</option>)}
          </select>
        </FormField>
      </div>
      <div className="col-md-6">
        <FormField label="ระดับความสำคัญ" htmlFor="f-priority" required error={errors.priority}>
          <select className={cls('priority', 'form-select')} {...field('priority')}>
            {PRIORITIES.map((p) => <option key={p} value={p}>{PRIORITY_LABEL[p]}</option>)}
          </select>
        </FormField>
      </div>

      <div className="col-md-6">
        <FormField label="ชื่อผู้แจ้ง" htmlFor="f-reporter_name" required error={errors.reporter_name}>
          <input className={cls('reporter_name')} maxLength={120} {...field('reporter_name')} />
        </FormField>
      </div>
      <div className="col-md-6">
        <FormField label="หน่วยงาน" htmlFor="f-department" error={errors.department}>
          <input className={cls('department')} maxLength={120} {...field('department')} />
        </FormField>
      </div>

      {mode === 'create' && (
        <>
          <div className="col-md-6">
            <FormField label="ผู้รับผิดชอบ" htmlFor="f-assigned_to" error={errors.assigned_to}>
              <select className={cls('assigned_to', 'form-select')} {...field('assigned_to')}>
                <option value="">— ยังไม่มอบหมาย —</option>
                {activeMembers.map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}
              </select>
            </FormField>
          </div>
          <div className="col-md-6">
            <FormField label="สถานะ" htmlFor="f-status" required error={errors.status}>
              <select className={cls('status', 'form-select')} {...field('status')}>
                {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
              </select>
            </FormField>
          </div>
        </>
      )}

      <div className="col-12">
        <FormField label="รายละเอียด" htmlFor="f-description" error={errors.description}>
          <textarea className={cls('description')} rows={4} maxLength={10000} {...field('description')} />
        </FormField>
      </div>
      <div className="col-12">
        <FormField label="แนวทางแก้ไข" htmlFor="f-resolution" error={errors.resolution}>
          <textarea className={cls('resolution')} rows={3} maxLength={10000} {...field('resolution')} />
        </FormField>
      </div>
      <div className="col-12">
        <FormField label="หมายเหตุ" htmlFor="f-note" error={errors.note}>
          <textarea className={cls('note')} rows={2} maxLength={5000} {...field('note')} />
        </FormField>
      </div>
      {extra}
    </div>
  );
}
