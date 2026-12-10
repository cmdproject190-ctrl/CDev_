import { useState } from 'react';
import { Plus, Pencil, Trash2, Power } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useLookups } from '../contexts/LookupsContext';
import { useToast } from '../contexts/ToastContext';
import { createModuleItem, deleteModuleItem, updateModuleItem } from '../services/lookups';
import type { Department } from '../types/database';
import { PageHeader } from '../components/ui/PageHeader';
import { EmptyState, ErrorState, InlineError, LoadingState } from '../components/ui/States';
import { ConfirmDialog, Modal } from '../components/ui/Modal';
import { FormField } from '../components/ui/FormField';
import { toThaiError } from '../utils/errors';

function DepartmentModal({ item, nextOrder, onClose, onSaved }: {
  item: Department | null; nextOrder: number; onClose: () => void; onSaved: () => void;
}) {
  const toast = useToast();
  const [name, setName] = useState(item?.name ?? '');
  const [order, setOrder] = useState(String(item?.sort_order ?? nextOrder));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const save = async () => {
    const n = name.trim();
    const o = Number(order);
    if (!n) return setError('ກະລຸນາລະບຸຊື່ໜ່ວຍງານ');
    if (n.length > 120) return setError('ຊື່ໜ່ວຍງານຍາວເກີນ 120 ຕົວອັກສອນ');
    if (!Number.isInteger(o)) return setError('ລຳດັບຕ້ອງເປັນຕົວເລກຈຳນວນເຕັມ');
    setBusy(true);
    setError(null);
    try {
      if (item) await updateModuleItem('departments', item.id, { name: n, sort_order: o });
      else await createModuleItem('departments', { name: n, sort_order: o });
      toast.success(item ? 'ບັນທຶກໜ່ວຍງານແລ້ວ' : `ເພີ່ມໜ່ວຍງານ "${n}" ແລ້ວ`);
      onSaved();
    } catch (e) {
      setError(e);
      setBusy(false);
    }
  };

  return (
    <Modal title={item ? 'ແກ້ໄຂໜ່ວຍງານ' : 'ເພີ່ມໜ່ວຍງານ'} onClose={onClose} busy={busy}
      footer={(
        <>
          <button type="button" className="btn btn-light" onClick={onClose} disabled={busy}>ຍົກເລີກ</button>
          <button type="button" className="btn btn-primary" onClick={() => void save()} disabled={busy}>
            {busy && <span className="spinner-border spinner-border-sm me-2" />}ບັນທຶກ
          </button>
        </>
      )}>
      <InlineError error={error} />
      <FormField label="ຊື່ໜ່ວຍງານ" htmlFor="dep-name" required
        hint={item ? 'ປ່ຽນຊື່ແລ້ວ ເຄສເກົ່າຍັງສະແດງຊື່ເດີມ' : undefined}>
        <input id="dep-name" className="form-control" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
      </FormField>
      <FormField label="ລຳດັບ" htmlFor="dep-order" className="mb-0">
        <input id="dep-order" type="number" step={1} className="form-control" value={order} onChange={(e) => setOrder(e.target.value)} />
      </FormField>
    </Modal>
  );
}

