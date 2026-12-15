import type {
  CaseFunction, CaseModule, Category, Company, Department, Profile,
} from '../types/database';
import type { CasePayload } from '../services/cases';
import { STATUSES, PRIORITIES } from './labels';
import { addDays } from './format';
import { t } from '../i18n';
import { CASE_COLUMNS, NAME_COLUMN, PRIORITY_WORDS, STATUS_WORDS, type CaseColumnKey, type ColumnSpec } from './importWords';

export { CASE_COLUMNS };
export type { CaseColumnKey, ColumnSpec };

/** ແຖວຈາກ Excel: ຄ່າແຕ່ລະຊ່ອງ (ຕົວໜັງສື ຕົວເລກ ວັນທີ ຫຼື ວ່າງ) */
export type Cell = string | number | boolean | Date | null | undefined;
export type Sheet = Cell[][];

/** ໄຟລ໌ໜຶ່ງນຳເຂົ້າໄດ້ບໍ່ເກີນນີ້ ເພື່ອບໍ່ໃຫ້ໜ້າເວັບຄ້າງ */
export const MAX_IMPORT_ROWS = 5000;

// ---------------------------------------------------------------------------
// ຫົວຖັນ
// ---------------------------------------------------------------------------

/** ປຽບທຽບຫົວຖັນ/ຄ່າ ແບບບໍ່ສົນໃຈຕົວພິມໃຫຍ່ ຍະຫວ່າງ ແລະ ເຄື່ອງໝາຍ * */
export function norm(v: unknown): string {
  return String(v ?? '').normalize('NFC').toLowerCase().replace(/\*/g, '').replace(/\s+/g, '');
}

/** ຫົວຖັນທີ່ສະແດງໃນແບບຟອມ: ພາສາປັດຈຸບັນ + * ຖ້າຈຳເປັນ */
export function columnTitle(c: ColumnSpec): string {
  return `${t(c.lo)}${c.required ? ' *' : ''}`;
}

/**
 * ຫາແຖວຫົວຖັນ (ພາຍໃນ 10 ແຖວທຳອິດ) ແລະ ຈັບຄູ່ກັບ key
 * ຄືນ null ຖ້າບໍ່ພົບຫົວຖັນທີ່ຮູ້ຈັກຢ່າງໜ້ອຍ 2 ອັນ
 */
export function findHeader<K extends string>(sheet: Sheet, cols: readonly ColumnSpec<K>[], minMatches = 2):
  { row: number; index: Partial<Record<K, number>> } | null {
  const lookup = new Map<string, K>();
  for (const c of cols) for (const n of [c.lo, t(c.lo), ...c.aliases]) lookup.set(norm(n), c.key);
  for (let r = 0; r < Math.min(sheet.length, 10); r++) {
    const index: Partial<Record<K, number>> = {};
    let hits = 0;
    (sheet[r] ?? []).forEach((v, i) => {
      const k = lookup.get(norm(v));
      if (k !== undefined && index[k] === undefined) { index[k] = i; hits++; }
    });
    if (hits >= Math.min(minMatches, cols.length)) return { row: r, index };
  }
  return null;
}

const text = (v: Cell): string => {
  if (v === null || v === undefined) return '';
  if (v instanceof Date) return toIsoDate(v) ?? '';
  return String(v).trim();
};

const isBlankRow = (row: Cell[] | undefined) => !row || row.every((v) => text(v) === '');

// ---------------------------------------------------------------------------
// ວັນທີ
// ---------------------------------------------------------------------------

function toIsoDate(d: Date): string | null {
  if (Number.isNaN(d.getTime())) return null;
  // read-excel-file ຄືນວັນທີເປັນ UTC ທ່ຽງຄືນ
  return d.toISOString().slice(0, 10);
}

function validYmd(y: number, m: number, d: number): string | null {
  if (y < 1900 || y > 2200 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCMonth() !== m - 1) return null;
  return toIsoDate(dt);
}

/**
 * ອ່ານວັນທີຈາກ Excel: ຊ່ອງວັນທີ, ເລກວັນທີຂອງ Excel, yyyy-mm-dd ຫຼື dd/mm/yyyy
 * ຄືນ '' ຖ້າວ່າງ, null ຖ້າອ່ານບໍ່ໄດ້
 */
