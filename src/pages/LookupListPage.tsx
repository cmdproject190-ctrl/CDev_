import { useState } from 'react';
import { Plus, Pencil, Trash2, Power } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useLookups } from '../contexts/LookupsContext';
import { useToast } from '../contexts/ToastContext';
import { createModuleItem, deleteModuleItem, updateModuleItem } from '../services/lookups';

type Table = 'departments' | 'companies';
type Item = { id: string; name: string; sort_order: number; is_active: boolean };

interface Config {
  table: Table;
  /** ຄຳນາມ ເຊັ່ນ ໜ່ວຍງານ, ບໍລິສັດ */
  noun: string;
  title: string;
  maxLen: number;
  renameHint: string;
  deleteNote: string;
}
import { PageHeader } from '../components/ui/PageHeader';
import { EmptyState, ErrorState, InlineError, LoadingState } from '../components/ui/States';
import { ConfirmDialog, Modal } from '../components/ui/Modal';
import { FormField } from '../components/ui/FormField';
import { toThaiError } from '../utils/errors';

function ItemModal({ cfg, item, nextOrder, onClose, onSaved }: {
  cfg: Config; item: Item | null; nextOrder: number; onClose: () => void; onSaved: () => void;
}) {
  const toast = useToast();
  const [name, setName] = useState(item?.name ?? '');
  const [order, setOrder] = useState(String(item?.sort_order ?? nextOrder));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const save = async () => {
    const n = name.trim();
    const o = Number(order);
    if (!n) return setError(`ກະລຸນາລະບຸຊື່${cfg.noun}`);
    if (n.length > cfg.maxLen) return setError(`ຊື່${cfg.noun}ຍາວເກີນ ${cfg.maxLen} ຕົວອັກສອນ`);
    if (!Number.isInteger(o)) return setError('ລຳດັບຕ້ອງເປັນຕົວເລກຈຳນວນເຕັມ');
    setBusy(true);
    setError(null);
    try {
      if (item) await updateModuleItem(cfg.table, item.id, { name: n, sort_order: o });
      else await createModuleItem(cfg.table, { name: n, sort_order: o });
      toast.success(item ? `ບັນທຶກ${cfg.noun}ແລ້ວ` : `ເພີ່ມ${cfg.noun} "${n}" ແລ້ວ`);
      onSaved();
    } catch (e) {
      setError(e);
      setBusy(false);
    }
  };

  return (
    <Modal title={item ? `ແກ້ໄຂ${cfg.noun}` : `ເພີ່ມ${cfg.noun}`} onClose={onClose} busy={busy}
      footer={(
        <>
          <button type="button" className="btn btn-light" onClick={onClose} disabled={busy}>ຍົກເລີກ</button>
          <button type="button" className="btn btn-primary" onClick={() => void save()} disabled={busy}>
            {busy && <span className="spinner-border spinner-border-sm me-2" />}ບັນທຶກ
          </button>
        </>
      )}>
      <InlineError error={error} />
      <FormField label={`ຊື່${cfg.noun}`} htmlFor="lk-name" required
        hint={item ? cfg.renameHint : undefined}>
        <input id="lk-name" className="form-control" maxLength={cfg.maxLen} value={name} onChange={(e) => setName(e.target.value)} />
      </FormField>
      <FormField label="ລຳດັບ" htmlFor="lk-order" className="mb-0">
        <input id="lk-order" type="number" step={1} className="form-control" value={order} onChange={(e) => setOrder(e.target.value)} />
      </FormField>
    </Modal>
  );
}

function LookupListPage({ cfg, items }: { cfg: Config; items: Item[] }) {
  const { isAdmin } = useAuth();
  const { loading, error, reload } = useLookups();
  const toast = useToast();
  const [editing, setEditing] = useState<Item | 'new' | null>(null);
  const [toDelete, setToDelete] = useState<Item | null>(null);
  const [busy, setBusy] = useState(false);
  const nextOrder = items.reduce((m, d) => Math.max(m, d.sort_order), 0) + 1;

  const toggle = async (d: Item) => {
    try {
      await updateModuleItem(cfg.table, d.id, { is_active: !d.is_active });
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
      await deleteModuleItem(cfg.table, toDelete.id);
      toast.success(`ລຶບ${cfg.noun} "${toDelete.name}" ແລ້ວ`);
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
      <PageHeader title={cfg.title}
        subtitle={isAdmin ? `${cfg.noun}ທີ່ປິດໃຊ້ງານຈະບໍ່ສະແດງໃນ dropdown ແຕ່ເຄສເດີມຍັງຄົງຢູ່` : 'ເບິ່ງໄດ້ຢ່າງດຽວ ສະເພາະຜູ້ດູແລລະບົບທີ່ແກ້ໄຂໄດ້'}
        actions={isAdmin && <button type="button" className="btn btn-sm btn-primary" onClick={() => setEditing('new')}><Plus size={14} className="me-1" />ເພີ່ມ{cfg.noun}</button>} />
      <div className="card panel">
        <div className="panel-body">
          {error && !items.length ? <ErrorState error={error} onRetry={() => void reload()} />
            : loading ? <LoadingState />
              : items.length === 0 ? <EmptyState title={`ຍັງບໍ່ມີ${cfg.noun}`} />
                : (
                  <div className="table-responsive">
                    <table className="table align-middle data-table mb-0">
                      <thead><tr><th style={{ width: 80 }}>ລຳດັບ</th><th>ຊື່{cfg.noun}</th><th>ສະຖານະ</th>{isAdmin && <th className="text-end">ຈັດການ</th>}</tr></thead>
                      <tbody>
                        {items.map((d) => (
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
      {editing && <ItemModal cfg={cfg} item={editing === 'new' ? null : editing} nextOrder={nextOrder}
        onClose={() => setEditing(null)} onSaved={() => { setEditing(null); void reload(); }} />}
      {toDelete && (
        <ConfirmDialog title={`ລຶບ${cfg.noun}`} danger busy={busy} confirmLabel="ລຶບ"
          message={<>ຕ້ອງການລຶບ{cfg.noun} <strong>{toDelete.name}</strong> ແທ້ບໍ່? {cfg.deleteNote}</>}
          onConfirm={() => void remove()} onClose={() => setToDelete(null)} />
      )}
    </>
  );
}

const DEPARTMENTS: Config = {
  table: 'departments', noun: 'ໜ່ວຍງານ', title: 'ໜ່ວຍງານ', maxLen: 120,
  renameHint: 'ປ່ຽນຊື່ແລ້ວ ເຄສເກົ່າຍັງສະແດງຊື່ເດີມ',
  deleteNote: 'ເຄສ ແລະ ຜູ້ໃຊ້ເດີມຍັງເກັບຊື່ນີ້ໄວ້ ແຕ່ຈະເລືອກໃໝ່ບໍ່ໄດ້',
};

const COMPANIES: Config = {
  table: 'companies', noun: 'ບໍລິສັດ', title: 'BU & ບໍລິສັດ', maxLen: 200,
  renameHint: 'ເຄສທີ່ໃຊ້ບໍລິສັດນີ້ຢູ່ຈະສະແດງຊື່ໃໝ່',
  deleteNote: 'ຖ້າມີເຄສໃຊ້ບໍລິສັດນີ້ຢູ່ ລະບົບຈະບໍ່ໃຫ້ລຶບ ໃຫ້ປິດໃຊ້ງານແທນ',
};

export function DepartmentsPage() {
  return <LookupListPage cfg={DEPARTMENTS} items={useLookups().departments} />;
}

export function CompaniesPage() {
  return <LookupListPage cfg={COMPANIES} items={useLookups().companies} />;
}
