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
  const { departmentOptions } = useLookups();
  const [email, setEmail] = useState(user?.email ?? '');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState(user?.full_name ?? '');
  const [department, setDepartment] = useState(user?.department ?? '');
  const [role, setRole] = useState<Role>(user?.role ?? 'staff');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const isSelf = user?.id === selfId;

  const save = async () => {
    if (!fullName.trim()) return setError('ກະລຸນາລະບຸຊື່-ນາມສະກຸນ');
    if (!user) {
      const e = validateEmail(email) ?? validatePassword(password);
      if (e) return setError(e);
    }
    setBusy(true);
    setError(null);
    try {
      if (user) {
        await updateUser(user.id, { full_name: fullName.trim(), department: department.trim() || null, ...(isSelf ? {} : { role }) });
        toast.success('ບັນທຶກຂໍ້ມູນຜູ້ໃຊ້ແລ້ວ');
      } else {
        await createUser({ email: email.trim(), password, full_name: fullName.trim(), department: department.trim(), role });
        toast.success(`ສ້າງບັນຊີ ${email.trim()} ແລ້ວ ແຈ້ງລະຫັດຜ່ານຊົ່ວຄາວໃຫ້ຜູ້ໃຊ້ ແລະ ໃຫ້ປ່ຽນຫຼັງເຂົ້າສູ່ລະບົບ`);
      }
      onSaved();
    } catch (e) {
      setError(e);
      setBusy(false);
    }
  };

  return (
    <Modal title={user ? 'ແກ້ໄຂຜູ້ໃຊ້ງານ' : 'ເພີ່ມຜູ້ໃຊ້ງານ'} onClose={onClose} busy={busy}
      footer={(
        <>
          <button type="button" className="btn btn-light" onClick={onClose} disabled={busy}>ຍົກເລີກ</button>
          <button type="button" className="btn btn-primary" onClick={() => void save()} disabled={busy}>
            {busy && <span className="spinner-border spinner-border-sm me-2" />}ບັນທຶກ
          </button>
        </>
      )}>
      <InlineError error={error} />
      <FormField label="ອີເມວ" htmlFor="u-email" required={!user}>
        <input id="u-email" type="email" className="form-control" value={email} onChange={(e) => setEmail(e.target.value)} disabled={!!user} autoComplete="off" />
      </FormField>
      {!user && (
        <FormField label="ລະຫັດຜ່ານຊົ່ວຄາວ" htmlFor="u-pw" required hint="8–72 ຕົວອັກສອນ ມີທັງຕົວອັກສອນ ແລະ ຕົວເລກ">
          <input id="u-pw" type="text" className="form-control" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
        </FormField>
      )}
      <FormField label="ຊື່-ນາມສະກຸນ" htmlFor="u-name" required>
        <input id="u-name" className="form-control" maxLength={120} value={fullName} onChange={(e) => setFullName(e.target.value)} />
      </FormField>
      <FormField label="ໜ່ວຍງານ" htmlFor="u-dept">
        <select id="u-dept" className="form-select" value={department} onChange={(e) => setDepartment(e.target.value)}>
          <option value="">— ບໍ່ລະບຸ —</option>
          {departmentOptions(department).map((d) => <option key={d} value={d}>{d}</option>)}
        </select>
      </FormField>
      <FormField label="ບົດບາດ" htmlFor="u-role" className="mb-0" hint={isSelf ? 'ປ່ຽນບົດບາດຂອງຕົນເອງບໍ່ໄດ້' : undefined}>
        <select id="u-role" className="form-select" value={role} onChange={(e) => setRole(e.target.value as Role)} disabled={isSelf}>
          <option value="staff">ເຈົ້າໜ້າທີ່ (Staff)</option>
          <option value="admin">ຜູ້ດູແລລະບົບ (Admin)</option>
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
      toast.success(`ຕັ້ງລະຫັດຜ່ານໃໝ່ໃຫ້ ${user.full_name} ແລ້ວ`);
      onClose();
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  };
  return (
    <Modal title={`ຣີເຊັດລະຫັດຜ່ານ: ${user.full_name}`} onClose={onClose} busy={busy} size="sm"
      footer={(
        <>
          <button type="button" className="btn btn-light" onClick={onClose} disabled={busy}>ຍົກເລີກ</button>
          <button type="button" className="btn btn-primary" onClick={() => void save()} disabled={busy}>
            {busy && <span className="spinner-border spinner-border-sm me-2" />}ຕັ້ງລະຫັດຜ່ານ
          </button>
        </>
      )}>
      <InlineError error={error} />
      <FormField label="ລະຫັດຜ່ານໃໝ່" htmlFor="rp-pw" required hint="ແຈ້ງຜູ້ໃຊ້ ແລະ ໃຫ້ປ່ຽນຫຼັງເຂົ້າສູ່ລະບົບ" className="mb-0">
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
      toast.success(toggling.is_active ? `ລະງັບບັນຊີ ${toggling.full_name} ແລ້ວ` : `ເປີດໃຊ້ງານບັນຊີ ${toggling.full_name} ແລ້ວ`);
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
      <PageHeader title="ຈັດການຜູ້ໃຊ້ງານ" subtitle="ສະເພາະຜູ້ດູແລລະບົບ · ບັນຊີທີ່ຖືກລະງັບຈະເຂົ້າສູ່ລະບົບ ແລະ ເຫັນຂໍ້ມູນບໍ່ໄດ້"
        actions={<button type="button" className="btn btn-sm btn-primary" onClick={() => setEditing('new')}><UserPlus size={14} className="me-1" />ເພີ່ມຜູ້ໃຊ້ງານ</button>} />
      <div className="card panel">
        <div className="panel-body">
          {error && !data ? <ErrorState error={error} onRetry={() => void reload()} />
            : loading && !data ? <LoadingState />
              : !data?.length ? <EmptyState title="ຍັງບໍ່ມີຜູ້ໃຊ້ງານ" />
                : (
                  <div className="table-responsive">
                    <table className="table align-middle data-table mb-0">
                      <thead><tr><th>ຊື່</th><th>ໜ່ວຍງານ</th><th>ບົດບາດ</th><th>ສະຖານະ</th><th>ເຂົ້າໃຊ້ຫຼ້າສຸດ</th><th className="text-end">ຈັດການ</th></tr></thead>
                      <tbody>
                        {data.map((u) => {
                          const self = u.id === profile?.id;
                          return (
                            <tr key={u.id} className={u.is_active ? '' : 'text-secondary'}>
                              <td><div className="fw-semibold">{u.full_name}{self && <span className="small text-secondary"> (ທ່ານ)</span>}</div><div className="small text-secondary">{u.email}</div></td>
                              <td className="small">{u.department ?? '-'}</td>
                              <td><RoleBadge role={u.role} /></td>
                              <td>{u.is_active ? <span className="badge-status badge-status-resolved">ໃຊ້ງານ</span> : <span className="badge-status badge-status-rejected">ລະງັບ</span>}</td>
                              <td className="small text-nowrap">{u.last_sign_in_at ? formatDateTime(u.last_sign_in_at) : 'ຍັງບໍ່ເຄີຍ'}</td>
                              <td className="text-end text-nowrap">
                                <button type="button" className="btn btn-sm btn-light" title="ແກ້ໄຂ" aria-label={`ແກ້ໄຂ ${u.full_name}`} onClick={() => setEditing(u)}><Pencil size={14} /></button>
                                <button type="button" className="btn btn-sm btn-light" title="ຣີເຊັດລະຫັດຜ່ານ" aria-label={`ຣີເຊັດລະຫັດຜ່ານ ${u.full_name}`} onClick={() => setResetting(u)}><KeyRound size={14} /></button>
                                <button type="button" className={`btn btn-sm btn-light ${u.is_active ? 'text-danger' : 'text-success'}`} disabled={self}
                                  title={self ? 'ລະງັບບັນຊີຕົນເອງບໍ່ໄດ້' : u.is_active ? 'ລະງັບບັນຊີ' : 'ເປີດໃຊ້ງານ'} aria-label={`${u.is_active ? 'ລະງັບ' : 'ເປີດໃຊ້ງານ'} ${u.full_name}`} onClick={() => setToggling(u)}><Power size={14} /></button>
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
          title={toggling.is_active ? 'ລະງັບບັນຊີ' : 'ເປີດໃຊ້ງານບັນຊີ'}
          danger={toggling.is_active}
          busy={busy}
          confirmLabel={toggling.is_active ? 'ລະງັບບັນຊີ' : 'ເປີດໃຊ້ງານ'}
          message={toggling.is_active
            ? <>ລະງັບບັນຊີ <strong>{toggling.full_name}</strong>? ຜູ້ໃຊ້ຈະຖືກຕັດການເຂົ້າເຖິງຂໍ້ມູນທັນທີ ເຄສ ແລະ ປະຫວັດທີ່ເຄີຍບັນທຶກຍັງຄົງຢູ່</>
            : <>ເປີດໃຊ້ງານບັນຊີ <strong>{toggling.full_name}</strong> ອີກຄັ້ງ?</>}
          onConfirm={() => void toggle()} onClose={() => setToggling(null)} />
      )}
    </>
  );
}