export function parseDate(v: Cell): string | null {
  if (v === null || v === undefined || v === '') return '';
  if (v instanceof Date) return toIsoDate(v);
  if (typeof v === 'number') {
    if (v < 1 || v > 120000) return null;
    return toIsoDate(new Date(Date.UTC(1899, 11, 30) + Math.floor(v) * 86400000));
  }
  const s = String(v).trim();
  if (!s) return '';
  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(s);
  if (m) return validYmd(+m[1], +m[2], +m[3]);
  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(s);
  if (m) return validYmd(+m[3], +m[2], +m[1]);
  return null;
}

// ---------------------------------------------------------------------------
// ສະຖານະ / ຄວາມສຳຄັນ (ຮັບທັງລະຫັດ ພາສາລາວ ແລະ ອັງກິດ)
// ---------------------------------------------------------------------------

function wordMap<T extends string>(codes: readonly T[], words: Record<T, string[]>): Map<string, T> {
  const m = new Map<string, T>();
  for (const c of codes) for (const w of [c, t(words[c][0]), ...words[c]]) m.set(norm(w), c);
  return m;
}

// ---------------------------------------------------------------------------
// ເຄສ
// ---------------------------------------------------------------------------

export interface ImportLookups {
  categories: Category[];
  companies: Company[];
  modules: CaseModule[];
  functions: CaseFunction[];
  departments: Department[];
  members: Profile[];
  defaultDueDays: number;
  today: string;
}

export interface CaseImportRow {
  /** ເລກແຖວໃນ Excel (ນັບແຕ່ 1) */
  line: number;
  payload: CasePayload | null;
  errors: string[];
  /** ເຄສທີ່ຄ້າຍກັນ (ວັນທີ + ຫົວຂໍ້ + ຜູ້ແຈ້ງ) ມີຢູ່ແລ້ວ ຫຼື ຊ້ຳໃນໄຟລ໌ */
  duplicate?: 'existing' | 'file';
  view: { title: string; reporter: string; category: string; status: string; received: string };
}

export interface CaseParseResult {
  rows: CaseImportRow[];
  /** ບັນຫາທັງໄຟລ໌ ເຊັ່ນ ບໍ່ພົບຫົວຖັນ */
  fileError?: string;
  missingColumns: string[];
}

/** ກະແຈກວດຊ້ຳ: ວັນທີຮັບເລື່ອງ + ຫົວຂໍ້ + ຜູ້ແຈ້ງ */
export function duplicateKey(received: string, title: string, reporter: string): string {
  return `${received}|${norm(title)}|${norm(reporter)}`;
}

function byName<T extends { name: string }>(list: T[]): Map<string, T> {
  const m = new Map<string, T>();
  for (const x of list) if (!m.has(norm(x.name))) m.set(norm(x.name), x);
  return m;
}

