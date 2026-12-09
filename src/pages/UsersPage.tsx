import { useState } from 'react';
import { KeyRound, Pencil, Power, UserPlus } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useLookups } from '../contexts/LookupsContext';
import { useToast } from '../contexts/ToastContext';
import { useAsync } from '../hooks/useAsync';
import { createUser, listUsers, resetUserPassword, setUserActive, updateUser } from '../services/users';
import type { ManagedUser, Role } from '../types/database';
import { PageHeader } from '../components/ui/PageHeader';
import { EmptyState, ErrorState, InlineError, LoadingState } from '../components/ui/States';
import { ConfirmDialog, Modal } from '../components/ui/Modal';
import { FormField } from '../components/ui/FormField';
import { RoleBadge } from '../components/ui/Badges';
import { formatDateTime } from '../utils/format';
import { toThaiError } from '../utils/errors';
import { validateEmail, validatePassword } from '../utils/validation';

function UserModal({ user, selfId, onClose, onSaved }: { user: ManagedUser | null; selfId: string; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [email, setEmail] = useState(user?.email ?? '');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState(user?.full_name ?? '');
  const [department, setDepartment] = useState(user?.department ?? '');
  const [role, setRole] = useState<Role>(user?.role ?? 'staff');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const isSelf = user?.id === selfId;

  const save = async () => {
    if (!fullName.trim()) return setError('กรุณาระบุชื่อ-นามสกุล');
    if (!user) {
      const e = validateEmail(email) ?? validatePassword(password);
      if (e) return setError(e);
    }
    setBusy(true);
    setError(null);
    try {
      if (user) {
        await updateUser(user.id, { full_name: fullName.trim(), department: department.trim() || null, ...(isSelf ? {} : { role }) });
        toast.success('บันทึกข้อมูลผู้ใช้แล้ว');
      } else {
        await createUser({ email: email.trim(), password, full_name: fullName.trim(), department: department.trim(), role });
        toast.success(`สร้างบัญชี ${email.trim()} แล้ว แจ้งรหัสผ่านชั่วคราวให้ผู้ใช้และให้เปลี่ยนหลังเข้าสู่ระบบ`);
      }
      onSaved();
    } catch (e) {
      setError(e);
      setBusy(false);
    }
  };

  return (
    <Modal title={user ? 'แก้ไขผู้ใช้งาน' : 'เพิ่มผู้ใช้งาน'} onClose={onClose} busy={busy}
      footer={(
        <>
          <button type="button" className="btn btn-light" onClick={onClose} disabled={busy}>ยกเลิก</button>
          <button type="button" className="btn btn-primary" onClick={() => void save()} disabled={busy}>
            {busy && <span className="spinner-border spinner-border-sm me-2" />}บันทึก
          </button>
        </>
      )}>
      <InlineError error={error} />
      <FormField label="อีเมล" htmlFor="u-email" required={!user}>
        <input id="u-email" type="email" className="form-control" value={email} onChange={(e) => setEmail(e.target.value)} disabled={!!user} autoComplete="off" />
      </FormField>
      {!user && (
        <FormField label="รหัสผ่านชั่วคราว" htmlFor="u-pw" required hint="8–72 ตัวอักษร มีทั้งตัวอักษรและตัวเลข">
          <input id="u-pw" type="text" className="form-control" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
        </FormField>
      )}
      <FormField label="ชื่อ-นามสกุล" htmlFor="u-name" required>
        <input id="u-name" className="form-control" maxLength={120} value={fullName} onChange={(e) => setFullName(e.target.value)} />
      </FormField>
      <FormField label="หน่วยงาน" htmlFor="u-dept">
        <input id="u-dept" className="form-control" maxLength={120} value={department} onChange={(e) => setDepartment(e.target.value)} />
      </FormField>
      <FormField label="บทบาท" htmlFor="u-role" className="mb-0" hint={isSelf ? 'เปลี่ยนบทบาทของตนเองไม่ได้' : undefined}>
        <select id="u-role" className="form-select" value={role} onChange={(e) => setRole(e.target.value as Role)} disabled={isSelf}>
          <option value="staff">เจ้าหน้าที่ (Staff)</option>
          <option value="admin">ผู้ดูแลระบบ (Admin)</option>
        </select>
      </FormField>
    </Modal>
  );
}

function ResetPasswordModal({ user, onClose }: { user: ManagedUser; onClose: () => void }) {
  const toast = useToast();
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const save = async () => {
    const e = validatePassword(password);
    if (e) return setError(e);
    setBusy(true);
    try {
      await resetUserPassword(user.id, password);
      toast.success(`ตั้งรหัสผ่านใหม่ให้ ${user.full_name} แล้ว`);
      onClose();
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  };
  return (
    <Modal title={`รีเซ็ตรหัสผ่าน: ${user.full_name}`} onClose={onClose} busy={busy} size="sm"
      footer={(
        <>
          <button type="button" className="btn btn-light" onClick={onClose} disabled={busy}>ยกเลิก</button>
          <button type="button" className="btn btn-primary" onClick={() => void save()} disabled={busy}>
            {busy && <span className="spinner-border spinner-border-sm me-2" />}ตั้งรหัสผ่าน
          </button>
        </>
      )}>
      <InlineError error={error} />
      <FormField label="รหัสผ่านใหม่" htmlFor="rp-pw" required hint="แจ้งผู้ใช้และให้เปลี่ยนหลังเข้าสู่ระบบ" className="mb-0">
        <input id="rp-pw" type="text" className="form-control" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
      </FormField>
    </Modal>
  );
}

export function UsersPage() {
  const { profile } = useAuth();
  const { reload: reloadLookups } = useLookups();
  const toast = useToast();
  const { data, error, loading, reload } = useAsync(listUsers, []);
  const [editing, setEditing] = useState<ManagedUser | 'new' | null>(null);
  const [resetting, setResetting] = useState<ManagedUser | null>(null);
  const [toggling, setToggling] = useState<ManagedUser | null>(null);
  const [busy, setBusy] = useState(false);

  const afterChange = async () => {
    await Promise.all([reload(true), reloadLookups()]);
  };

  const toggle = async () => {
    if (!toggling) return;
    setBusy(true);
    try {
      await setUserActive(toggling.id, !toggling.is_active);
      toast.success(toggling.is_active ? `ระงับบัญชี ${toggling.full_name} แล้ว` : `เปิดใช้งานบัญชี ${toggling.full_name} แล้ว`);
      setToggling(null);
      await afterChange();
    } catch (e) {
      toast.error(toThaiError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader title="จัดการผู้ใช้งาน" subtitle="เฉพาะผู้ดูแลระบบ · บัญชีที่ถูกระงับจะเข้าสู่ระบบและเห็นข้อมูลไม่ได้"
        actions={<button type="button" className="btn btn-sm btn-primary" onClick={() => setEditing('new')}><UserPlus size={14} className="me-1" />เพิ่มผู้ใช้งาน</button>} />
      <div className="card panel">
        <div className="panel-body">
          {error && !data ? <ErrorState error={error} onRetry={() => void reload()} />
            : loading && !data ? <LoadingState />
              : !data?.length ? <EmptyState title="ยังไม่มีผู้ใช้งาน" />
                : (
                  <div className="table-responsive">
                    <table className="table align-middle data-table mb-0">
                      <thead><tr><th>ชื่อ</th><th>หน่วยงาน</th><th>บทบาท</th><th>สถานะ</th><th>เข้าใช้ล่าสุด</th><th className="text-end">จัดการ</th></tr></thead>
                      <tbody>
                        {data.map((u) => {
                          const self = u.id === profile?.id;
                          return (
                            <tr key={u.id} className={u.is_active ? '' : 'text-secondary'}>
                              <td><div className="fw-semibold">{u.full_name}{self && <span className="small text-secondary"> (คุณ)</span>}</div><div className="small text-secondary">{u.email}</div></td>
                              <td className="small">{u.department ?? '-'}</td>
                              <td><RoleBadge role={u.role} /></td>
                              <td>{u.is_active ? <span className="badge-status badge-status-resolved">ใช้งาน</span> : <span className="badge-status badge-status-rejected">ระงับ</span>}</td>
                              <td className="small text-nowrap">{u.last_sign_in_at ? formatDateTime(u.last_sign_in_at) : 'ยังไม่เคย'}</td>
                              <td className="text-end text-nowrap">
                                <button type="button" className="btn btn-sm btn-light" title="แก้ไข" aria-label={`แก้ไข ${u.full_name}`} onClick={() => setEditing(u)}><Pencil size={14} /></button>
                                <button type="button" className="btn btn-sm btn-light" title="รีเซ็ตรหัสผ่าน" aria-label={`รีเซ็ตรหัสผ่าน ${u.full_name}`} onClick={() => setResetting(u)}><KeyRound size={14} /></button>
                                <button type="button" className={`btn btn-sm btn-light ${u.is_active ? 'text-danger' : 'text-success'}`} disabled={self}
                                  title={self ? 'ระงับบัญชีตนเองไม่ได้' : u.is_active ? 'ระงับบัญชี' : 'เปิดใช้งาน'} aria-label={`${u.is_active ? 'ระงับ' : 'เปิดใช้งาน'} ${u.full_name}`} onClick={() => setToggling(u)}><Power size={14} /></button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
        </div>
      </div>
      {editing && profile && (
        <UserModal user={editing === 'new' ? null : editing} selfId={profile.id} onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); void afterChange(); }} />
      )}
      {resetting && <ResetPasswordModal user={resetting} onClose={() => setResetting(null)} />}
      {toggling && (
        <ConfirmDialog
          title={toggling.is_active ? 'ระงับบัญชี' : 'เปิดใช้งานบัญชี'}
          danger={toggling.is_active}
          busy={busy}
          confirmLabel={toggling.is_active ? 'ระงับบัญชี' : 'เปิดใช้งาน'}
          message={toggling.is_active
            ? <>ระงับบัญชี <strong>{toggling.full_name}</strong>? ผู้ใช้จะถูกตัดการเข้าถึงข้อมูลทันที เคสและประวัติที่เคยบันทึกยังคงอยู่</>
            : <>เปิดใช้งานบัญชี <strong>{toggling.full_name}</strong> อีกครั้ง?</>}
          onConfirm={() => void toggle()} onClose={() => setToggling(null)} />
      )}
    </>
  );
}
