import { ATTACHMENT_BUCKET, supabase } from '../lib/supabase';

/** ລາຍການໃນຖັງຂີ້ເຫຍື້ອຖືກລຶບຖາວອນອັດຕະໂນມັດເມື່ອຄົບຈຳນວນວັນນີ້ */
export const TRASH_DAYS = 30;

export type TrashKind = 'case' | 'attachment';

export interface TrashItem {
  kind: TrashKind;
  id: string;
  case_id: string;
  case_number: string;
  /** ຫົວຂໍ້ເຄສ ຫຼື ຊື່ໄຟລ໌ */
  label: string;
  file_type: string | null;
  file_size: number;
  file_count: number;
  deleted_at: string;
  deleted_by_name: string | null;
}

export async function listTrash(): Promise<TrashItem[]> {
  const { data, error } = await supabase.rpc('list_trash');
  if (error) throw error;
  return (data ?? []) as TrashItem[];
}

export async function restoreTrash(kind: TrashKind, id: string): Promise<string> {
  const { data, error } = await supabase.rpc(kind === 'case' ? 'restore_case' : 'restore_attachment',
    kind === 'case' ? { p_case_id: id } : { p_id: id });
  if (error) throw error;
  return data as string;
}

/** ລຶບໄຟລ໌ອອກຈາກ Storage; ຖ້າບໍ່ສຳເລັດ ຈະເຫຼືອໄຟລ໌ກຳພ້າ ແຕ່ບໍ່ກະທົບຂໍ້ມູນ */
async function removeFiles(paths: string[]): Promise<number> {
  if (!paths.length) return 0;
  const { data, error } = await supabase.storage.from(ATTACHMENT_BUCKET).remove(paths);
  if (error) {
    console.warn('storage remove failed', error.message);
    return paths.length;
  }
  return paths.length - (data?.length ?? 0);
}

/** ລຶບຖາວອນ 1 ລາຍການ ຄືນຈຳນວນໄຟລ໌ທີ່ລຶບອອກຈາກ Storage ບໍ່ສຳເລັດ */
export async function purgeTrash(kind: TrashKind, id: string): Promise<number> {
  const { data, error } = await supabase.rpc('purge_trash', { p_kind: kind, p_id: id });
  if (error) throw error;
  return removeFiles((data ?? []) as string[]);
}

/** ລຶບຖາວອນທຸກລາຍການທີ່ຢູ່ໃນຖັງເກີນ TRASH_DAYS ວັນ */
export async function purgeExpiredTrash(): Promise<number> {
  const { data, error } = await supabase.rpc('purge_expired_trash', { p_days: TRASH_DAYS });
  if (error) throw error;
  return removeFiles((data ?? []) as string[]);
}