export function parseCaseSheet(sheet: Sheet, lk: ImportLookups): CaseParseResult {
  const header = findHeader(sheet, CASE_COLUMNS);
  if (!header) {
    return { rows: [], missingColumns: [], fileError: t('ບໍ່ພົບຫົວຖັນໃນໄຟລ໌ ກະລຸນາໃຊ້ແບບຟອມທີ່ດາວໂຫຼດຈາກລະບົບ') };
  }
  const missingColumns = CASE_COLUMNS.filter((c) => 'required' in c && c.required && header.index[c.key] === undefined).map((c) => t(c.lo));
  if (missingColumns.length) return { rows: [], missingColumns, fileError: t('ໄຟລ໌ຂາດຖັນທີ່ຈຳເປັນ: {0}', missingColumns.join(', ')) };

  const categories = byName(lk.categories);
  const companies = byName(lk.companies);
  const modules = byName(lk.modules);
  const departments = byName(lk.departments);
  const statusMap = wordMap(STATUSES, STATUS_WORDS);
  const priorityMap = wordMap(PRIORITIES, PRIORITY_WORDS);
  const members = new Map<string, Profile>();
  for (const p of lk.members) { members.set(norm(p.email), p); if (!members.has(norm(p.full_name))) members.set(norm(p.full_name), p); }

  const rows: CaseImportRow[] = [];
  const dataRows = sheet.slice(header.row + 1);
  if (dataRows.filter((r) => !isBlankRow(r)).length > MAX_IMPORT_ROWS) {
    return { rows: [], missingColumns: [], fileError: t('ໄຟລ໌ມີຫຼາຍກວ່າ {0} ແຖວ ກະລຸນາແບ່ງເປັນຫຼາຍໄຟລ໌', MAX_IMPORT_ROWS) };
  }

  dataRows.forEach((r, i) => {
    if (isBlankRow(r)) return;
    const line = header.row + i + 2;
    const get = (k: CaseColumnKey): Cell => {
      const idx = header.index[k];
      return idx === undefined ? null : r[idx];
    };
    const val = (k: CaseColumnKey) => text(get(k));
    const errors: string[] = [];
    const label = (k: CaseColumnKey) => t(CASE_COLUMNS.find((c) => c.key === k)!.lo);
    const tooLong = (k: CaseColumnKey, max: number, v: string) => {
      if (v.length > max) errors.push(t('{0} ຍາວເກີນ {1} ຕົວອັກສອນ', label(k), max));
    };

    const title = val('title');
    if (title.length < 3) errors.push(t('ຫົວຂໍ້ເລື່ອງຕ້ອງມີຢ່າງໜ້ອຍ 3 ຕົວອັກສອນ'));
    tooLong('title', 200, title);
    const reporter = val('reporter');
    if (!reporter) errors.push(t('ກະລຸນາລະບຸຊື່ຜູ້ແຈ້ງ'));
    tooLong('reporter', 120, reporter);
    const description = val('description');
    tooLong('description', 10000, description);
    const resolution = val('resolution');
    tooLong('resolution', 10000, resolution);

    const received = parseDate(get('received_date'));
    if (received === null) errors.push(t('{0} ບໍ່ຖືກຕ້ອງ: "{1}" (ໃຊ້ dd/mm/yyyy)', label('received_date'), val('received_date')));
    const receivedDate = received || lk.today;
    const due = parseDate(get('due_date'));
    if (due === null) errors.push(t('{0} ບໍ່ຖືກຕ້ອງ: "{1}" (ໃຊ້ dd/mm/yyyy)', label('due_date'), val('due_date')));
    const dueDate = due === '' ? (lk.defaultDueDays > 0 ? addDays(receivedDate, lk.defaultDueDays) : null) : due;
    if (dueDate && dueDate < receivedDate) errors.push(t('ວັນທີກຳນົດສຳເລັດຕ້ອງບໍ່ກ່ອນວັນທີຮັບເລື່ອງ'));

    const notFound = (k: CaseColumnKey, v: string) => errors.push(t('ບໍ່ພົບ{0} "{1}" ໃນລະບົບ', label(k), v));
    const inactive = (k: CaseColumnKey, v: string) => errors.push(t('{0} "{1}" ຖືກປິດໃຊ້ງານ', label(k), v));

    const catName = val('category');
    const cat = catName ? categories.get(norm(catName)) : undefined;
    if (!catName) errors.push(t('ກະລຸນາເລືອກປະເພດເຄສ'));
    else if (!cat) notFound('category', catName);
    else if (!cat.is_active) inactive('category', catName);

    const deptName = val('department');
    const dept = deptName ? departments.get(norm(deptName)) : undefined;
    if (deptName && !dept) notFound('department', deptName);
    else if (dept && !dept.is_active) inactive('department', deptName);

    const coName = val('company');
    const co = coName ? companies.get(norm(coName)) : undefined;
    if (coName && !co) notFound('company', coName);
    else if (co && !co.is_active) inactive('company', coName);

    const modName = val('module');
    let mod = modName ? modules.get(norm(modName)) : undefined;
    if (modName && !mod) notFound('module', modName);
    else if (mod && !mod.is_active) inactive('module', modName);
    const fnName = val('function');
    let fn: CaseFunction | undefined;
    if (fnName && (mod || !modName)) {
      const candidates = lk.functions.filter((f) => norm(f.name) === norm(fnName) && (!mod || f.module_id === mod.id));
      if (candidates.length === 0) notFound('function', fnName);
      else if (candidates.length > 1) errors.push(t('Function "{0}" ມີຫຼາຍ Module ກະລຸນາລະບຸ Module', fnName));
      else {
        fn = candidates[0];
        if (!fn.is_active) inactive('function', fnName);
        if (!mod) {
          mod = lk.modules.find((m) => m.id === fn!.module_id);
          if (mod && !mod.is_active) inactive('module', mod.name);
        }
      }
    }

    const prRaw = val('priority');
    const priority = prRaw ? priorityMap.get(norm(prRaw)) : 'medium';
    if (!priority) errors.push(t('{0} ບໍ່ຖືກຕ້ອງ: "{1}"', label('priority'), prRaw));
    const stRaw = val('status');
    const status = stRaw ? statusMap.get(norm(stRaw)) : 'new';
    if (!status) errors.push(t('{0} ບໍ່ຖືກຕ້ອງ: "{1}"', label('status'), stRaw));

    const asRaw = val('assignee');
    const assignee = asRaw ? members.get(norm(asRaw)) : undefined;
    if (asRaw && !assignee) notFound('assignee', asRaw);
    else if (assignee && !assignee.is_active) inactive('assignee', asRaw);

    const oldNo = val('old_number');
    const noteParts = [oldNo ? t('ເລກເຄສເກົ່າ: {0}', oldNo) : '', val('note')].filter(Boolean);
    const note = noteParts.join('\n');
    tooLong('note', 5000, note);

    const payload: CasePayload | null = errors.length ? null : {
      received_date: receivedDate,
      title,
      description: description || null,
      category_id: cat!.id,
      module_id: mod?.id ?? null,
      function_id: fn?.id ?? null,
      company_id: co?.id ?? null,
      reporter_name: reporter,
      department: dept?.name ?? null,
      priority: priority!,
      status: status!,
      assigned_to: assignee?.id ?? null,
      resolution: resolution || null,
      due_date: dueDate,
      note: note || null,
    };
    rows.push({
      line, payload, errors,
      view: {
        title, reporter, category: cat?.name ?? catName,
        status: stRaw || t('ເຄສໃໝ່'), received: receivedDate,
      },
    });
  });

  // ຊ້ຳກັນເອງໃນໄຟລ໌
  const seen = new Set<string>();
  for (const r of rows) {
    if (!r.payload) continue;
    const k = duplicateKey(r.payload.received_date, r.payload.title, r.payload.reporter_name);
    if (seen.has(k)) r.duplicate = 'file';
    seen.add(k);
  }
  return { rows, missingColumns: [] };
}

