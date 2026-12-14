import { useState, type FormEvent } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { LogIn } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { toThaiError } from '../utils/errors';
import { validateEmail } from '../utils/validation';
import { t } from '../i18n';
import { LangSwitch } from '../components/ui/LangSwitch';

export function LoginPage() {
  const { session, profile, signIn, signOut, notice, profileError, refreshProfile } = useAuth();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (session && profile) {
    const from = (location.state as { from?: string } | null)?.from;
    return <Navigate to={from && from !== '/login' ? from : '/'} replace />;
  }

  // เข้าสู่ระบบสำเร็จแล้ว (มี session) แต่ยังไม่มีโปรไฟล์: กำลังโหลด หรือโหลดไม่สำเร็จ
  if (session && !profile) {
    const raw = profileError ? String((profileError as { message?: string }).message ?? profileError) : '';
    return (
      <div className="login-page">
        <div className="login-card text-center">
          {profileError ? (
            <>
              <div className="alert alert-danger text-start small" role="alert">
                <div className="fw-semibold mb-1">{t('ເຂົ້າສູ່ລະບົບສຳເລັດ ແຕ່ໂຫຼດຂໍ້ມູນຜູ້ໃຊ້ບໍ່ສຳເລັດ')}</div>
                <div>{toThaiError(profileError)}</div>
                <div className="text-secondary mt-2 font-monospace small text-break">{t('ລາຍລະອຽດ:')} {raw}</div>
              </div>
              <div className="d-flex gap-2 justify-content-center">
                <button type="button" className="btn btn-primary" onClick={() => void refreshProfile()}>{t('ລອງອີກຄັ້ງ')}</button>
                <button type="button" className="btn btn-light" onClick={() => void signOut()}>{t('ອອກຈາກລະບົບ')}</button>
              </div>
            </>
          ) : (
            <div className="d-flex align-items-center justify-content-center gap-2 py-4" role="status">
              <span className="spinner-border spinner-border-sm text-primary" />{t('ກຳລັງໂຫຼດຂໍ້ມູນຜູ້ໃຊ້...')}
            </div>
          )}
        </div>
      </div>
    );
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const emailErr = validateEmail(email);
    if (emailErr) return setError(emailErr);
    if (!password) return setError(t('ກະລຸນາປ້ອນລະຫັດຜ່ານ'));
    setBusy(true);
    setError(null);
    try {
      await signIn(email, password);
    } catch (err) {
      setError(toThaiError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login-page">
      <form className="login-card" onSubmit={submit} noValidate>
        <div className="d-flex justify-content-end"><LangSwitch /></div>
        <div className="text-center mb-4">
          <img src="/cmd-logo-full.png" alt="CMD – Compliance Monitoring Department" className="login-logo mx-auto mb-3" width={220} height={125} />
          <h1 className="h4 mb-1">{t('ລະບົບຈັດການເຄສ')}</h1>
          <div className="text-secondary small">{t('ເຂົ້າສູ່ລະບົບດ້ວຍບັນຊີທີ່ຜູ້ດູແລລະບົບສ້າງໃຫ້')}</div>
        </div>
        {(error || notice) && <div className="alert alert-danger py-2 small" role="alert">{error ?? notice}</div>}
        <div className="mb-3">
          <label htmlFor="login-email" className="form-label">{t('ອີເມວ')}</label>
          <input id="login-email" type="email" className="form-control" autoComplete="username" autoFocus value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div className="mb-4">
          <label htmlFor="login-password" className="form-label">{t('ລະຫັດຜ່ານ')}</label>
          <input id="login-password" type="password" className="form-control" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        <button type="submit" className="btn btn-primary w-100" disabled={busy}>
          {busy ? <span className="spinner-border spinner-border-sm me-2" /> : <LogIn size={16} className="me-2" />}{t('ເຂົ້າສູ່ລະບົບ')}
        </button>
        <div className="text-center small text-secondary mt-3">{t('ລືມລະຫັດຜ່ານ? ຕິດຕໍ່ຜູ້ດູແລລະບົບເພື່ອຣີເຊັດ')}</div>
      </form>
    </div>
  );
}
