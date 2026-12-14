import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { CaseFunction, CaseModule, Category, Company, Department, Profile, SystemSetting } from '../types/database';
import { listCategories, listCompanies, listDepartments, listFunctions, listMembers, listModules, listSettings } from '../services/lookups';
import { t } from '../i18n';

export interface AppSettings {
  organization_name: string;
  case_number_prefix: string;
  default_due_days: number;
  max_upload_mb: number;
}

const DEFAULTS: AppSettings = { organization_name: t('ລະບົບຈັດການເຄສ'), case_number_prefix: 'CASE', default_due_days: 7, max_upload_mb: 10 };

interface Lookups {
  categories: Category[];
  activeCategories: Category[];
  modules: CaseModule[];
  functions: CaseFunction[];
  departments: Department[];
  companies: Company[];
  companyName: (id: string | null | undefined) => string;
  /** ໜ່ວຍງານທີ່ເປີດໃຊ້ງານ + ຄ່າເດີມ (ຖ້າບໍ່ຢູ່ໃນລາຍການ) ເພື່ອບໍ່ໃຫ້ຫາຍຕອນແກ້ໄຂ */
  departmentOptions: (current?: string | null) => string[];
  /** ທຸກໜ່ວຍງານ (ລວມທີ່ປິດໃຊ້ງານ) ສຳລັບຕົວກອງ ເພາະເຄສເກົ່າອາດໃຊ້ຢູ່ */
  departmentNames: (current?: string | null) => string[];
  moduleName: (id: string | null | undefined) => string;
  functionName: (id: string | null | undefined) => string;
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
  const [modules, setModules] = useState<CaseModule[]>([]);
  const [functions, setFunctions] = useState<CaseFunction[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [rawSettings, setRawSettings] = useState<SystemSetting[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  const reload = useCallback(async () => {
    try {
      const [c, m, s, mods, fns, deps, cos] = await Promise.all([
        listCategories(), listMembers(), listSettings(), listModules(), listFunctions(), listDepartments(), listCompanies(),
      ]);
      setDepartments(deps);
      setCompanies(cos);
      setCategories(c);
      setModules(mods);
      setFunctions(fns);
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
    const modById = new Map(modules.map((m) => [m.id, m.name]));
    const fnById = new Map(functions.map((f) => [f.id, f.name]));
    const coById = new Map(companies.map((c) => [c.id, c.name]));
    return {
      categories,
      activeCategories: categories.filter((c) => c.is_active),
      modules,
      functions,
      departments,
      companies,
      companyName: (id) => (id ? coById.get(id) ?? t('ບໍລິສັດທີ່ຖືກລຶບ') : '-'),
      departmentNames: (current) => {
        const list = departments.map((d) => d.name);
        if (current && !list.includes(current)) list.push(current);
        return list;
      },
      departmentOptions: (current) => {
        const list = departments.filter((d) => d.is_active).map((d) => d.name);
        const v = current?.trim();
        if (v && !list.some((n) => n.toLowerCase() === v.toLowerCase())) list.push(v);
        return list;
      },
      moduleName: (id) => (id ? modById.get(id) ?? t('Module ທີ່ຖືກລຶບ') : '-'),
      functionName: (id) => (id ? fnById.get(id) ?? t('Function ທີ່ຖືກລຶບ') : '-'),
      members,
      activeMembers: members.filter((m) => m.is_active),
      settings: toSettings(rawSettings),
      rawSettings,
      loading,
      error,
      reload,
      memberName: (id) => (id ? byId.get(id) ?? t('ຜູ້ໃຊ້ທີ່ຖືກລຶບ') : '-'),
    };
  }, [categories, members, modules, functions, departments, companies, rawSettings, loading, error, reload]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useLookups(): Lookups {
  const c = useContext(Ctx);
  if (!c) throw new Error('useLookups must be used inside LookupsProvider');
  return c;
}
