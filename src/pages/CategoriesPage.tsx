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
    if (!name.trim()) return setError('กรุณาระบุชื่อประเภท');
    if (name.trim().length > 100) return setError('ชื่อประเภทยาวเกิน 100 ตัวอักษร');
    setBusy(true);
    setError(null);
    try {
      if (item) await updateCategory(item.id, { name: name.trim(), description: description.trim() || null });
      else await createCategory(name, description);
      toast.success(item ? 'บันทึกประเภทเคสแล้ว' : `เพิ่มประเภท "${name.trim()}" แล้ว`);
      onSaved();
    } catch (e) {
      setError(e);
      setBusy(false);
    }
  };

  return (
    <Modal title={item ? 'แก้ไขประเภทเคส' : 'เพิ่มประเภทเคส'} onClose={onClose} busy={busy}
      footer={(
        <>
          <button type="button" className="btn btn-light" onClick={onClose} disabled={busy}>ยกเลิก</button>
          <button type="button" className="btn btn-primary" onClick={() => void save()} disabled={busy}>
            {busy && <span className="spinner-border spinner-border-sm me-2" />}บันทึก
          </button>
        </>
      )}>
      <InlineError error={error} />
      <FormField label="ชื่อประเภท" htmlFor="cat-name" required>
        <input id="cat-name" className="form-control" maxLength={100} value={name} onChange={(e) => setName(e.target.value)} />
      </FormField>
      <FormField label="คำอธิบาย" htmlFor="cat-desc" className="mb-0">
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
      toast.success(c.is_active ? `ปิดใช้งาน "${c.name}" แล้ว` : `เปิดใช้งาน "${c.name}" แล้ว`);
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
      toast.success(`ลบประเภท "${toDelete.name}" แล้ว`);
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
      <PageHeader title="ประเภทเคส" subtitle={isAdmin ? 'ประเภทที่ปิดใช้งานจะไม่แสดงในฟอร์มเพิ่มเคส แต่เคสเดิมยังคงอยู่' : 'ดูได้อย่างเดียว เฉพาะผู้ดูแลระบบที่แก้ไขได้'}
        actions={isAdmin && <button type="button" className="btn btn-sm btn-primary" onClick={() => setEditing('new')}><Plus size={14} className="me-1" />เพิ่มประเภท</button>} />
      <div className="card panel">
        <div className="panel-body">
          {error && !categories.length ? <ErrorState error={error} onRetry={() => void reload()} />
            : loading ? <LoadingState />
              : categories.length === 0 ? <EmptyState title="ยังไม่มีประเภทเคส" />
                : (
                  <div className="table-responsive">
                    <table className="table align-middle data-table mb-0">
                      <thead><tr><th>ชื่อประเภท</th><th>คำอธิบาย</th><th>สถานะ</th>{isAdmin && <th className="text-end">จัดการ</th>}</tr></thead>
                      <tbody>
                        {categories.map((c) => (
                          <tr key={c.id} className={c.is_active ? '' : 'text-secondary'}>
                            <td className="fw-semibold">{c.name}</td>
                            <td className="small">{c.description ?? '-'}</td>
                            <td>{c.is_active ? <span className="badge-status badge-status-resolved">ใช้งาน</span> : <span className="badge-status badge-status-closed">ปิดใช้งาน</span>}</td>
                            {isAdmin && (
                              <td className="text-end text-nowrap">
                                <button type="button" className="btn btn-sm btn-light" title="แก้ไข" aria-label={`แก้ไข ${c.name}`} onClick={() => setEditing(c)}><Pencil size={14} /></button>
                                <button type="button" className="btn btn-sm btn-light" title={c.is_active ? 'ปิดใช้งาน' : 'เปิดใช้งาน'} aria-label={`${c.is_active ? 'ปิดใช้งาน' : 'เปิดใช้งาน'} ${c.name}`} onClick={() => void toggle(c)}><Power size={14} /></button>
                                <button type="button" className="btn btn-sm btn-light text-danger" title="ลบ" aria-label={`ลบ ${c.name}`} onClick={() => setToDelete(c)}><Trash2 size={14} /></button>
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
        <ConfirmDialog title="ลบประเภทเคส" danger busy={busy} confirmLabel="ลบ"
          message={<>ต้องการลบประเภท <strong>{toDelete.name}</strong> ใช่หรือไม่? ถ้ามีเคสใช้ประเภทนี้อยู่ ระบบจะไม่ให้ลบ ให้ปิดใช้งานแทน</>}
          onConfirm={() => void remove()} onClose={() => setToDelete(null)} />
      )}
    </>
  );
}
