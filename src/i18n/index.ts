import { EN } from './en';

export type Lang = 'lo' | 'en';

const STORAGE_KEY = 'cms.lang';

function readLang(): Lang {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'en' ? 'en' : 'lo';
  } catch {
    return 'lo';
  }
}

/** ພາສາປັດຈຸບັນ: ອ່ານຄັ້ງດຽວຕອນໂຫຼດໜ້າ (ປ່ຽນພາສາ = ໂຫຼດໜ້າໃໝ່) */
export const lang: Lang = readLang();

if (typeof document !== 'undefined') document.documentElement.lang = lang;

/**
 * ແປຂໍ້ຄວາມ: key ແມ່ນຂໍ້ຄວາມພາສາລາວ, {0} {1} … ແທນດ້ວຍ args ຕາມລຳດັບ
 * ຖ້າບໍ່ມີຄຳແປອັງກິດ ຈະສະແດງພາສາລາວແທນ
 */
export function t(lo: string, ...args: (string | number | null | undefined)[]): string {
  let s = lang === 'en' ? EN[lo] ?? lo : lo;
  if (lang === 'en' && !(lo in EN) && import.meta.env.DEV) console.warn('[i18n] missing EN:', lo);
  for (let i = 0; i < args.length; i++) s = s.split(`{${i}}`).join(String(args[i] ?? ''));
  return s;
}

/** ປ່ຽນພາສາ ແລ້ວໂຫຼດໜ້າໃໝ່ (ຂໍ້ມູນທັງໝົດຢູ່ Supabase ບໍ່ຫາຍ) */
export function setLang(next: Lang) {
  if (next === lang) return;
  try {
    localStorage.setItem(STORAGE_KEY, next);
  } catch {
    /* ignore */
  }
  window.location.reload();
}
