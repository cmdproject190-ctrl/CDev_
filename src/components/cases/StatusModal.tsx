import { useState } from 'react';
import type { CaseRow, CaseStatus } from '../../types/database';
import { STATUSES, STATUS_LABEL } from '../../utils/labels';
import { changeStatus } from '../../services/cases';
import { useToast } from '../../contexts/ToastContext';
import { Modal } from '../ui/Modal';
import { FormField } from '../ui/FormField';
import { InlineError } from '../ui/States';
import { t } from '../../i18n';

// ซ่อน 'ปิดเคส' และ 'ไม่รับดำเนินการ' จากตัวเลือกเปลี่ยนสถานะ (สถานะยังมีอยู่ในระบบ เคสเดิมแสดงได้ตามปกติ)
const HIDDEN: CaseStatus[] = ['closed', 'rejected'];

export function StatusModal({ kase, onClose, onDone }: { kase: CaseRow; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [status, setStatus] = useState<CaseStatus>(kase.status);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const needsNote = status === 'rejected' || status === 'closed';

  const save = async () => {
    if (status === kase.status) return setError(t('ກະລຸນາເລືອກສະຖານະໃໝ່'));
    if (needsNote && !note.trim()) return setError(t('ກະລຸນາລະບຸໝາຍເຫດສຳລັບການປິດເຄສ ຫຼື ບໍ່ຮັບດຳເນີນການ'));
    setBusy(true);
    setError(null);
    try {
      await changeStatus(kase.id, status, note, kase.updated_at);
      toast.success(t('ປ່ຽນສະຖານະເປັນ "{0}" ແລ້ວ', STATUS_LABEL[status]));
      onDone();
    } catch (e) {
      setError(e);
      setBusy(false);
    }
  };

  return (
    <Modal title={t('ປ່ຽນສະຖານະ {0}', kase.case_number)} onClose={onClose} busy={busy}
      footer={(
        <>
          <button type="button" className="btn btn-light" onClick={onClose} disabled={busy}>{t('ຍົກເລີກ')}</button>
          <button type="button" className="btn btn-primary" onClick={save} disabled={busy}>
            {busy && <span className="spinner-border spinner-border-sm me-2" />}{t('ບັນທຶກ')}
          </button>
        </>
      )}>
      <InlineError error={error} />
      <div className="mb-3 small">{t('ສະຖານະປັດຈຸບັນ:')} <strong>{STATUS_LABEL[kase.status]}</strong></div>
      <FormField label={t('ສະຖານະໃໝ່')} htmlFor="st-new" required>
        <select id="st-new" className="form-select" value={status} onChange={(e) => setStatus(e.target.value as CaseStatus)}>
          {STATUSES.filter((s) => !HIDDEN.includes(s) || s === kase.status).map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
        </select>
      </FormField>
      <FormField label={t('ໝາຍເຫດ')} htmlFor="st-note" required={needsNote} hint={t('ຈະຖືກບັນທຶກໃນປະຫວັດການດຳເນີນງານ')} className="mb-0">
        <textarea id="st-note" className="form-control" rows={3} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} />
      </FormField>
    </Modal>
  );
}
