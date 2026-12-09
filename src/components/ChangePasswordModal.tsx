import { useState, type FormEvent } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { validatePassword } from '../utils/validation';
import { toThaiError } from '../utils/errors';
import { Modal } from './ui/Modal';
import { FormField } from './ui/FormField';
import { InlineError } from './ui/States';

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
    if (next !== confirm) return setError('รหัสผ่านใหม่ทั้งสองช่องไม่ตรงกัน');
    if (next === current) return setError('รหัสผ่านใหม่ต้องไม่ซ้ำกับรหัสผ่านเดิม');
    setBusy(true);
    setError(null);
    try {
      // ยืนยันรหัสผ่านเดิมก่อน
      const { error: reauth } = await supabase.auth.signInWithPassword({ email: profile!.email, password: current });
      if (reauth) throw new Error('รหัสผ่านเดิมไม่ถูกต้อง');
      const { error: upd } = await supabase.auth.updateUser({ password: next });
      if (upd) throw upd;
      toast.success('เปลี่ยนรหัสผ่านเรียบร้อยแล้ว');
      onClose();
    } catch (err) {
      setError(err instanceof Error && err.message.startsWith('รหัสผ่าน') ? err.message : toThaiError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="เปลี่ยนรหัสผ่าน" onClose={onClose} busy={busy} size="sm"
      footer={(
        <>
          <button type="button" className="btn btn-light" onClick={onClose} disabled={busy}>ยกเลิก</button>
          <button type="submit" form="pw-form" className="btn btn-primary" disabled={busy}>
            {busy && <span className="spinner-border spinner-border-sm me-2" />}บันทึก
          </button>
        </>
      )}>
      <form id="pw-form" onSubmit={submit} noValidate>
        <InlineError error={error} />
        <FormField label="รหัสผ่านเดิม" htmlFor="pw-current" required>
          <input id="pw-current" type="password" className="form-control" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
        </FormField>
        <FormField label="รหัสผ่านใหม่" htmlFor="pw-new" required hint="8–72 ตัวอักษร มีทั้งตัวอักษรและตัวเลข">
          <input id="pw-new" type="password" className="form-control" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
        </FormField>
        <FormField label="ยืนยันรหัสผ่านใหม่" htmlFor="pw-confirm" required className="mb-0">
          <input id="pw-confirm" type="password" className="form-control" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        </FormField>
      </form>
    </Modal>
  );
}
