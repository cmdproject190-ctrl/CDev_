import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Category, Profile, SystemSetting } from '../types/database';
import { listCategories, listMembers, listSettings } from '../services/lookups';

export interface AppSettings {
  organization_name: string;
  case_number_prefix: string;
  default_due_days: number;
  max_upload_mb: number;
}

const DEFAULTS: AppSettings = { organization_name: 'ລະບົບຈັດການເຄສ', case_number_prefix: 'CASE', default_due_days: 7, max_upload_mb: 10 };

interface Lookups {
  categories: Category[];
  activeCategories: Category[];
  members: Profile[];
  activeMembers: Profile[];
  settings: AppSettings;
  rawSettings: SystemSetting[];
  loading: boolean;
  error: unknown;
  reload: () => Promise<void>;
  memberName: (id: string | null | undefined) => string;
}

const Ctx = createContext<Lookups | null>(null);

function toSettings(rows: SystemSetting[]): AppSettings {
  const s: AppSettings = { ...DEFAULTS };
  for (const r of rows) {
    const v = r.setting_value;
    if (r.setting_key === 'organization_name' && typeof v === 'string' && v.trim()) s.organization_name = v;
    if (r.setting_key === 'case_number_prefix' && typeof v === 'string') s.case_number_prefix = v;
    if (r.setting_key === 'default_due_days' && typeof v === 'number') s.default_due_days = v;
    if (r.setting_key === 'max_upload_mb' && typeof v === 'number') s.max_upload_mb = Math.min(10, Math.max(1, v));
  }
  return s;
}

export function LookupsProvider({ children }: { children: ReactNode }) {
  const [categories, setCategories] = useState<Category[]>([]);
  const [members, setMembers] = useState<Profile[]>([]);
  const [rawSettings, setRawSettings] = useState<SystemSetting[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  const reload = useCallback(async () => {
    try {
      const [c, m, s] = await Promise.all([listCategories(), listMembers(), listSettings()]);
      setCategories(c);
      setMembers(m);
      setRawSettings(s);
      setError(null);
    } catch (e) {
      setError(e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void reload(); }, [reload]);

  const value = useMemo<Lookups>(() => {
    const byId = new Map(members.map((m) => [m.id, m.full_name]));
    return {
      categories,
      activeCategories: categories.filter((c) => c.is_active),
      members,
      activeMembers: members.filter((m) => m.is_active),
      settings: toSettings(rawSettings),
      rawSettings,
      loading,
      error,
      reload,
      memberName: (id) => (id ? byId.get(id) ?? 'ຜູ້ໃຊ້ທີ່ຖືກລຶບ' : '-'),
    };
  }, [categories, members, rawSettings, loading, error, reload]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useLookups(): Lookups {
  const c = useContext(Ctx);
  if (!c) throw new Error('useLookups must be used inside LookupsProvider');
  return c;
}