/** ໝາຍແຖວທີ່ຄ້າຍກັບເຄສທີ່ມີຢູ່ແລ້ວໃນລະບົບ */
export function markExisting(rows: CaseImportRow[], existing: Set<string>): void {
  for (const r of rows) {
    if (!r.payload || r.duplicate) continue;
    if (existing.has(duplicateKey(r.payload.received_date, r.payload.title, r.payload.reporter_name))) r.duplicate = 'existing';
  }
}

// ---------------------------------------------------------------------------
// ລາຍການຕັ້ງຄ່າ: ໜ່ວຍງານ/ພະແນກ, BU & ບໍລິສັດ, Module / Function
// ---------------------------------------------------------------------------

export type NameState = 'new' | 'exists' | 'file' | 'error';
export interface NameRow { line: number; name: string; state: NameState; error?: string }

/**
 * ອ່ານລາຍຊື່ຈາກຖັນ "ຊື່" (ຫຼື ຖັນທຳອິດ ຖ້າບໍ່ມີຫົວຖັນ)
 * ຊື່ທີ່ມີຢູ່ແລ້ວ ຫຼື ຊ້ຳໃນໄຟລ໌ຈະຖືກຂ້າມ
 */
export function parseNameSheet(sheet: Sheet, existing: string[], maxLen: number):
  { rows: NameRow[]; fileError?: string } {
  const header = findHeader(sheet, [NAME_COLUMN], 1);
  const start = header ? header.row + 1 : 0;
  const col = header?.index.name ?? 0;
  const have = new Set(existing.map(norm));
  const seen = new Set<string>();
  const rows: NameRow[] = [];
  const body = sheet.slice(start);
  if (body.length > MAX_IMPORT_ROWS) return { rows: [], fileError: t('ໄຟລ໌ມີຫຼາຍກວ່າ {0} ແຖວ ກະລຸນາແບ່ງເປັນຫຼາຍໄຟລ໌', MAX_IMPORT_ROWS) };
  body.forEach((r, i) => {
    const name = text(r?.[col]);
    if (!name) return;
    const line = start + i + 1;
    const k = norm(name);
    if (name.length > maxLen) rows.push({ line, name, state: 'error', error: t('ຍາວເກີນ {0} ຕົວອັກສອນ', maxLen) });
    else if (have.has(k)) rows.push({ line, name, state: 'exists' });
    else if (seen.has(k)) rows.push({ line, name, state: 'file' });
    else rows.push({ line, name, state: 'new' });
    seen.add(k);
  });
  return { rows };
}

