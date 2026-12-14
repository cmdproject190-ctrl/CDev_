import type { ReactNode } from 'react';
import { useLookups } from '../../contexts/LookupsContext';
import { PRIORITIES, PRIORITY_LABEL, STATUSES, STATUS_LABEL } from '../../utils/labels';
import type { CaseFormValues, FormErrors } from '../../utils/validation';
import { FormField } from '../ui/FormField';
import { FunctionPicker } from './FunctionPicker';
import { SearchSelect } from '../ui/SearchSelect';
import { t } from '../../i18n';

interface Props {
  values: CaseFormValues;
  errors: FormErrors<CaseFormValues>;
  onChange: (patch: Partial<CaseFormValues>) => void;
  caseNumber?: string;
  /** แก้ไขเคสเดิม: สถานะและผู้รับผิดชอบเปลี่ยนผ่านปุ่มเฉพาะ เพื่อบันทึกหมายเหตุในประวัติ */
  mode: 'create' | 'edit';
  /** ประเภทเดิมของเคสที่อาจถูกปิดใช้งานไปแล้ว */
  currentCategoryId?: string;
  /** Module / Function เดิมของเคสที่อาจถูกปิดใช้งานไปแล้ว */
  currentModuleId?: string | null;
  currentFunctionId?: string | null;
  /** ບໍລິສັດເດີມຂອງເຄສທີ່ອາດຖືກປິດໃຊ້ງານແລ້ວ */
  currentCompanyId?: string | null;
  disabled?: boolean;
  extra?: ReactNode;
}