export function DepartmentsPage() {
  const { isAdmin } = useAuth();
  const { departments, loading, error, reload } = useLookups();
  const toast = useToast();
  const [editing, setEditing] = useState<Department | 'new' | null>(null);
  const [toDelete, setToDelete] = useState<Department | null>(null);
  const [busy, setBusy] = useState(false);
  const nextOrder = departments.reduce((m, d) => Math.max(m, d.sort_order), 0) + 1;

  const toggle = async (d: Department) => {
    try {
      await updateModuleItem('departments', d.id, { is_active: !d.is_active });
      toast.success(d.is_active ? `ປິດໃຊ້ງານ "${d.name}" ແລ້ວ` : `ເປີດໃຊ້ງານ "${d.name}" ແລ້ວ`);
      await reload();
    } catch (e) {
      toast.error(toThaiError(e));
    }
  };

  const remove = async () => {
    if (!toDelete) return;
    setBusy(true);
    try {
      await deleteModuleItem('departments', toDelete.id);
      toast.success(`ລຶບໜ່ວຍງານ "${toDelete.name}" ແລ້ວ`);
      setToDelete(null);
      await reload();
    } catch (e) {
      toast.error(toThaiError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader title="ໜ່ວຍງານ"
        subtitle={isAdmin ? 'ໜ່ວຍງານທີ່ປິດໃຊ້ງານຈະບໍ່ສະແດງໃນ dropdown ແຕ່ເຄສເດີມຍັງເກັບຊື່ໄວ້ຄືເກົ່າ' : 'ເບິ່ງໄດ້ຢ່າງດຽວ ສະເພາະຜູ້ດູແລລະບົບທີ່ແກ້ໄຂໄດ້'}
        actions={isAdmin && <button type="button" className="btn btn-sm btn-primary" onClick={() => setEditing('new')}><Plus size={14} className="me-1" />ເພີ່ມໜ່ວຍງານ</button>} />
      <div className="card panel">
        <div className="panel-body">
          {error && !departments.length ? <ErrorState error={error} onRetry={() => void reload()} />
            : loading ? <LoadingState />
              : departments.length === 0 ? <EmptyState title="ຍັງບໍ່ມີໜ່ວຍງານ" />
                : (
                  <div className="table-responsive">
                    <table className="table align-middle data-table mb-0">
                      <thead><tr><th style={{ width: 80 }}>ລຳດັບ</th><th>ຊື່ໜ່ວຍງານ</th><th>ສະຖານະ</th>{isAdmin && <th className="text-end">ຈັດການ</th>}</tr></thead>
                      <tbody>
                        {departments.map((d) => (
                          <tr key={d.id} className={d.is_active ? '' : 'text-secondary'}>
                            <td className="small">{d.sort_order}</td>
                            <td className="fw-semibold">{d.name}</td>
                            <td>{d.is_active ? <span className="badge-status badge-status-resolved">ໃຊ້ງານ</span> : <span className="badge-status badge-status-closed">ປິດໃຊ້ງານ</span>}</td>
                            {isAdmin && (
                              <td className="text-end text-nowrap">
                                <button type="button" className="btn btn-sm btn-light" title="ແກ້ໄຂ" aria-label={`ແກ້ໄຂ ${d.name}`} onClick={() => setEditing(d)}><Pencil size={14} /></button>
                                <button type="button" className="btn btn-sm btn-light" title={d.is_active ? 'ປິດໃຊ້ງານ' : 'ເປີດໃຊ້ງານ'} aria-label={`${d.is_active ? 'ປິດໃຊ້ງານ' : 'ເປີດໃຊ້ງານ'} ${d.name}`} onClick={() => void toggle(d)}><Power size={14} /></button>
                                <button type="button" className="btn btn-sm btn-light text-danger" title="ລຶບ" aria-label={`ລຶບ ${d.name}`} onClick={() => setToDelete(d)}><Trash2 size={14} /></button>
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
        </div>
      </div>
      {editing && <DepartmentModal item={editing === 'new' ? null : editing} nextOrder={nextOrder}
        onClose={() => setEditing(null)} onSaved={() => { setEditing(null); void reload(); }} />}
      {toDelete && (
        <ConfirmDialog title="ລຶບໜ່ວຍງານ" danger busy={busy} confirmLabel="ລຶບ"
          message={<>ຕ້ອງການລຶບໜ່ວຍງານ <strong>{toDelete.name}</strong> ແທ້ບໍ່? ເຄສ ແລະ ຜູ້ໃຊ້ເດີມຍັງເກັບຊື່ນີ້ໄວ້ ແຕ່ຈະເລືອກໃໝ່ບໍ່ໄດ້</>}
          onConfirm={() => void remove()} onClose={() => setToDelete(null)} />
      )}
    </>
  );
}
