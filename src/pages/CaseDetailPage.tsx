import { useCallback, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRightLeft, Pencil, Save, Trash2, UserCheck, MessageSquarePlus } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useLookups } from '../contexts/LookupsContext';
import { useToast } from '../contexts/ToastContext';
import { useAsync } from '../hooks/useAsync';
import { useRealtime } from '../hooks/useRealtime';
import { deleteCase, getCase, updateCase, type CasePayload } from '../services/cases';
import { TRASH_DAYS } from '../services/trash';
import { listAttachments } from '../services/attachments';
import { addNote, listCaseHistory } from '../services/history';
import type { CaseDetail } from '../types/database';
import { PageHeader } from '../components/ui/PageHeader';
import { EmptyState, ErrorState, InlineError, LoadingState } from '../components/ui/States';
import { Avatar, DueHint, PriorityBadge, StatusBadge } from '../components/ui/Badges';
import { StatusStepper } from '../components/cases/StatusStepper';
import { DeleteConfirm } from '../components/ui/DeleteConfirm';
import { RealtimeIndicator } from '../components/ui/RealtimeIndicator';
import { CaseForm } from '../components/cases/CaseForm';
import { StatusModal } from '../components/cases/StatusModal';
import { AssignModal } from '../components/cases/AssignModal';
import { HistoryTimeline } from '../components/cases/HistoryTimeline';
import { AttachmentPanel } from '../components/cases/AttachmentPanel';
import { daysBetween, formatDate, formatDateTime, todayBangkok } from '../utils/format';
import { toCasePayload, validateCase, type CaseFormValues, type FormErrors } from '../utils/validation';
import { toThaiError } from '../utils/errors';
import { t } from '../i18n';

function toForm(c: CaseDetail): CaseFormValues {
  return {
    received_date: c.received_date, title: c.title, category_id: c.category_id, module_id: c.module_id ?? '', function_id: c.function_id ?? '', company_id: c.company_id ?? '', reporter_name: c.reporter_name,
    department: c.department ?? '', description: c.description ?? '', priority: c.priority, status: c.status,
    assigned_to: c.assigned_to ?? '', resolution: c.resolution ?? '', due_date: c.due_date ?? '', note: c.note ?? '',
  };
}

