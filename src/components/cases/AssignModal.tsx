import { useState } from 'react';
import type { CaseRow } from '../../types/database';
import { assignCase } from '../../services/cases';
import { useLookups } from '../../contexts/LookupsContext';
import { useToast } from '../../contexts/ToastContext';
import { Modal } from '../ui/Modal';
import { FormField } from '../ui/FormField';
import { InlineError } from '../ui/States';
import { t } from '../../i18n';

export function AssignModal({ kase, onClose, onDone }: { kase: CaseRow; onClose: () => void; onDone: () => void }) {
  const { activeMembers, memberName } = useLookups();
  const toast = useToast();
  const [assignee, setAssignee] = useState(kase.assigned_to ?? '');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const save = async () => {
    if ((assignee || null) === kase.assigned_to) return setError(t('ກະລຸນາເລືອກຜູ້ຮັບຜິດຊອບຄົນໃໝ່'));
    setBusy(true);
    setError(null);
    try {
      await assignCase(kase.id, assignee || null, note, kase.updated_at);
      toast.success(assignee ? t('ມອບໝາຍໃຫ້ {0} ແລ້ວ', memberName(assignee)) : t('ຍົກເລີກການມອບໝາຍແລ້ວ'));
      onDone();
    } catch (e) {
      setError(e);
      setBusy(false);
    }
  };

  return (
    <Modal title={t('ມອບໝາຍຜູ້ຮັບຜິດຊອບ {0}', kase.case_number)} onClose={onClose} busy={busy}
      footer={(
        <>
          <button type="button" className="btn btn-light" onClick={onClose} disabled={busy}>{t('ຍົກເລີກ')}</button>
          <button type="button" className="btn btn-primary" onClick={save} disabled={busy}>
            {busy && <span className="spinner-border spinner-border-sm me-2" />}{t('ບັນທຶກ')}
          </button>
        </>
      )}>
      <InlineError error={error} />
      <div className="mb-3 small">{t('ຜູ້ຮັບຜິດຊອບປັດຈຸບັນ:')} <strong>{kase.assigned_to ? memberName(kase.assigned_to) : t('ຍັງບໍ່ມອບໝາຍ')}</strong></div>
      <FormField label={t('ຜູ້ຮັບຜິດຊອບໃໝ່')} htmlFor="as-new">
        <select id="as-new" className="form-select" value={assignee} onChange={(e) => setAssignee(e.target.value)}>
          <option value="">{t('— ຍົກເລີກການມອບໝາຍ —')}</option>
          {activeMembers.map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}
        </select>
      </FormField>
      <FormField label={t('ໝາຍເຫດ')} htmlFor="as-note" hint={t('ຈະຖືກບັນທຶກໃນປະຫວັດການດຳເນີນງານ')} className="mb-0">
        <textarea id="as-note" className="form-control" rows={2} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} />
      </FormField>
    </Modal>
  );
}
