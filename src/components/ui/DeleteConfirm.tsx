import { useEffect, useState, type ReactNode } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Modal } from './Modal';
import { t } from '../../i18n';

interface Props {
  title: string;
  /** ຂໍ້ຄວາມຂັ້ນທີ 1 (ລາຍລະອຽດສິ່ງທີ່ຈະຖືກລຶບ) */
  message: ReactNode;
  /** ສິ່ງທີ່ຈະຖືກລຶບ ສະແດງຊ້ຳໃນຂັ້ນທີ 2 ເຊັ່ນ ເລກເຄສ ຫຼື "5 ເຄສ" */
  subject: ReactNode;
  confirmLabel: string;
  busy?: boolean;
  /** ຂໍ້ຄວາມແທນປຸ່ມຢືນຢັນລະຫວ່າງລຶບ ເຊັ່ນ ຄວາມຄືບໜ້າ */
  busyLabel?: string;
  /** ຂໍ້ຄວາມເຕືອນໃນຂັ້ນທີ 2 (ຄ່າເລີ່ມຕົ້ນ: ລຶບຖາວອນ ກູ້ຄືນບໍ່ໄດ້) */
  finalNote?: string;
  onConfirm: () => void;
  onClose: () => void;
}

const ARM_SECONDS = 2;

/**
 * ยืนยันการลบ 2 ชั้น: ชั้นแรกแสดงรายละเอียด ชั้นที่สองเตือนซ้ำ
 * ปุ่มลบในชั้นที่สองล็อก 2 วินาที กันการดับเบิลคลิกทะลุจากชั้นแรก
 */
export function DeleteConfirm({ title, message, subject, confirmLabel, busy, busyLabel, finalNote, onConfirm, onClose }: Props) {
  const [step, setStep] = useState<1 | 2>(1);
  const [wait, setWait] = useState(ARM_SECONDS);

  useEffect(() => {
    if (step !== 2 || wait <= 0) return;
    const id = window.setTimeout(() => setWait((w) => w - 1), 1000);
    return () => window.clearTimeout(id);
  }, [step, wait]);

  if (step === 1) {
    return (
      <Modal key="s1" title={title} onClose={onClose} size="sm"
        footer={(
          <>
            <button type="button" className="btn btn-light" onClick={onClose}>{t('ຍົກເລີກ')}</button>
            <button type="button" className="btn btn-danger" onClick={() => { setWait(ARM_SECONDS); setStep(2); }}>{t('ຕໍ່ໄປ')}</button>
          </>
        )}>
        <div className="small text-secondary mb-2">{t('ຂັ້ນຕອນ {0} ຈາກ {1}', 1, 2)}</div>
        <div>{message}</div>
      </Modal>
    );
  }

  return (
    <Modal key="s2" title={t('ຢືນຢັນອີກຄັ້ງ')} onClose={onClose} busy={busy} size="sm"
      footer={(
        <>
          <button type="button" className="btn btn-light" onClick={onClose} disabled={busy}>{t('ຍົກເລີກ')}</button>
          <button type="button" className="btn btn-danger" onClick={onConfirm} disabled={busy || wait > 0}>
            {busy && <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />}
            {busy && busyLabel ? busyLabel : wait > 0 ? `${confirmLabel} (${wait})` : confirmLabel}
          </button>
        </>
      )}>
      <div className="small text-secondary mb-2">{t('ຂັ້ນຕອນ {0} ຈາກ {1}', 2, 2)}</div>
      <div className="delete-final" role="alert">
        <AlertTriangle size={20} aria-hidden="true" />
        <div>
          <div className="fw-semibold mb-1">{t('ແນ່ໃຈແທ້ບໍ່ວ່າຈະລຶບ')} <strong>{subject}</strong>?</div>
          <div className="small">{finalNote ?? t('ເຄສ ແລະ ໄຟລ໌ແນບຈະຖືກລຶບຖາວອນ ກູ້ຄືນບໍ່ໄດ້')}</div>
        </div>
      </div>
    </Modal>
  );
}
