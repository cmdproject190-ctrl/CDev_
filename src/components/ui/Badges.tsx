import { AlertCircle } from 'lucide-react';
import type { CaseStatus, Priority, Role } from '../../types/database';
import { PRIORITY_BADGE, PRIORITY_LABEL, ROLE_LABEL, STATUS_BADGE, STATUS_LABEL } from '../../utils/labels';
import { t } from '../../i18n';

export function StatusBadge({ status }: { status: CaseStatus }) {
  return <span className={STATUS_BADGE[status]}>{STATUS_LABEL[status]}</span>;
}

export function PriorityBadge({ priority }: { priority: Priority }) {
  return <span className={PRIORITY_BADGE[priority]}>{PRIORITY_LABEL[priority]}</span>;
}

export function OverdueBadge() {
  return (
    <span className="badge-overdue" title={t('ກາຍກຳນົດ')}>
      <AlertCircle size={12} aria-hidden="true" />{t('ກາຍກຳນົດ')}
    </span>
  );
}

export function RoleBadge({ role }: { role: Role }) {
  return <span className={role === 'admin' ? 'badge-role badge-role-admin' : 'badge-role'}>{ROLE_LABEL[role]}</span>;
}
