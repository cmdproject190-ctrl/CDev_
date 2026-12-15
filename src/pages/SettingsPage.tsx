import { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import { useLookups } from '../contexts/LookupsContext';
import { useToast } from '../contexts/ToastContext';
import { saveSetting } from '../services/lookups';
import { PageHeader } from '../components/ui/PageHeader';
import { FormField } from '../components/ui/FormField';
import { InlineError, LoadingState } from '../components/ui/States';
import { formatDateTime } from '../utils/format';
import { t } from '../i18n';

export function SettingsPage() {
  const { settings, rawSettings, loading, reload, memberName } = useLookups();
  const toast = useToast();
  const [org, setOrg] = useState(settings.organization_name);
  const [prefix, setPrefix] = useState(settings.case_number_prefix);
  const [dueDays, setDueDays] = useState(String(settings.default_due_days));
  const [maxMb, setMaxMb] = useState(String(settings.max_upload_mb));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    setOrg(settings.organization_name);
    setPrefix(settings.case_number_prefix);
    setDueDays(String(settings.default_due_days));
    setMaxMb(String(settings.max_upload_mb));
  }, [settings.organization_name, settings.case_number_prefix, settings.default_due_days, settings.max_upload_mb]);

  if (loading) return <LoadingState />;

  const save = async () => {
    const days = Number(dueDays);
    const mb = Number(maxMb);
    if (!org.trim() || org.trim().length > 120) return setError(t('ຊື່ໜ່ວຍງານຕ້ອງມີ 1–120 ຕົວອັກສອນ'));
    if (!/^[A-Z]{2,10}$/.test(prefix)) return setError(t('ຄຳນຳໜ້າລະຫັດເຄສຕ້ອງເປັນຕົວອັກສອນພາສາອັງກິດຕົວພິມໃຫຍ່ 2–10 ຕົວ'));
    if (!Number.isInteger(days) || days < 0 || days > 365) return setError(t('ຈຳນວນວັນກຳນົດສຳເລັດຕ້ອງເປັນຈຳນວນເຕັມ 0–365'));
    if (!Number.isInteger(mb) || mb < 1 || mb > 10) return setError(t('ຂະໜາດໄຟລ໌ສູງສຸດຕ້ອງເປັນ 1–10 MB'));
    setBusy(true);
    setError(null);
    try {
      await saveSetting('organization_name', org.trim());
      await saveSetting('case_number_prefix', prefix);
      await saveSetting('default_due_days', days);
      await saveSetting('max_upload_mb', mb);
      await reload();
      toast.success(t('ບັນທຶກການຕັ້ງຄ່າແລ້ວ'));
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  const last = rawSettings.filter((s) => s.setting_key !== 'last_backup').sort((a, b) => b.updated_at.localeCompare(a.updated_at))[0];

  return (
    <>
      <PageHeader title={t('ຕັ້ງຄ່າລະບົບ')} subtitle={last ? t('ແກ້ໄຂຫຼ້າສຸດໂດຍ {0} ເມື່ອ {1}', memberName(last.updated_by), formatDateTime(last.updated_at)) : t('ສະເພາະຜູ້ດູແລລະບົບ')} />
      <div className="card panel" style={{ maxWidth: 640 }}>
        <div className="panel-body">
          <InlineError error={error} />
          <FormField label={t('ຊື່ໜ່ວຍງານ')} htmlFor="s-org" required hint={t('ສະແດງທີ່ເມນູດ້ານຊ້າຍ ແລະ ຫົວລາຍງານ')}>
            <input id="s-org" className="form-control" maxLength={120} value={org} onChange={(e) => setOrg(e.target.value)} />
          </FormField>
          <FormField label={t('ຄຳນຳໜ້າລະຫັດເຄສ')} htmlFor="s-prefix" required hint={t('ຕົວຢ່າງ: {0}-{1}-00001 · ເລກລຳດັບຕໍ່ເນື່ອງເດີມເຖິງແມ່ນປ່ຽນຄຳນຳໜ້າ', prefix || 'CASE', new Date().getFullYear())}>
            <input id="s-prefix" className="form-control" maxLength={10} value={prefix} onChange={(e) => setPrefix(e.target.value.toUpperCase())} />
          </FormField>
          <FormField label={t('ຈຳນວນວັນກຳນົດສຳເລັດເລີ່ມຕົ້ນ')} htmlFor="s-due" hint={t('ໃຊ້ຕື່ມວັນທີກຳນົດສຳເລັດອັດຕະໂນມັດໃນຟອມເພີ່ມເຄສ (0 = ບໍ່ຕື່ມ)')}>
            <input id="s-due" type="number" min={0} max={365} className="form-control" value={dueDays} onChange={(e) => setDueDays(e.target.value)} />
          </FormField>
          <FormField label={t('ຂະໜາດໄຟລ໌ແນບສູງສຸດ (MB)')} htmlFor="s-mb" hint={t('ບໍ່ເກີນ 10 MB ຕາມຂີດຈຳກັດຂອງ Storage bucket')} className="mb-0">
            <input id="s-mb" type="number" min={1} max={10} className="form-control" value={maxMb} onChange={(e) => setMaxMb(e.target.value)} />
          </FormField>
        </div>
        <div className="panel-footer">
          <button type="button" className="btn btn-primary" onClick={() => void save()} disabled={busy}>
            {busy ? <span className="spinner-border spinner-border-sm me-2" /> : <Save size={16} className="me-2" />}{t('ບັນທຶກ')}
          </button>
        </div>
      </div>
    </>
  );
}