export function CaseDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { isAdmin, profile } = useAuth();
  const toast = useToast();
  const { moduleName, functionName, companyName } = useLookups();

  const caseQ = useAsync(() => getCase(id), [id]);
  const filesQ = useAsync(() => listAttachments(id), [id]);
  const histQ = useAsync(() => listCaseHistory(id), [id]);

  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<CaseFormValues | null>(null);
  const [errors, setErrors] = useState<FormErrors<CaseFormValues>>({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<unknown>(null);
  const [remoteChanged, setRemoteChanged] = useState(false);
  const [modal, setModal] = useState<'status' | 'assign' | 'delete' | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [note, setNote] = useState('');
  const [noteBusy, setNoteBusy] = useState(false);

  const reloadAll = useCallback(async (silent = true) => {
    await Promise.all([caseQ.reload(silent), filesQ.reload(silent), histQ.reload(silent)]);
  }, [caseQ.reload, filesQ.reload, histQ.reload]); // eslint-disable-line react-hooks/exhaustive-deps

  const rt = useRealtime(
    [
      { table: 'cases', filter: `id=eq.${id}` },
      { table: 'case_history', filter: `case_id=eq.${id}` },
      { table: 'case_attachments', filter: `case_id=eq.${id}` },
    ],
    () => {
      // ระหว่างแก้ไข: ไม่ทับฟอร์ม แต่แจ้งว่ามีผู้อื่นแก้ไข
      if (editing) {
        setRemoteChanged(true);
        void filesQ.reload(true);
        void histQ.reload(true);
      } else {
        void reloadAll();
      }
    },
  );

  const kase = caseQ.data;
  if (caseQ.loading && !kase) return <LoadingState />;
  if (caseQ.error && !kase) return <ErrorState error={caseQ.error} onRetry={() => void caseQ.reload()} />;
  if (!kase) {
    return <EmptyState title={t('ບໍ່ພົບເຄສນີ້')} hint={t('ເຄສອາດຖືກລຶບໄປແລ້ວ ເບິ່ງລາຍລະອຽດໄດ້ໃນປະຫວັດການດຳເນີນງານ')} action={<Link to="/cases" className="btn btn-sm btn-primary mt-2">{t('ກັບໄປໜ້າລາຍການ')}</Link>} />;
  }

  const startEdit = () => {
    setForm(toForm(kase));
    setErrors({});
    setSaveError(null);
    setRemoteChanged(false);
    setEditing(true);
  };

  const save = async () => {
    if (!form || saving) return;
    const errs = validateCase(form);
    setErrors(errs);
    if (Object.keys(errs).length) return setSaveError(t('ກະລຸນາກວດສອບຂໍ້ມູນທີ່ໄຮໄລທ໌'));
    setSaving(true);
    setSaveError(null);
    try {
      // สถานะและผู้รับผิดชอบไม่ส่งจากฟอร์มนี้ (มีปุ่มเฉพาะที่บันทึกหมายเหตุ)
      const { status: _s, assigned_to: _a, ...patch } = toCasePayload(form);
      void _s; void _a;
      await updateCase(kase.id, patch as Partial<CasePayload>, kase.updated_at);
      toast.success(t('ບັນທຶກການແກ້ໄຂແລ້ວ'));
      setEditing(false);
      setRemoteChanged(false);
      await reloadAll();
    } catch (e) {
      setSaveError(e);
    } finally {
      setSaving(false);
    }
  };

  const submitNote = async () => {
    if (!note.trim() || !profile) return;
    setNoteBusy(true);
    try {
      await addNote(kase.id, profile.id, note);
      toast.success(t('ເພີ່ມບັນທຶກການດຳເນີນງານແລ້ວ'));
      setNote('');
      await histQ.reload(true);
    } catch (e) {
      toast.error(toThaiError(e));
    } finally {
      setNoteBusy(false);
    }
  };

  const doDelete = async () => {
    setDeleting(true);
    try {
      const num = await deleteCase(kase.id);
      toast.success(t('ຍ້າຍເຄສ {0} ໄປຖັງຂີ້ເຫຍື້ອແລ້ວ', num));
      navigate('/cases', { replace: true });
    } catch (e) {
      toast.error(toThaiError(e));
      setDeleting(false);
    }
  };

  const open = !['resolved', 'closed', 'rejected'].includes(kase.status);
  const openDays = daysBetween(kase.received_date, todayBangkok());

  return (
    <>
      <PageHeader
        title={kase.case_number}
        subtitle={<span className="d-inline-flex flex-wrap gap-2 align-items-center"><StatusBadge status={kase.status} /><PriorityBadge priority={kase.priority} /><DueHint due={kase.due_date} status={kase.status} /></span>}
        actions={(
          <>
            <RealtimeIndicator status={rt} onRefresh={() => void reloadAll(false)} refreshing={caseQ.loading} />
            <Link to="/cases" className="btn btn-sm btn-light"><ArrowLeft size={14} className="me-1" />{t('ລາຍການເຄສ')}</Link>
          </>
        )}
      />

      <div className="case-title-block">
        <h2 className="case-title">{kase.title}</h2>
        <div className="small text-secondary">
          {t('ແຈ້ງໂດຍ {0}', kase.reporter_name)}{kase.department ? ` (${kase.department})` : ''}
          {' · '}{t('ຮັບເລື່ອງ {0}', formatDate(kase.received_date))}
          {open && openDays > 0 && <>{' · '}{t('ເປີດມາແລ້ວ {0} ວັນ', openDays)}</>}
        </div>
      </div>

      <div className="action-bar mb-3">
        <button type="button" className="btn btn-sm btn-primary" onClick={() => setModal('status')} disabled={editing}><ArrowRightLeft size={14} className="me-1" />{t('ປ່ຽນສະຖານະ')}</button>
        <button type="button" className="btn btn-sm btn-light" onClick={() => setModal('assign')} disabled={editing}><UserCheck size={14} className="me-1" />{t('ມອບໝາຍ')}</button>
        {!editing && <button type="button" className="btn btn-sm btn-light" onClick={startEdit}><Pencil size={14} className="me-1" />{t('ແກ້ໄຂຂໍ້ມູນ')}</button>}
        {isAdmin && <button type="button" className="btn btn-sm btn-outline-danger ms-auto" onClick={() => setModal('delete')} disabled={editing}><Trash2 size={14} className="me-1" />{t('ລຶບເຄສ')}</button>}
      </div>

      <StatusStepper status={kase.status} createdAt={kase.created_at} history={histQ.data ?? []} />

      <div className="row g-3">
        <div className="col-xl-8">
          <section className="card panel mb-3">
            <div className="panel-header"><h2 className="h6 mb-0">{editing ? t('ແກ້ໄຂຂໍ້ມູນເຄສ') : t('ລາຍລະອຽດ')}</h2></div>
            <div className="panel-body">
              {editing && form ? (
                <>
                  {remoteChanged && (
                    <div className="alert alert-warning py-2 small d-flex flex-wrap align-items-center gap-2">
                      {t('ມີຜູ້ອື່ນແກ້ໄຂເຄສນີ້ລະຫວ່າງທີ່ທ່ານກຳລັງແກ້ໄຂ ການບັນທຶກຈະຖືກປະຕິເສດເພື່ອປ້ອງກັນການຂຽນທັບ')}
                      <button type="button" className="btn btn-sm btn-warning ms-auto" onClick={async () => { await caseQ.reload(true); setEditing(false); setRemoteChanged(false); }}>{t('ຍົກເລີກ ແລະ ໂຫຼດຂໍ້ມູນຫຼ້າສຸດ')}</button>
                    </div>
                  )}
                  <InlineError error={saveError} />
                  <CaseForm mode="edit" values={form} errors={errors} caseNumber={kase.case_number} currentCategoryId={kase.category_id} currentModuleId={kase.module_id} currentFunctionId={kase.function_id} currentCompanyId={kase.company_id} disabled={saving}
                    onChange={(p) => setForm((f) => (f ? { ...f, ...p } : f))} />
                  <div className="d-flex justify-content-end gap-2">
                    <button type="button" className="btn btn-light" onClick={() => setEditing(false)} disabled={saving}>{t('ຍົກເລີກ')}</button>
                    <button type="button" className="btn btn-primary" onClick={() => void save()} disabled={saving}>
                      {saving ? <span className="spinner-border spinner-border-sm me-2" /> : <Save size={16} className="me-2" />}{t('ບັນທຶກ')}
                    </button>
                  </div>
                </>
              ) : (
                <div className="case-text">
                  <p className="pre-wrap mb-0">{kase.description || <span className="text-secondary">{t('ບໍ່ມີລາຍລະອຽດ')}</span>}</p>
                  <h3 className="case-text-title">{t('ແນວທາງແກ້ໄຂ')}</h3>
                  <p className="pre-wrap mb-0">{kase.resolution || <span className="text-secondary">{t('ຍັງບໍ່ມີ')}</span>}</p>
                  {kase.note && (
                    <>
                      <h3 className="case-text-title">{t('ໝາຍເຫດ')}</h3>
                      <p className="pre-wrap mb-0">{kase.note}</p>
                    </>
                  )}
                </div>
              )}
            </div>
          </section>

          <section className="card panel mb-3">
            <div className="panel-header">
              <h2 className="h6 mb-0">{t('ເອກະສານແນບ')}</h2>
              {filesQ.data && filesQ.data.length > 0 && <span className="small text-secondary">{t('{0} ໄຟລ໌', filesQ.data.length)}</span>}
            </div>
            <div className="panel-body">
              {filesQ.error && !filesQ.data ? <ErrorState error={filesQ.error} onRetry={() => void filesQ.reload()} />
                : !filesQ.data ? <LoadingState />
                  : <AttachmentPanel caseId={kase.id} caseNumber={kase.case_number} items={filesQ.data} onChanged={() => void Promise.all([filesQ.reload(true), histQ.reload(true)])} />}
            </div>
          </section>

          <section className="card panel">
            <div className="panel-header">
              <h2 className="h6 mb-0">{t('ປະຫວັດການດຳເນີນງານ')}</h2>
              {histQ.data && <span className="small text-secondary">{t('{0} ລາຍການ', histQ.data.length)}</span>}
            </div>
            <div className="panel-body">
              <div className="mb-3">
                <label htmlFor="add-note" className="form-label small">{t('ເພີ່ມບັນທຶກການດຳເນີນງານ')}</label>
                <textarea id="add-note" className="form-control" rows={2} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('ເຊັ່ນ ໂທຕິດຕໍ່ຜູ້ແຈ້ງແລ້ວ ລໍຖ້າອາໄຫຼ່')} />
                <div className="d-flex justify-content-end mt-2">
                  <button type="button" className="btn btn-sm btn-primary" onClick={() => void submitNote()} disabled={noteBusy || !note.trim()}>
                    {noteBusy ? <span className="spinner-border spinner-border-sm me-2" /> : <MessageSquarePlus size={14} className="me-1" />}{t('ບັນທຶກ')}
                  </button>
                </div>
              </div>
              {histQ.error && !histQ.data ? <ErrorState error={histQ.error} onRetry={() => void histQ.reload()} />
                : !histQ.data ? <LoadingState />
                  : histQ.data.length === 0 ? <EmptyState title={t('ຍັງບໍ່ມີປະຫວັດ')} />
                    : <HistoryTimeline rows={histQ.data} />}
            </div>
          </section>
        </div>

        <div className="col-xl-4 order-first order-xl-0">
          <section className="card panel case-info">
            <div className="panel-header"><h2 className="h6 mb-0">{t('ຂໍ້ມູນເຄສ')}</h2></div>
            <div className="panel-body">
              <dl className="detail-grid detail-grid-compact">
                <dt>{t('ສະຖານະ')}</dt><dd><StatusBadge status={kase.status} /></dd>
                <dt>{t('ຄວາມສຳຄັນ')}</dt><dd><PriorityBadge priority={kase.priority} /></dd>
                <dt>{t('ກຳນົດສຳເລັດ')}</dt><dd>{formatDate(kase.due_date)} <DueHint due={kase.due_date} status={kase.status} /></dd>
                <dt>{t('ຜູ້ຮັບຜິດຊອບ')}</dt><dd>{kase.assignee?.full_name ? <span className="d-inline-flex align-items-center gap-2"><Avatar name={kase.assignee.full_name} />{kase.assignee.full_name}</span> : <span className="text-unassigned">{t('ຍັງບໍ່ມອບໝາຍ')}</span>}</dd>
              </dl>
              <hr className="my-3" />
              <dl className="detail-grid detail-grid-compact">
                <dt>{t('ປະເພດເຄສ')}</dt><dd>{kase.category?.name ?? '-'}</dd>
                <dt>Module</dt><dd>{moduleName(kase.module_id)}</dd>
                <dt>Function</dt><dd>{functionName(kase.function_id)}</dd>
                <dt>{t('BU & ບໍລິສັດ')}</dt><dd>{companyName(kase.company_id)}</dd>
                <dt>{t('ຊື່ຜູ້ແຈ້ງ')}</dt><dd>{kase.reporter_name}</dd>
                <dt>{t('ໜ່ວຍງານ/ພະແນກ')}</dt><dd>{kase.department ?? '-'}</dd>
                <dt>{t('ວັນທີຮັບເລື່ອງ')}</dt><dd>{formatDate(kase.received_date)}</dd>
              </dl>
              <hr className="my-3" />
              <dl className="detail-grid detail-grid-compact">
                <dt>{t('ສ້າງໂດຍ')}</dt><dd>{kase.creator?.full_name ?? '-'}<div className="small text-secondary">{formatDateTime(kase.created_at)}</div></dd>
                <dt>{t('ແກ້ໄຂຫຼ້າສຸດ')}</dt><dd>{kase.updater?.full_name ?? '-'}<div className="small text-secondary">{formatDateTime(kase.updated_at)}</div></dd>
              </dl>
            </div>
          </section>
        </div>
      </div>

      {modal === 'status' && <StatusModal kase={kase} onClose={() => setModal(null)} onDone={() => { setModal(null); void reloadAll(); }} />}
      {modal === 'assign' && <AssignModal kase={kase} onClose={() => setModal(null)} onDone={() => { setModal(null); void reloadAll(); }} />}
      {modal === 'delete' && (
        <DeleteConfirm title={t('ລຶບເຄສ')} busy={deleting} confirmLabel={t('ຍ້າຍໄປຖັງຂີ້ເຫຍື້ອ')} subject={kase.case_number}
          finalNote={t('ເຄສ ແລະ ໄຟລ໌ແນບຈະຢູ່ໃນຖັງຂີ້ເຫຍື້ອ {0} ວັນ ກູ້ຄືນໄດ້ຈາກເມນູຖັງຂີ້ເຫຍື້ອ ຫຼັງຈາກນັ້ນຈະຖືກລຶບຖາວອນ', TRASH_DAYS)}
          message={<>{t('ຕ້ອງການລຶບເຄສ')} <strong>{kase.case_number}</strong> {t('ແລະ ໄຟລ໌ແນບທັງໝົດແທ້ບໍ່? ເຄສຈະຖືກຍ້າຍໄປຖັງຂີ້ເຫຍື້ອ ແລະ ກູ້ຄືນໄດ້ພາຍໃນ {0} ວັນ', TRASH_DAYS)}</>}
          onConfirm={() => void doDelete()} onClose={() => setModal(null)} />
      )}
    </>
  );
}
