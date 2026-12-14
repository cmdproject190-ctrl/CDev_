import { Ban, Check } from 'lucide-react';
import type { CaseHistoryRow, CaseStatus } from '../../types/database';
import { STATUS_LABEL } from '../../utils/labels';
import { formatDate } from '../../utils/format';
import { t } from '../../i18n';

const FLOW: CaseStatus[] = ['new', 'pending', 'in_progress', 'resolved', 'closed'];

/** ວັນທີ່ເຄສເຂົ້າສູ່ແຕ່ລະສະຖານະ (ຄັ້ງຫຼ້າສຸດ) ຈາກປະຫວັດ */
export function statusDates(createdAt: string, history: CaseHistoryRow[]): Partial<Record<CaseStatus, string>> {
  const out: Partial<Record<CaseStatus, string>> = { new: createdAt };
  for (const h of [...history].sort((a, b) => a.created_at.localeCompare(b.created_at))) {
    const s = h.action === 'status_changed' ? (h.new_value as { status?: CaseStatus } | null)?.status : undefined;
    if (s) out[s] = h.created_at;
  }
  return out;
}

/** ແຖບຄວາມຄືບໜ້າ: ເຄສໃໝ່ → ລໍຖ້າ → ກຳລັງດຳເນີນການ → ແກ້ໄຂແລ້ວ → ປິດເຄສ */
export function StatusStepper({ status, createdAt, history }: { status: CaseStatus; createdAt: string; history: CaseHistoryRow[] }) {
  const dates = statusDates(createdAt, history);
  if (status === 'rejected') {
    return (
      <div className="stepper-rejected mb-3" role="status">
        <Ban size={16} aria-hidden="true" />
        <span><strong>{STATUS_LABEL.rejected}</strong>{dates.rejected ? ` · ${formatDate(dates.rejected)}` : ''}</span>
      </div>
    );
  }
  const current = FLOW.indexOf(status);
  return (
    <ol className="stepper mb-3" aria-label={t('ຄວາມຄືບໜ້າ')}>
      {FLOW.map((s, i) => {
        const state = i < current ? 'done' : i === current ? 'current' : 'todo';
        return (
          <li key={s} className={`stepper-step ${state}`} aria-current={state === 'current' ? 'step' : undefined}>
            <span className="stepper-bar" aria-hidden="true" />
            <span className="stepper-label">
              {state === 'done' && <Check size={13} aria-hidden="true" />}
              {STATUS_LABEL[s]}
            </span>
            <span className="stepper-date">
              {state === 'current' ? t('ຕອນນີ້') : ''}
              {state !== 'todo' && dates[s] ? `${state === 'current' ? ' · ' : ''}${formatDate(dates[s])}` : ''}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
