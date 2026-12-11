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
import { t } from '../i18n';

function CategoryModal({ item, onClose, onSaved }: { item: Category | null; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [name, setName] = useState(item?.name ?? '');
  const [description, setDescription] = useState(item?.description ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const save = async () => {
    if (!name.trim()) return setError(t('ກະລຸນາລະບຸຊື່ປະເພດ'));
    if (name.trim().length > 100) return setError(t('ຊື່ປະເພດຍາວເກີນ 100 ຕົວອັກສອນ'));
    setBusy(true);
    setError(null);
    try {
      if (item) await updateCategory(item.id, { name: name.trim(), description: description.trim() || null });
      else await createCategory(name, description);
      toast.success(item ? t('ບັນທຶກປະເພດເຄສແລ້ວ') : t('ເພີ່ມປະເພດ "{0}" ແລ້ວ', name.trim()));
      onSaved();
    } catch (e) {
      setError(e);
      setBusy(false);
    }
  };

  return (
    <Modal title={item ? t('ແກ້ໄຂປະເພດເຄສ') : t('ເພີ່ມປະເພດເຄສ')} onClose={onClose} busy={busy}
      footer={(
        <>
          <button type="button" className="btn btn-light" onClick={onClose} disabled={busy}>{t('ຍົກເລີກ')}</button>
          <button type="button" className="btn btn-primary" onClick={() => void save()} disabled={busy}>
            {busy && <span className="spinner-border spinner-border-sm me-2" />}{t('ບັນທຶກ')}
          </button>
        </>
      )}>
      <InlineError error={error} />
      <FormField label={t('ຊື່ປະເພດ')} htmlFor="cat-name" required>
        <input id="cat-name" className="form-control" maxLength={100} value={name} onChange={(e) => setName(e.target.value)} />
      </FormField>
      <FormField label={t('ຄຳອະທິບາຍ')} htmlFor="cat-desc" className="mb-0">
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
      toast.success(c.is_active ? t('ປິດໃຊ້ງານ "{0}" ແລ້ວ', c.name) : t('ເປີດໃຊ້ງານ "{0}" ແລ້ວ', c.name));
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
      toast.success(t('ລຶບປະເພດ "{0}" ແລ້ວ', toDelete.name));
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
      <PageHeader title={t('ປະເພດເຄສ')} subtitle={isAdmin ? t('ປະເພດທີ່ປິດໃຊ້ງານຈະບໍ່ສະແດງໃນຟອມເພີ່ມເຄສ ແຕ່ເຄສເດີມຍັງຄົງຢູ່') : t('ເບິ່ງໄດ້ຢ່າງດຽວ ສະເພາະຜູ້ດູແລລະບົບທີ່ແກ້ໄຂໄດ້')}
        actions={isAdmin && <button type="button" className="btn btn-sm btn-primary" onClick={() => setEditing('new')}><Plus size={14} className="me-1" />{t('ເພີ່ມປະເພດ')}</button>} />
      <div className="card panel">
        <div className="panel-body">
          {error && !categories.length ? <ErrorState error={error} onRetry={() => void reload()} />
            : loading ? <LoadingState />
              : categories.length === 0 ? <EmptyState title={t('ຍັງບໍ່ມີປະເພດເຄສ')} />
                : (
                  <div className="table-responsive">
                    <table className="table align-middle data-table mb-0">
                      <thead><tr><th>{t('ຊື່ປະເພດ')}</th><th>{t('ຄຳອະທິບາຍ')}</th><th>{t('ສະຖານະ')}</th>{isAdmin && <th className="text-end">{t('ຈັດການ')}</th>}</tr></thead>
                      <tbody>
                        {categories.map((c) => (
                          <tr key={c.id} className={c.is_active ? '' : 'text-secondary'}>
                            <td className="fw-semibold">{c.name}</td>
                            <td className="small">{c.description ?? '-'}</td>
                            <td>{c.is_active ? <span className="badge-status badge-status-resolved">{t('ໃຊ້ງານ')}</span> : <span className="badge-status badge-status-closed">{t('ປິດໃຊ້ງານ')}</span>}</td>
                            {isAdmin && (
                              <td className="text-end text-nowrap">
                                <button type="button" className="btn btn-sm btn-light" title={t('ແກ້ໄຂ')} aria-label={t('ແກ້ໄຂ {0}', c.name)} onClick={() => setEditing(c)}><Pencil size={14} /></button>
                                <button type="button" className="btn btn-sm btn-light" title={c.is_active ? t('ປິດໃຊ້ງານ') : t('ເປີດໃຊ້ງານ')} aria-label={`${c.is_active ? t('ປິດໃຊ້ງານ') : t('ເປີດໃຊ້ງານ')} ${c.name}`} onClick={() => void toggle(c)}><Power size={14} /></button>
                                <button type="button" className="btn btn-sm btn-light text-danger" title={t('ລຶບ')} aria-label={t('ລຶບ {0}', c.name)} onClick={() => setToDelete(c)}><Trash2 size={14} /></button>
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
        <ConfirmDialog title={t('ລຶບປະເພດເຄສ')} danger busy={busy} confirmLabel={t('ລຶບ')}
          message={<>{t('ຕ້ອງການລຶບປະເພດ')} <strong>{toDelete.name}</strong> {t('ແທ້ບໍ່? ຖ້າມີເຄສໃຊ້ປະເພດນີ້ຢູ່ ລະບົບຈະບໍ່ໃຫ້ລຶບ ໃຫ້ປິດໃຊ້ງານແທນ')}</>}
          onConfirm={() => void remove()} onClose={() => setToDelete(null)} />
      )}
    </>
  );
}
