import { useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, Power } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useLookups } from '../contexts/LookupsContext';
import { useToast } from '../contexts/ToastContext';
import { createModuleItem, deleteModuleItem, updateModuleItem } from '../services/lookups';
import type { CaseFunction, CaseModule } from '../types/database';
import { PageHeader } from '../components/ui/PageHeader';
import { EmptyState, ErrorState, InlineError, LoadingState } from '../components/ui/States';
import { ConfirmDialog, Modal } from '../components/ui/Modal';
import { FormField } from '../components/ui/FormField';
import { toThaiError } from '../utils/errors';
import { t } from '../i18n';

type Kind = 'module' | 'function';
type Item = CaseModule | CaseFunction;
const TABLE = { module: 'case_modules', function: 'case_functions' } as const;
const MAX = { module: 100, function: 150 } as const;

function ItemModal({ kind, item, moduleId, nextOrder, onClose, onSaved }: {
  kind: Kind; item: Item | null; moduleId?: string; nextOrder: number; onClose: () => void; onSaved: () => void;
}) {
  const toast = useToast();
  const [name, setName] = useState(item?.name ?? '');
  const [order, setOrder] = useState(String(item?.sort_order ?? nextOrder));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const label = kind === 'module' ? 'Module' : 'Function';

  const save = async () => {
    const n = name.trim();
    const o = Number(order);
    if (!n) return setError(t('ກະລຸນາລະບຸຊື່ {0}', label));
    if (n.length > MAX[kind]) return setError(t('ຊື່ຍາວເກີນ {0} ຕົວອັກສອນ', MAX[kind]));
    if (!Number.isInteger(o)) return setError(t('ລຳດັບຕ້ອງເປັນຕົວເລກຈຳນວນເຕັມ'));
    setBusy(true);
    setError(null);
    try {
      if (item) await updateModuleItem(TABLE[kind], item.id, { name: n, sort_order: o });
      else await createModuleItem(TABLE[kind], { name: n, sort_order: o, ...(kind === 'function' ? { module_id: moduleId } : {}) });
      toast.success(item ? t('ບັນທຶກ {0} ແລ້ວ', label) : t('ເພີ່ມ {0} "{1}" ແລ້ວ', label, n));
      onSaved();
    } catch (e) {
      setError(e);
      setBusy(false);
    }
  };

  return (
    <Modal title={item ? t('ແກ້ໄຂ {0}', label) : t('ເພີ່ມ {0}', label)} onClose={onClose} busy={busy}
      footer={(
        <>
          <button type="button" className="btn btn-light" onClick={onClose} disabled={busy}>{t('ຍົກເລີກ')}</button>
          <button type="button" className="btn btn-primary" onClick={() => void save()} disabled={busy}>
            {busy && <span className="spinner-border spinner-border-sm me-2" />}{t('ບັນທຶກ')}
          </button>
        </>
      )}>
      <InlineError error={error} />
      <FormField label={t('ຊື່ {0}', label)} htmlFor="mod-name" required>
        <input id="mod-name" className="form-control" maxLength={MAX[kind]} value={name} onChange={(e) => setName(e.target.value)}
          placeholder={kind === 'function' ? t('ເຊັ່ນ Reporting › Balance Sheet') : undefined} />
      </FormField>
      <FormField label={t('ລຳດັບການສະແດງ')} htmlFor="mod-order" className="mb-0">
        <input id="mod-order" type="number" className="form-control" value={order} onChange={(e) => setOrder(e.target.value)} />
      </FormField>
    </Modal>
  );
}

function StatusBadge({ active }: { active: boolean }) {
  return active
    ? <span className="badge-status badge-status-resolved">{t('ໃຊ້ງານ')}</span>
    : <span className="badge-status badge-status-closed">{t('ປິດໃຊ້ງານ')}</span>;
}

