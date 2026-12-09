import { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import { useLookups } from '../contexts/LookupsContext';
import { useToast } from '../contexts/ToastContext';
import { saveSetting } from '../services/lookups';
import { PageHeader } from '../components/ui/PageHeader';
import { FormField } from '../components/ui/FormField';
import { InlineError, LoadingState } from '../components/ui/States';
import { formatDateTime } from '../utils/format';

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
    if (!org.trim() || org.trim().length > 120) return setError('ชื่อหน่วยงานต้องมี 1–120 ตัวอักษร');
    if (!/^[A-Z]{2,10}$/.test(prefix)) return setError('คำนำหน้ารหัสเคสต้องเป็นอักษรภาษาอังกฤษตัวพิมพ์ใหญ่ 2–10 ตัว');
    if (!Number.isInteger(days) || days < 0 || days > 365) return setError('จำนวนวันกำหนดเสร็จต้องเป็นจำนวนเต็ม 0–365');
    if (!Number.isInteger(mb) || mb < 1 || mb > 10) return setError('ขนาดไฟล์สูงสุดต้องเป็น 1–10 MB');
    setBusy(true);
    setError(null);
    try {
      await saveSetting('organization_name', org.trim());
      await saveSetting('case_number_prefix', prefix);
      await saveSetting('default_due_days', days);
      await saveSetting('max_upload_mb', mb);
      await reload();
      toast.success('บันทึกการตั้งค่าแล้ว');
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  const last = [...rawSettings].sort((a, b) => b.updated_at.localeCompare(a.updated_at))[0];

  return (
    <>
      <PageHeader title="ตั้งค่าระบบ" subtitle={last ? `แก้ไขล่าสุดโดย ${memberName(last.updated_by)} เมื่อ ${formatDateTime(last.updated_at)}` : 'เฉพาะผู้ดูแลระบบ'} />
      <div className="card panel" style={{ maxWidth: 640 }}>
        <div className="panel-body">
          <InlineError error={error} />
          <FormField label="ชื่อหน่วยงาน" htmlFor="s-org" required hint="แสดงที่เมนูด้านซ้ายและหัวรายงาน">
            <input id="s-org" className="form-control" maxLength={120} value={org} onChange={(e) => setOrg(e.target.value)} />
          </FormField>
          <FormField label="คำนำหน้ารหัสเคส" htmlFor="s-prefix" required hint={`ตัวอย่าง: ${prefix || 'CASE'}-${new Date().getFullYear()}-00001 · เลขลำดับต่อเนื่องเดิมแม้เปลี่ยนคำนำหน้า`}>
            <input id="s-prefix" className="form-control" maxLength={10} value={prefix} onChange={(e) => setPrefix(e.target.value.toUpperCase())} />
          </FormField>
          <FormField label="จำนวนวันกำหนดเสร็จเริ่มต้น" htmlFor="s-due" hint="ใช้เติมวันที่กำหนดเสร็จอัตโนมัติในฟอร์มเพิ่มเคส (0 = ไม่เติม)">
            <input id="s-due" type="number" min={0} max={365} className="form-control" value={dueDays} onChange={(e) => setDueDays(e.target.value)} />
          </FormField>
          <FormField label="ขนาดไฟล์แนบสูงสุด (MB)" htmlFor="s-mb" hint="ไม่เกิน 10 MB ตามขีดจำกัดของ Storage bucket" className="mb-0">
            <input id="s-mb" type="number" min={1} max={10} className="form-control" value={maxMb} onChange={(e) => setMaxMb(e.target.value)} />
          </FormField>
        </div>
        <div className="panel-footer">
          <button type="button" className="btn btn-primary" onClick={() => void save()} disabled={busy}>
            {busy ? <span className="spinner-border spinner-border-sm me-2" /> : <Save size={16} className="me-2" />}บันทึก
          </button>
        </div>
      </div>
    </>
  );
}
