import { useState } from 'react';
import { Plus, Pencil, Trash2, Power } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useLookups } from '../contexts/LookupsContext';
import { useToast } from '../contexts/ToastContext';
import { createCategory, deleteCategory, updateCategory } from '../services/lookups';
import type { Category } from '../types/database';
import { PageHeader } from '../components/ui/PageHeader';
import { EmptyState, ErrorState, InlineError, LoadingState } from '../components/ui/States';
import { ConfirmDialog, Modal } from '../components/ui/Modal';
import { FormField } from '../components/ui/FormField';
import { toThaiError } from '../utils/errors';

function CategoryModal({ item, onClose, onSaved }: { item: Category | null; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [name, setName] = useState(item?.name ?? '');
  const [description, setDescription] = useState(item?.description ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const save = async () => {
    if (!name.trim()) return setError('ກະລຸນາລະບຸຊື່ປະເພດ');
    if (name.trim().length > 100) return setError('ຊື່ປະເພດຍາວເກີນ 100 ຕົວອັກສອນ');
    setBusy(true);
    setError(null);
    try {
      if (item) await updateCategory(item.id, { name: name.trim(), description: description.trim() || null });
      else await createCategory(name, description);
      toast.success(item ? 'ບັນທຶກປະເພດເຄສແລ້ວ' : `ເພີ່ມປະເພດ "${name.trim()}" ແລ້ວ`);
      onSaved();
    } catch (e) {
      setError(e);
      setBusy(false);
    }
  };

  return (
    <Modal title={item ? 'ແກ້ໄຂປະເພດເຄສ' : 'ເພີ່ມປະເພດເຄສ'} onClose={onClose} busy={busy}
      footer={(
        <>
          <button type="button" className="btn btn-light" onClick={onClose} disabled={busy}>ຍົກເລີກ</button>
          <button type="button" className="btn btn-primary" onClick={() => void save()} disabled={busy}>
            {busy && <span className="spinner-border spinner-border-sm me-2" />}ບັນທຶກ
          </button>
        </>
      )}>
      <InlineError error={error} />
      <FormField label="ຊື່ປະເພດ" htmlFor="cat-name" required>
        <input id="cat-name" className="form-control" maxLength={100} value={name} onChange={(e) => setName(e.target.value)} />
      </FormField>
      <FormField label="ຄຳອະທິບາຍ" htmlFor="cat-desc" className="mb-0">
        <textarea id="cat-desc" className="form-control" rows={2} maxLength={500} value={description} onChange={(e) => setDescription(e.target.value)} />
      </FormField>
    </Modal>
  );
}

export function CategoriesPage() {
  const { isAdmin } = useAuth();
  const { categories, loading, error, reload } = useLookups();
  const toast = useToast();
  const [editing, setEditing] = useState<Category | 'new' | null>(null);
  const [toDelete, setToDelete] = useState<Category | null>(null);
  const [busy, setBusy] = useState(false);

  const toggle = async (c: Category) => {
    try {
      await updateCategory(c.id, { is_active: !c.is_active });
      toast.success(c.is_active ? `ປິດໃຊ້ງານ "${c.name}" ແລ້ວ` : `ເປີດໃຊ້ງານ "${c.name}" ແລ້ວ`);
      await reload();
    } catch (e) {
      toast.error(toThaiError(e));
    }
  };

  const remove = async () => {
    if (!toDelete) return;
    setBusy(true);
    try {
      await deleteCategory(toDelete.id);
      toast.success(`ລຶບປະເພດ "${toDelete.name}" ແລ້ວ`);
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
      <PageHeader title="ປະເພດເຄສ" subtitle={isAdmin ? 'ປະເພດທີ່ປິດໃຊ້ງານຈະບໍ່ສະແດງໃນຟອມເພີ່ມເຄສ ແຕ່ເຄສເດີມຍັງຄົງຢູ່' : 'ເບິ່ງໄດ້ຢ່າງດຽວ ສະເພາະຜູ້ດູແລລະບົບທີ່ແກ້ໄຂໄດ້'}
        actions={isAdmin && <button type="button" className="btn btn-sm btn-primary" onClick={() => setEditing('new')}><Plus size={14} className="me-1" />ເພີ່ມປະເພດ</button>} />
      <div className="card panel">
        <div className="panel-body">
          {error && !categories.length ? <ErrorState error={error} onRetry={() => void reload()} />
            : loading ? <LoadingState />
              : categories.length === 0 ? <EmptyState title="ຍັງບໍ່ມີປະເພດເຄສ" />
                : (
                  <div className="table-responsive">
                    <table className="table align-middle data-table mb-0">
                      <thead><tr><th>ຊື່ປະເພດ</th><th>ຄຳອະທິບາຍ</th><th>ສະຖານະ</th>{isAdmin && <th className="text-end">ຈັດການ</th>}</tr></thead>
                      <tbody>
                        {categories.map((c) => (
                          <tr key={c.id} className={c.is_active ? '' : 'text-secondary'}>
                            <td className="fw-semibold">{c.name}</td>
                            <td className="small">{c.description ?? '-'}</td>
                            <td>{c.is_active ? <span className="badge-status badge-status-resolved">ໃຊ້ງານ</span> : <span className="badge-status badge-status-closed">ປິດໃຊ້ງານ</span>}</td>
                            {isAdmin && (
                              <td className="text-end text-nowrap">
                                <button type="button" className="btn btn-sm btn-light" title="ແກ້ໄຂ" aria-label={`ແກ້ໄຂ ${c.name}`} onClick={() => setEditing(c)}><Pencil size={14} /></button>
                                <button type="button" className="btn btn-sm btn-light" title={c.is_active ? 'ປິດໃຊ້ງານ' : 'ເປີດໃຊ້ງານ'} aria-label={`${c.is_active ? 'ປິດໃຊ້ງານ' : 'ເປີດໃຊ້ງານ'} ${c.name}`} onClick={() => void toggle(c)}><Power size={14} /></button>
                                <button type="button" className="btn btn-sm btn-light text-danger" title="ລຶບ" aria-label={`ລຶບ ${c.name}`} onClick={() => setToDelete(c)}><Trash2 size={14} /></button>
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
      {editing && <CategoryModal item={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); void reload(); }} />}
      {toDelete && (
        <ConfirmDialog title="ລຶບປະເພດເຄສ" danger busy={busy} confirmLabel="ລຶບ"
          message={<>ຕ້ອງການລຶບປະເພດ <strong>{toDelete.name}</strong> ແທ້ບໍ່? ຖ້າມີເຄສໃຊ້ປະເພດນີ້ຢູ່ ລະບົບຈະບໍ່ໃຫ້ລຶບ ໃຫ້ປິດໃຊ້ງານແທນ</>}
          onConfirm={() => void remove()} onClose={() => setToDelete(null)} />
      )}
    </>
  );
}