export function ModulesPage() {
  const { isAdmin } = useAuth();
  const { modules, functions, loading, error, reload } = useLookups();
  const toast = useToast();
  const [selectedId, setSelectedId] = useState<string>('');
  const [editing, setEditing] = useState<{ kind: Kind; item: Item | null } | null>(null);
  const [toDelete, setToDelete] = useState<{ kind: Kind; item: Item } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (modules.length && !modules.some((m) => m.id === selectedId)) setSelectedId(modules[0].id);
  }, [modules, selectedId]);

  const selected = modules.find((m) => m.id === selectedId) ?? null;
  const fns = functions.filter((f) => f.module_id === selectedId);
  const countByModule = new Map<string, number>();
  for (const f of functions) countByModule.set(f.module_id, (countByModule.get(f.module_id) ?? 0) + 1);
  const nextOrder = (list: Item[]) => list.reduce((m, x) => Math.max(m, x.sort_order), 0) + 1;

  const toggle = async (kind: Kind, it: Item) => {
    try {
      await updateModuleItem(TABLE[kind], it.id, { is_active: !it.is_active });
      toast.success(it.is_active ? t('ປິດໃຊ້ງານ "{0}" ແລ້ວ', it.name) : t('ເປີດໃຊ້ງານ "{0}" ແລ້ວ', it.name));
      await reload();
    } catch (e) {
      toast.error(toThaiError(e));
    }
  };

  const remove = async () => {
    if (!toDelete) return;
    setBusy(true);
    try {
      await deleteModuleItem(TABLE[toDelete.kind], toDelete.item.id);
      toast.success(t('ລຶບ "{0}" ແລ້ວ', toDelete.item.name));
      setToDelete(null);
      await reload();
    } catch (e) {
      toast.error(toThaiError(e));
    } finally {
      setBusy(false);
    }
  };

  const actions = (kind: Kind, it: Item) => isAdmin && (
    <td className="text-end text-nowrap">
      <button type="button" className="btn btn-sm btn-light" title={t('ແກ້ໄຂ')} aria-label={t('ແກ້ໄຂ {0}', it.name)} onClick={(e) => { e.stopPropagation(); setEditing({ kind, item: it }); }}><Pencil size={14} /></button>
      <button type="button" className="btn btn-sm btn-light" title={it.is_active ? t('ປິດໃຊ້ງານ') : t('ເປີດໃຊ້ງານ')} aria-label={`${it.is_active ? t('ປິດໃຊ້ງານ') : t('ເປີດໃຊ້ງານ')} ${it.name}`} onClick={(e) => { e.stopPropagation(); void toggle(kind, it); }}><Power size={14} /></button>
      <button type="button" className="btn btn-sm btn-light text-danger" title={t('ລຶບ')} aria-label={t('ລຶບ {0}', it.name)} onClick={(e) => { e.stopPropagation(); setToDelete({ kind, item: it }); }}><Trash2 size={14} /></button>
    </td>
  );

  if (error && !modules.length) return <ErrorState error={error} onRetry={() => void reload()} />;
  if (loading) return <LoadingState />;

  return (
    <>
      <PageHeader title="Module / Function"
        subtitle={isAdmin ? t('ລາຍການທີ່ປິດໃຊ້ງານຈະບໍ່ສະແດງໃນຟອມເຄສ ແຕ່ເຄສເດີມຍັງຄົງຢູ່') : t('ເບິ່ງໄດ້ຢ່າງດຽວ ສະເພາະຜູ້ດູແລລະບົບທີ່ແກ້ໄຂໄດ້')}
        actions={isAdmin && <button type="button" className="btn btn-sm btn-primary" onClick={() => setEditing({ kind: 'module', item: null })}><Plus size={14} className="me-1" />{t('ເພີ່ມ Module')}</button>} />
      <div className="row g-3">
        <div className="col-lg-5">
          <div className="card panel h-100">
            <div className="panel-header"><h2 className="h6 mb-0">Module ({modules.length})</h2></div>
            <div className="panel-body">
              {modules.length === 0 ? <EmptyState title={t('ຍັງບໍ່ມີ Module')} /> : (
                <div className="table-responsive">
                  <table className="table table-hover align-middle data-table mb-0">
                    <thead><tr><th>Module</th><th className="text-end">Function</th><th>{t('ສະຖານະ')}</th>{isAdmin && <th />}</tr></thead>
                    <tbody>
                      {modules.map((m) => (
                        <tr key={m.id} role="button" aria-selected={m.id === selectedId}
                          className={`${m.id === selectedId ? 'table-active' : ''} ${m.is_active ? '' : 'text-secondary'}`}
                          onClick={() => setSelectedId(m.id)}>
                          <td className="fw-semibold">{m.name}</td>
                          <td className="text-end">{countByModule.get(m.id) ?? 0}</td>
                          <td><StatusBadge active={m.is_active} /></td>
                          {actions('module', m)}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
        <div className="col-lg-7">
          <div className="card panel h-100">
            <div className="panel-header d-flex align-items-center gap-2">
              <h2 className="h6 mb-0">{t('Function ຂອງ')} {selected?.name ?? '-'} ({fns.length})</h2>
              {isAdmin && selected && (
                <button type="button" className="btn btn-sm btn-primary ms-auto" onClick={() => setEditing({ kind: 'function', item: null })}>
                  <Plus size={14} className="me-1" />{t('ເພີ່ມ Function')}
                </button>
              )}
            </div>
            <div className="panel-body">
              {!selected ? <EmptyState title={t('ເລືອກ Module ທາງຊ້າຍ')} />
                : fns.length === 0 ? <EmptyState title={t('Module ນີ້ຍັງບໍ່ມີ Function')} />
                  : (
                    <div className="table-responsive">
                      <table className="table align-middle data-table mb-0">
                        <thead><tr><th>Function</th><th>{t('ສະຖານະ')}</th>{isAdmin && <th />}</tr></thead>
                        <tbody>
                          {fns.map((f) => (
                            <tr key={f.id} className={f.is_active ? '' : 'text-secondary'}>
                              <td>{f.name}</td>
                              <td><StatusBadge active={f.is_active} /></td>
                              {actions('function', f)}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
            </div>
          </div>
        </div>
      </div>
      {editing && (
        <ItemModal kind={editing.kind} item={editing.item} moduleId={selectedId}
          nextOrder={nextOrder(editing.kind === 'module' ? modules : fns)}
          onClose={() => setEditing(null)} onSaved={() => { setEditing(null); void reload(); }} />
      )}
      {toDelete && (
        <ConfirmDialog title={t('ລຶບ {0}', toDelete.kind === 'module' ? 'Module' : 'Function')} danger busy={busy} confirmLabel={t('ລຶບ')}
          message={<>{t('ຕ້ອງການລຶບ')} <strong>{toDelete.item.name}</strong> {t('ແທ້ບໍ່?')}{toDelete.kind === 'module' && t(' Function ທັງໝົດຂອງ Module ນີ້ຈະຖືກລຶບນຳ.')} {t('ຖ້າມີເຄສໃຊ້ຢູ່ ລະບົບຈະບໍ່ໃຫ້ລຶບ ໃຫ້ປິດໃຊ້ງານແທນ')}</>}
          onConfirm={() => void remove()} onClose={() => setToDelete(null)} />
      )}
    </>
  );
}
