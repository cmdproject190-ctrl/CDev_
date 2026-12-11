import { useState, type FormEvent } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { validatePassword } from '../utils/validation';
import { toThaiError } from '../utils/errors';
import { Modal } from './ui/Modal';
import { FormField } from './ui/FormField';
import { InlineError } from './ui/States';
import { t } from '../i18n';

export function ChangePasswordModal({ onClose }: { onClose: () => void }) {
  const { profile } = useAuth();
  const toast = useToast();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const pwErr = validatePassword(next);
    if (pwErr) return setError(pwErr);
    if (next !== confirm) return setError(t('ລະຫັດຜ່ານໃໝ່ທັງສອງຊ່ອງບໍ່ກົງກັນ'));
    if (next === current) return setError(t('ລະຫັດຜ່ານໃໝ່ຕ້ອງບໍ່ຊ້ຳກັບລະຫັດຜ່ານເດີມ'));
    setBusy(true);
    setError(null);
    try {
      // ยืนยันรหัสผ่านเดิมก่อน
      const { error: reauth } = await supabase.auth.signInWithPassword({ email: profile!.email, password: current });
      if (reauth) throw new Error(t('ລະຫັດຜ່ານເດີມບໍ່ຖືກຕ້ອງ'));
      const { error: upd } = await supabase.auth.updateUser({ password: next });
      if (upd) throw upd;
      toast.success(t('ປ່ຽນລະຫັດຜ່ານຮຽບຮ້ອຍແລ້ວ'));
      onClose();
    } catch (err) {
      setError(err instanceof Error && err.message.startsWith(t('ລະຫັດຜ່ານ')) ? err.message : toThaiError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={t('ປ່ຽນລະຫັດຜ່ານ')} onClose={onClose} busy={busy} size="sm"
      footer={(
        <>
          <button type="button" className="btn btn-light" onClick={onClose} disabled={busy}>{t('ຍົກເລີກ')}</button>
          <button type="submit" form="pw-form" className="btn btn-primary" disabled={busy}>
            {busy && <span className="spinner-border spinner-border-sm me-2" />}{t('ບັນທຶກ')}
          </button>
        </>
      )}>
      <form id="pw-form" onSubmit={submit} noValidate>
        <InlineError error={error} />
        <FormField label={t('ລະຫັດຜ່ານເດີມ')} htmlFor="pw-current" required>
          <input id="pw-current" type="password" className="form-control" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
        </FormField>
        <FormField label={t('ລະຫັດຜ່ານໃໝ່')} htmlFor="pw-new" required hint={t('8–72 ຕົວອັກສອນ ມີທັງຕົວອັກສອນ ແລະ ຕົວເລກ')}>
          <input id="pw-new" type="password" className="form-control" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
        </FormField>
        <FormField label={t('ຢືນຢັນລະຫັດຜ່ານໃໝ່')} htmlFor="pw-confirm" required className="mb-0">
          <input id="pw-confirm" type="password" className="form-control" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        </FormField>
      </form>
    </Modal>
  );
}
