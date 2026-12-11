import { createClient } from '@supabase/supabase-js';
import { t } from '../i18n';

const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!url || !anonKey) {
  throw new Error(t('ຍັງບໍ່ໄດ້ຕັ້ງຄ່າ VITE_SUPABASE_URL ແລະ VITE_SUPABASE_ANON_KEY ໃນໄຟລ໌ .env'));
}

// ใช้ได้เฉพาะ anon key (เปิดเผยได้) ความปลอดภัยของข้อมูลทั้งหมดอยู่ที่ RLS ใน Supabase
export const supabase = createClient(url, anonKey, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  realtime: { params: { eventsPerSecond: 10 } },
});

export const ATTACHMENT_BUCKET = 'case-attachments';
