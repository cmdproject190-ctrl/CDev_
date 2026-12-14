import { AlertCircle, ArrowUp, Clock } from 'lucide-react';
import type { CaseStatus, Priority, Role } from '../../types/database';
import { dueInfo } from '../../utils/format';
import { PRIORITY_BADGE, PRIORITY_LABEL, ROLE_LABEL, STATUS_BADGE, STATUS_LABEL } from '../../utils/labels';
import { t } from '../../i18n';

export function StatusBadge({ status }: { status: CaseStatus }) {
  return <span className={STATUS_BADGE[status]}>{STATUS_LABEL[status]}</span>;
}

export function PriorityBadge({ priority }: { priority: Priority }) {
  return (
    <span className={PRIORITY_BADGE[priority]}>
      {(priority === 'high' || priority === 'urgent') && <ArrowUp size={12} strokeWidth={2.5} aria-hidden="true" />}
      {PRIORITY_LABEL[priority]}
    </span>
  );
}

export function OverdueBadge() {
  return (
    <span className="badge-overdue" title={t('ກາຍກຳນົດ')}>
      <AlertCircle size={12} aria-hidden="true" />{t('ກາຍກຳນົດ')}
    </span>
  );
}

/** ເວລາທີ່ເຫຼືອ: "ເກີນ 2 ວັນ" (ແດງ) / "ອີກ 2 ວັນ" (ສົ້ມ ຖ້າ ≤ 3 ວັນ) / "ອີກ 9 ວັນ" (ເທົາ) */
export function DueHint({ due, status }: { due: string | null; status: string }) {
  const info = dueInfo(due, status);
  if (!info) return null;
  if (info.tone === 'over') {
    return <span className="badge-overdue" title={t('ກາຍກຳນົດ')}><AlertCircle size={12} aria-hidden="true" />{info.text}</span>;
  }
  return <span className={`due-hint due-${info.tone}`}><Clock size={12} aria-hidden="true" />{info.text}</span>;
}

export function Avatar({ name }: { name: string }) {
  return <span className="mini-avatar" aria-hidden="true">{name.trim().slice(0, 1)}</span>;
}

export function RoleBadge({ role }: { role: Role }) {
  return <span className={role === 'admin' ? 'badge-role badge-role-admin' : 'badge-role'}>{ROLE_LABEL[role]}</span>;
}
