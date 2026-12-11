import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import type { Profile } from '../types/database';
import { t } from '../i18n';

interface AuthState {
  session: Session | null;
  profile: Profile | null;
  isAdmin: boolean;
  loading: boolean;
  /** ข้อความแจ้งเมื่อถูกออกจากระบบอัตโนมัติ (เช่น บัญชีถูกระงับ) */
  notice: string | null;
  /** โหลดโปรไฟล์ไม่สำเร็จ (เช่น เครือข่ายขัดข้อง) */
  profileError: unknown;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const Ctx = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<unknown>(null);

  const loadProfile = useCallback(async (s: Session | null) => {
    if (!s) {
      setProfile(null);
      setProfileError(null);
      return;
    }
    // ตั้งเวลาหมด 15 วินาที เพื่อไม่ให้หน้าจอค้างเงียบเมื่อเครือข่ายหรือเซิร์ฟเวอร์ไม่ตอบ
    const timeout = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error(t('ໂຫຼດຂໍ້ມູນຜູ້ໃຊ້ນານເກີນໄປ (timeout 15 ວິນາທີ)'))), 15000));
    let data: Profile | null = null;
    let error: { message: string } | null = null;
    try {
      const r = await Promise.race([
        supabase.from('profiles').select('*').eq('id', s.user.id).maybeSingle(),
        timeout,
      ]);
      data = r.data as Profile | null;
      error = r.error;
    } catch (e) {
      error = { message: e instanceof Error ? e.message : String(e) };
    }
    if (error) {
      // เครือข่ายขัดข้อง: เก็บ profile เดิมไว้ ไม่บังคับออกจากระบบ
      console.error('load profile failed', error);
      setProfileError(error);
      return;
    }
    // RLS คืนค่าว่างเมื่อบัญชีถูกระงับ (is_active = false)
    if (!data || !data.is_active) {
      setNotice(t('ບັນຊີນີ້ຖືກລະງັບການໃຊ້ງານ ກະລຸນາຕິດຕໍ່ຜູ້ດູແລລະບົບ'));
      setProfile(null);
      await supabase.auth.signOut();
      return;
    }
    setProfileError(null);
    setProfile(data as Profile);
  }, []);

  useEffect(() => {
    let mounted = true;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!mounted) return;
      setSession(data.session);
      await loadProfile(data.session);
      if (mounted) setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s);
      if (event === 'SIGNED_IN' || event === 'USER_UPDATED' || event === 'SIGNED_OUT') {
        // เลื่อนออกจาก callback ตามคำแนะนำของ supabase-js เพื่อไม่ให้ deadlock
        setTimeout(() => { void loadProfile(s); }, 0);
      }
    });
    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, [loadProfile]);

  // ตรวจสถานะบัญชีซ้ำเมื่อกลับมาที่แท็บ (เผื่อ Admin ระงับหรือเปลี่ยนบทบาทระหว่างใช้งาน)
  useEffect(() => {
    const onFocus = () => {
      if (document.visibilityState === 'visible' && session) void loadProfile(session);
    };
    document.addEventListener('visibilitychange', onFocus);
    return () => document.removeEventListener('visibilitychange', onFocus);
  }, [session, loadProfile]);

  const signIn = useCallback(async (email: string, password: string) => {
    setNotice(null);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error) throw error;
  }, []);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    setProfile(null);
  }, []);

  const refreshProfile = useCallback(() => loadProfile(session), [loadProfile, session]);

  const value = useMemo<AuthState>(() => ({
    session, profile, isAdmin: profile?.role === 'admin', loading, notice, profileError, signIn, signOut, refreshProfile,
  }), [session, profile, loading, notice, profileError, signIn, signOut, refreshProfile]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthState {
  const c = useContext(Ctx);
  if (!c) throw new Error('useAuth must be used inside AuthProvider');
  return c;
}
