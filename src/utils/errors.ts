import { t } from '../i18n';
/** แปลง error จาก Supabase / เครือข่าย เป็นข้อความภาษาลาวที่ผู้ใช้เข้าใจ */
export function toThaiError(err: unknown): string {
  const raw = extractMessage(err);
  const m = raw.toLowerCase();

  if (m.includes('failed to fetch') || m.includes('networkerror') || m.includes('network request failed') || m.includes('load failed')) {
    return t('ເຊື່ອມຕໍ່ເຊີບເວີບໍ່ໄດ້ ກະລຸນາກວດສອບອິນເຕີເນັດແລ້ວລອງໃໝ່ອີກຄັ້ງ ຂໍ້ມູນຍັງບໍ່ໄດ້ຖືກບັນທຶກ');
  }
  if (m.includes('invalid login credentials')) return t('ອີເມວ ຫຼື ລະຫັດຜ່ານບໍ່ຖືກຕ້ອງ');
  if (m.includes('user is banned') || m.includes('account is not active')) return t('ບັນຊີນີ້ຖືກລະງັບການໃຊ້ງານ ກະລຸນາຕິດຕໍ່ຜູ້ດູແລລະບົບ');
  if (m.includes('email not confirmed')) return t('ບັນຊີຍັງບໍ່ໄດ້ຢືນຢັນອີເມວ ກະລຸນາຕິດຕໍ່ຜູ້ດູແລລະບົບ');
  if (m.includes('jwt expired') || m.includes('invalid or expired session') || m.includes('missing bearer')) {
    return t('ເຊສຊັນໝົດອາຍຸ ກະລຸນາເຂົ້າສູ່ລະບົບໃໝ່');
  }
  if (m.includes('modified by someone else')) return t('ມີຜູ້ອື່ນແກ້ໄຂເຄສນີ້ກ່ອນໜ້າແລ້ວ ກະລຸນາໂຫຼດຂໍ້ມູນຫຼ້າສຸດແລ້ວລອງໃໝ່');
  if (m.includes('last active admin')) return t('ບໍ່ສາມາດຫຼຸດສິດ ຫຼື ລະງັບຜູ້ດູແລລະບົບຄົນສຸດທ້າຍໄດ້');
  if (m.includes('cannot change your own role')) return t('ບໍ່ສາມາດປ່ຽນບົດບາດຂອງຕົນເອງໄດ້');
  if (m.includes('cannot deactivate your own')) return t('ບໍ່ສາມາດລະງັບບັນຊີຂອງຕົນເອງໄດ້');
  if (m.includes('email already registered')) return t('ອີເມວນີ້ມີບັນຊີຢູ່ແລ້ວ');
  if (m.includes('admin only')) return t('ສະເພາະຜູ້ດູແລລະບົບເທົ່ານັ້ນ');
  if (m.includes('assignee must be an active member')) return t('ຜູ້ຮັບຜິດຊອບຕ້ອງເປັນສະມາຊິກທີ່ໃຊ້ງານຢູ່');
  if (m.includes('update or delete on table') && (m.includes('case_modules') || m.includes('case_functions'))) return t('ລຶບບໍ່ໄດ້ເພາະມີເຄສໃຊ້ຢູ່ ໃຫ້ປິດໃຊ້ງານແທນ');
  if (m.includes('company must be active')) return t('ບໍລິສັດນີ້ຖືກປິດໃຊ້ງານແລ້ວ ກະລຸນາເລືອກບໍລິສັດອື່ນ');
  if (m.includes('companies_name_key')) return t('ມີບໍລິສັດຊື່ນີ້ຢູ່ແລ້ວ');
  if (m.includes('department must be active')) return t('ໜ່ວຍງານນີ້ຖືກປິດໃຊ້ງານແລ້ວ ກະລຸນາເລືອກໜ່ວຍງານອື່ນ');
  if (m.includes('departments_name_key')) return t('ມີໜ່ວຍງານຊື່ນີ້ຢູ່ແລ້ວ');
  if (m.includes('module must be active')) return t('Module ນີ້ຖືກປິດໃຊ້ງານແລ້ວ ກະລຸນາເລືອກ Module ອື່ນ');
  if (m.includes('function must be active')) return t('Function ນີ້ຖືກປິດໃຊ້ງານແລ້ວ ກະລຸນາເລືອກ Function ອື່ນ');
  if (m.includes('cases_function_fkey') || m.includes('cases_function_needs_module')) return t('Function ທີ່ເລືອກບໍ່ຢູ່ໃນ Module ນີ້');
  if (m.includes('case_modules_name_key') || m.includes('case_functions_name_key')) return t('ມີຊື່ນີ້ຢູ່ແລ້ວ');
  if (m.includes('category must be active')) return t('ປະເພດເຄສນີ້ຖືກປິດໃຊ້ງານແລ້ວ ກະລຸນາເລືອກປະເພດອື່ນ');
  if (m.includes('cases_due_after_received')) return t('ວັນທີກຳນົດສຳເລັດຕ້ອງບໍ່ກ່ອນວັນທີຮັບເລື່ອງ');
  if (m.includes('case_categories_name_key') || (m.includes('duplicate key') && m.includes('categor'))) return t('ມີປະເພດເຄສຊື່ນີ້ຢູ່ແລ້ວ');
  if (m.includes('duplicate key')) return t('ຂໍ້ມູນຊ້ຳກັບທີ່ມີຢູ່ແລ້ວ');
  if (m.includes('violates foreign key') && m.includes('case_categories')) return t('ລຶບບໍ່ໄດ້ເພາະມີເຄສໃຊ້ປະເພດນີ້ຢູ່ ໃຫ້ປິດໃຊ້ງານແທນ');
  if (m.includes('violates foreign key')) return t('ຂໍ້ມູນອ້າງອີງບໍ່ຖືກຕ້ອງ ຫຼື ກຳລັງຖືກໃຊ້ງານຢູ່');
  if (m.includes('check constraint')) return t('ຂໍ້ມູນບໍ່ຖືກຕ້ອງຕາມເງື່ອນໄຂຂອງລະບົບ ກະລຸນາກວດສອບອີກຄັ້ງ');
  if (m.includes('row-level security') || m.includes('permission denied') || m.includes('not permitted')) {
    return t('ທ່ານບໍ່ມີສິດເຮັດລາຍການນີ້');
  }
  if (m.includes('mime type') || m.includes('invalid_mime_type')) return t('ບໍ່ຮອງຮັບໄຟລ໌ຊະນິດນີ້');
  if (m.includes('payload too large') || m.includes('exceeded the maximum allowed size')) return t('ໄຟລ໌ມີຂະໜາດໃຫຍ່ເກີນກຳນົດ');
  if (m.includes('resource already exists')) return t('ມີໄຟລ໌ຊື່ນີ້ຢູ່ແລ້ວ');
  if (m.includes('function') && (m.includes('not found') || m.includes('404'))) {
    return t('ຍັງບໍ່ໄດ້ຕິດຕັ້ງ Edge Function ເທິງ Supabase ກະລຸນາໃຫ້ຜູ້ດູແລລະບົບ deploy ຕາມຄູ່ມື');
  }
  return raw ? t('ເກີດຂໍ້ຜິດພາດ: {0}', raw) : t('ເກີດຂໍ້ຜິດພາດທີ່ບໍ່ຮູ້ສາເຫດ');
}

function extractMessage(err: unknown): string {
  if (!err) return '';
  if (typeof err === 'string') return err;
  if (err instanceof Error) return err.message;
  if (typeof err === 'object') {
    const o = err as Record<string, unknown>;
    return String(o.message ?? o.error_description ?? o.error ?? o.details ?? '');
  }
  return String(err);
}