export function CaseForm({ values, errors, onChange, caseNumber, mode, currentCategoryId, currentModuleId, currentFunctionId, currentCompanyId, disabled, extra }: Props) {
  const { categories, activeMembers, departmentOptions, companies } = useLookups();
  const companyOptions = companies
    .filter((c) => c.is_active || c.id === currentCompanyId)
    .map((c) => ({ value: c.id, label: c.name, inactive: !c.is_active }));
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
        <FormField label={t('ລະຫັດເຄສ')} htmlFor="f-case-number">
          <input id="f-case-number" className="form-control" value={caseNumber ?? t('ສ້າງອັດຕະໂນມັດເມື່ອບັນທຶກ')} readOnly disabled />
        </FormField>
      </div>
      <div className="col-md-4">
        <FormField label={t('ວັນທີຮັບເລື່ອງ')} htmlFor="f-received_date" required error={errors.received_date}>
          <input type="date" className={cls('received_date')} {...field('received_date')} />
        </FormField>
      </div>
      <div className="col-md-4">
        <FormField label={t('ວັນທີກຳນົດສຳເລັດ')} htmlFor="f-due_date" error={errors.due_date}>
          <input type="date" className={cls('due_date')} min={values.received_date || undefined} {...field('due_date')} />
        </FormField>
      </div>

      <div className="col-12">
        <FormField label={t('ຫົວຂໍ້ເລື່ອງ')} htmlFor="f-title" required error={errors.title}>
          <input className={cls('title')} maxLength={200} placeholder={t('ສະຫຼຸບບັນຫາ ຫຼື ຄຳຮ້ອງສັ້ນໆ')} {...field('title')} />
        </FormField>
      </div>

      <div className="col-md-6">
        <FormField label={t('ປະເພດເຄສ')} htmlFor="f-category_id" required error={errors.category_id}>
          <select className={cls('category_id', 'form-select')} {...field('category_id')}>
            <option value="">{t('— ເລືອກປະເພດ —')}</option>
            {catOptions.map((c) => <option key={c.id} value={c.id}>{c.name}{c.is_active ? '' : t(' (ປິດໃຊ້ງານ)')}</option>)}
          </select>
        </FormField>
      </div>
      <div className="col-md-6">
        <FormField label={t('ລະດັບຄວາມສຳຄັນ')} htmlFor="f-priority" required error={errors.priority}>
          <select className={cls('priority', 'form-select')} {...field('priority')}>
            {PRIORITIES.map((p) => <option key={p} value={p}>{PRIORITY_LABEL[p]}</option>)}
          </select>
        </FormField>
      </div>

      <div className="col-12">
        <FormField label="Module / Function" htmlFor="f-function" error={errors.function_id ?? errors.module_id}
          hint={t('ພິມຊື່ເມນູ ຫຼື ຊື່ Module ເພື່ອຄົ້ນຫາ (ບໍ່ບັງຄັບ)')}>
          <FunctionPicker id="f-function" moduleId={values.module_id} functionId={values.function_id}
            currentModuleId={currentModuleId} currentFunctionId={currentFunctionId} disabled={disabled}
            invalid={!!(errors.function_id || errors.module_id)} onChange={onChange} />
        </FormField>
      </div>

      <div className="col-md-6">
        <FormField label={t('ຊື່ຜູ້ແຈ້ງ')} htmlFor="f-reporter_name" required error={errors.reporter_name}>
          <input className={cls('reporter_name')} maxLength={120} {...field('reporter_name')} />
        </FormField>
      </div>
      <div className="col-md-6">
        <FormField label={t('ໜ່ວຍງານ/ພະແນກ')} htmlFor="f-department" error={errors.department}>
          <SearchSelect id="f-department" label={t('ໜ່ວຍງານ/ພະແນກ')} value={values.department}
            options={departmentOptions(values.department).map((d) => ({ value: d, label: d }))}
            placeholder={t('ພິມຄົ້ນຫາໜ່ວຍງານ ເຊັ່ນ Finance, IT')} disabled={disabled} invalid={!!errors.department}
            onChange={(v) => onChange({ department: v })} />
        </FormField>
      </div>
      <div className="col-12">
        <FormField label={t('BU & ບໍລິສັດ')} htmlFor="f-company_id" error={errors.company_id}>
          <SearchSelect id="f-company_id" label={t('BU & ບໍລິສັດ')} value={values.company_id} options={companyOptions}
            placeholder={t('ພິມຄົ້ນຫາຊື່ບໍລິສັດ ເຊັ່ນ AIF, Lao, Boss')} disabled={disabled} invalid={!!errors.company_id}
            onChange={(v) => onChange({ company_id: v })} />
        </FormField>
      </div>

      {mode === 'create' && (
        <>
          <div className="col-md-6">
            <FormField label={t('ຜູ້ຮັບຜິດຊອບ')} htmlFor="f-assigned_to" error={errors.assigned_to}>
              <select className={cls('assigned_to', 'form-select')} {...field('assigned_to')}>
                <option value="">{t('— ຍັງບໍ່ມອບໝາຍ —')}</option>
                {activeMembers.map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}
              </select>
            </FormField>
          </div>
          <div className="col-md-6">
            <FormField label={t('ສະຖານະ')} htmlFor="f-status" required error={errors.status}>
              <select className={cls('status', 'form-select')} {...field('status')}>
                {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
              </select>
            </FormField>
          </div>
        </>
      )}

      <div className="col-12">
        <FormField label={t('ລາຍລະອຽດ')} htmlFor="f-description" error={errors.description}>
          <textarea className={cls('description')} rows={4} maxLength={10000} {...field('description')} />
        </FormField>
      </div>
      <div className="col-12">
        <FormField label={t('ແນວທາງແກ້ໄຂ')} htmlFor="f-resolution" error={errors.resolution}>
          <textarea className={cls('resolution')} rows={3} maxLength={10000} {...field('resolution')} />
        </FormField>
      </div>
      <div className="col-12">
        <FormField label={t('ໝາຍເຫດ')} htmlFor="f-note" error={errors.note}>
          <textarea className={cls('note')} rows={2} maxLength={5000} {...field('note')} />
        </FormField>
      </div>
      {extra}
    </div>
  );
}