export interface ModuleRow {
  line: number;
  module: string;
  fn: string;
  /** new = ສ້າງໃໝ່ (Module ແລະ/ຫຼື Function), exists = ມີແລ້ວທັງໝົດ */
  state: NameState;
  newModule?: boolean;
  error?: string;
}

/** ຖັນ Module + Function: ສ້າງ Module ທີ່ຍັງບໍ່ມີ ແລ້ວສ້າງ Function ພາຍໃຕ້ Module ນັ້ນ */
export function parseModuleSheet(sheet: Sheet, modules: CaseModule[], functions: CaseFunction[]):
  { rows: ModuleRow[]; fileError?: string } {
  const cols = [
    { key: 'module', lo: 'Module', aliases: [] },
    { key: 'function', lo: 'Function', aliases: [] },
  ] as const;
  const header = findHeader(sheet, cols, 1);
  if (!header || header.index.module === undefined) {
    return { rows: [], fileError: t('ບໍ່ພົບຖັນ Module ໃນໄຟລ໌ ກະລຸນາໃຊ້ແບບຟອມທີ່ດາວໂຫຼດຈາກລະບົບ') };
  }
  const body = sheet.slice(header.row + 1);
  if (body.length > MAX_IMPORT_ROWS) return { rows: [], fileError: t('ໄຟລ໌ມີຫຼາຍກວ່າ {0} ແຖວ ກະລຸນາແບ່ງເປັນຫຼາຍໄຟລ໌', MAX_IMPORT_ROWS) };
  const modByName = byName(modules);
  const fnKeys = new Set(functions.map((f) => `${f.module_id}|${norm(f.name)}`));
  const newMods = new Set<string>();
  const seen = new Set<string>();
  const rows: ModuleRow[] = [];
  let lastModule = '';
  body.forEach((r, i) => {
    if (isBlankRow(r)) return;
    const line = header.row + i + 2;
    // ຖັນ Module ວ່າງ = ໃຊ້ Module ຂອງແຖວກ່ອນ (ຮູບແບບທີ່ merge cell)
    const module = text(r[header.index.module!]) || lastModule;
    const fn = header.index.function === undefined ? '' : text(r[header.index.function]);
    lastModule = module;
    if (!module) { rows.push({ line, module, fn, state: 'error', error: t('ກະລຸນາລະບຸ Module') }); return; }
    if (module.length > 100) { rows.push({ line, module, fn, state: 'error', error: t('{0} ຍາວເກີນ {1} ຕົວອັກສອນ', 'Module', 100) }); return; }
    if (fn.length > 150) { rows.push({ line, module, fn, state: 'error', error: t('{0} ຍາວເກີນ {1} ຕົວອັກສອນ', 'Function', 150) }); return; }
    const existingMod = modByName.get(norm(module));
    const newModule = !existingMod && !newMods.has(norm(module));
    if (!existingMod) newMods.add(norm(module));
    const key = `${norm(module)}|${norm(fn)}`;
    const fnExists = !fn || (existingMod ? fnKeys.has(`${existingMod.id}|${norm(fn)}`) : false);
    let state: NameState;
    if (seen.has(key)) state = 'file';
    else if (!newModule && fnExists) state = existingMod ? 'exists' : 'file';
    else state = 'new';
    seen.add(key);
    rows.push({ line, module: existingMod?.name ?? module, fn, state, newModule });
  });
  return { rows };
}
