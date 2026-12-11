import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Save } from 'lucide-react';
import { useLookups } from '../contexts/LookupsContext';
import { useToast } from '../contexts/ToastContext';
import { createCase, type CasePayload } from '../services/cases';
import { uploadAttachment } from '../services/attachments';
import { PageHeader } from '../components/ui/PageHeader';
import { InlineError, LoadingState } from '../components/ui/States';
import { CaseForm } from '../components/cases/CaseForm';
import { FilePicker } from '../components/cases/FilePicker';
import { addDays, todayBangkok } from '../utils/format';
import { toCasePayload, validateCase, type CaseFormValues, type FormErrors } from '../utils/validation';
import { toThaiError } from '../utils/errors';
import { t } from '../i18n';

export function CaseCreatePage() {
  const { settings, loading } = useLookups();
  const toast = useToast();
  const navigate = useNavigate();
  const today = todayBangkok();
  const [values, setValues] = useState<CaseFormValues>(() => ({
    received_date: today, title: '', category_id: '', module_id: '', function_id: '', company_id: '', reporter_name: '', department: '', description: '',
    priority: 'medium', status: 'new', assigned_to: '', resolution: '',
    due_date: settings.default_due_days > 0 ? addDays(today, settings.default_due_days) : '', note: '',
  }));
  const [errors, setErrors] = useState<FormErrors<CaseFormValues>>({});
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [stage, setStage] = useState('');

  if (loading) return <LoadingState />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const errs = validateCase(values);
    setErrors(errs);
    if (Object.keys(errs).length) {
      setError(t('ກະລຸນາກວດສອບຂໍ້ມູນທີ່ໄຮໄລທ໌'));
      document.getElementById(`f-${Object.keys(errs)[0]}`)?.focus();
      return;
    }
    setBusy(true);
    setError(null);
    try {
      setStage(t('ກຳລັງບັນທຶກເຄສ...'));
      const created = await createCase(toCasePayload(values) as CasePayload);
      const failed: string[] = [];
      for (let i = 0; i < files.length; i++) {
        setStage(t('ກຳລັງອັບໂຫຼດໄຟລ໌ {0}/{1}...', i + 1, files.length));
        try {
          await uploadAttachment(created.id, created.case_number, files[i]);
        } catch (err) {
          failed.push(`${files[i].name} (${toThaiError(err)})`);
        }
      }
      toast.success(t('ບັນທຶກເຄສ {0} ຮຽບຮ້ອຍແລ້ວ', created.case_number));
      if (failed.length) toast.error(t('ເຄສຖືກບັນທຶກແລ້ວ ແຕ່ອັບໂຫຼດໄຟລ໌ບໍ່ສຳເລັດ: {0} ສາມາດແນບໃໝ່ໄດ້ໃນໜ້າລາຍລະອຽດເຄສ', failed.join(', ')));
      navigate(`/cases/${created.id}`, { replace: true });
    } catch (err) {
      setError(err);
      setBusy(false);
      setStage('');
    }
  };

  return (
    <form onSubmit={submit} noValidate>
      <PageHeader title={t('ເພີ່ມເຄສ')} subtitle={t('ຊ່ອງທີ່ມີ * ຈຳເປັນຕ້ອງປ້ອນ')} />
      <div className="card panel">
        <div className="panel-body">
          <InlineError error={error} />
          <CaseForm
            mode="create"
            values={values}
            errors={errors}
            disabled={busy}
            onChange={(p) => { setValues((v) => ({ ...v, ...p })); setErrors((er) => { const n = { ...er }; for (const k of Object.keys(p)) delete n[k as keyof CaseFormValues]; return n; }); }}
            extra={(
              <div className="col-12">
                <label className="form-label">{t('ເອກະສານແນບ')}</label>
                <FilePicker files={files} onChange={setFiles} onReject={(m) => toast.error(m.join(' / '))} maxBytes={settings.max_upload_mb * 1024 * 1024} disabled={busy} />
              </div>
            )}
          />
        </div>
        <div className="panel-footer">
          <span className="small text-secondary me-auto">{stage}</span>
          <button type="button" className="btn btn-light" onClick={() => navigate(-1)} disabled={busy}>{t('ຍົກເລີກ')}</button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? <span className="spinner-border spinner-border-sm me-2" /> : <Save size={16} className="me-2" />}{t('ບັນທຶກເຄສ')}
          </button>
        </div>
      </div>
    </form>
  );
}
