import { describe, expect, it } from 'vitest';
import {
  duplicateKey, markExisting, parseCaseSheet, parseDate, parseModuleSheet, parseNameSheet, type ImportLookups, type Sheet,
} from './importParse';

const now = '2026-12-01T00:00:00Z';
const lk: ImportLookups = {
  categories: [
    { id: 'c1', name: 'Hardware', description: null, is_active: true, created_at: now },
    { id: 'c2', name: 'Old type', description: null, is_active: false, created_at: now },
  ],
  companies: [{ id: 'co1', name: 'Boss House', sort_order: 1, is_active: true, created_at: now }],
  modules: [
    { id: 'm1', name: 'Accounting', sort_order: 1, is_active: true, created_at: now },
    { id: 'm2', name: 'Budget', sort_order: 2, is_active: true, created_at: now },
  ],
  functions: [
    { id: 'f1', module_id: 'm1', name: 'General Ledger', sort_order: 1, is_active: true, created_at: now },
    { id: 'f2', module_id: 'm2', name: 'Planning', sort_order: 1, is_active: true, created_at: now },
    { id: 'f3', module_id: 'm1', name: 'Planning', sort_order: 2, is_active: true, created_at: now },
  ],
  departments: [{ id: 'd1', name: 'Finance', sort_order: 1, is_active: true, created_at: now }],
  members: [
    { id: 'u1', full_name: 'Somchai', email: 'som@test.local', role: 'staff', department: null, is_active: true, created_at: now, updated_at: now },
    { id: 'u2', full_name: 'Gone', email: 'gone@test.local', role: 'staff', department: null, is_active: false, created_at: now, updated_at: now },
  ],
  defaultDueDays: 7,
  today: '2026-12-15',
};

const HEAD = ['ເລກເຄສເກົ່າ', 'ວັນທີຮັບເລື່ອງ', 'ຫົວຂໍ້ເລື່ອງ *', 'ປະເພດເຄສ *', 'ຊື່ຜູ້ແຈ້ງ *', 'ໜ່ວຍງານ/ພະແນກ', 'Module', 'Function', 'ສະຖານະ', 'ລະດັບຄວາມສຳຄັນ', 'ຜູ້ຮັບຜິດຊອບ', 'ວັນທີກຳນົດສຳເລັດ'];

describe('parseDate', () => {
  it('reads Excel dates, serial numbers and text formats', () => {
    expect(parseDate(new Date(Date.UTC(2026, 0, 5)))).toBe('2026-01-05');
    expect(parseDate(46027)).toBe('2026-01-05');
    expect(parseDate('05/01/2026')).toBe('2026-01-05');
    expect(parseDate('2026-01-05')).toBe('2026-01-05');
    expect(parseDate('')).toBe('');
    expect(parseDate(null)).toBe('');
    expect(parseDate('31/02/2026')).toBeNull();
    expect(parseDate('tomorrow')).toBeNull();
  });
});

describe('parseCaseSheet', () => {
  it('maps names to ids, accepts Lao/English values and fills defaults', () => {
    const sheet: Sheet = [
      ['ແບບຟອມນຳເຂົ້າ'],
      HEAD,
      ['OLD-1', '01/12/2026', 'Printer jam', 'hardware', 'Ms A', 'finance', 'Accounting', 'General Ledger', 'Closed', 'ສູງ', 'som@test.local', '05/12/2026'],
      [null, null, 'No date given', 'Hardware', 'Mr B', null, null, null, null, null, 'Somchai', null],
      [],
    ];
    const { rows, fileError } = parseCaseSheet(sheet, lk);
    expect(fileError).toBeUndefined();
    expect(rows).toHaveLength(2);
    expect(rows[0].line).toBe(3);
    expect(rows[0].errors).toEqual([]);
    expect(rows[0].payload).toMatchObject({
      received_date: '2026-12-01', category_id: 'c1', department: 'Finance', module_id: 'm1', function_id: 'f1',
      status: 'closed', priority: 'high', assigned_to: 'u1', due_date: '2026-12-05', note: 'ເລກເຄສເກົ່າ: OLD-1',
    });
    expect(rows[1].payload).toMatchObject({ received_date: '2026-12-15', due_date: '2026-12-22', status: 'new', priority: 'medium', assigned_to: 'u1' });
  });

  it('reports every problem in a row and does not build a payload', () => {
    const sheet: Sheet = [HEAD, ['', 'xx', 'ab', 'Old type', '', 'Nowhere', 'Ghost', null, 'Maybe', null, 'Gone', '01/01/2020']];
    const [r] = parseCaseSheet(sheet, lk).rows;
    expect(r.payload).toBeNull();
    expect(r.errors.join('\n')).toMatch(/3 ຕົວອັກສອນ/);
    expect(r.errors.join('\n')).toMatch(/ຊື່ຜູ້ແຈ້ງ/);
    expect(r.errors.join('\n')).toMatch(/"xx"/);
    expect(r.errors.join('\n')).toMatch(/"Old type" ຖືກປິດໃຊ້ງານ/);
    expect(r.errors.join('\n')).toMatch(/"Nowhere"/);
    expect(r.errors.join('\n')).toMatch(/"Ghost"/);
    expect(r.errors.join('\n')).toMatch(/"Maybe"/);
    expect(r.errors.join('\n')).toMatch(/"Gone" ຖືກປິດໃຊ້ງານ/);
  });

  it('finds the module from a unique function, and asks for a module when the function is ambiguous', () => {
    const sheet: Sheet = [HEAD,
      [null, '01/12/2026', 'Ledger issue', 'Hardware', 'A', null, null, 'General Ledger'],
      [null, '01/12/2026', 'Plan issue', 'Hardware', 'A', null, null, 'Planning'],
      [null, '01/12/2026', 'Plan issue 2', 'Hardware', 'A', null, 'Budget', 'Planning'],
    ];
    const rows = parseCaseSheet(sheet, lk).rows;
    expect(rows[0].payload).toMatchObject({ module_id: 'm1', function_id: 'f1' });
    expect(rows[1].payload).toBeNull();
    expect(rows[2].payload).toMatchObject({ module_id: 'm2', function_id: 'f2' });
  });

  it('flags duplicates inside the file and against existing cases', () => {
    const sheet: Sheet = [HEAD,
      [null, '01/12/2026', 'Same title', 'Hardware', 'A'],
      [null, '01/12/2026', 'same  TITLE', 'Hardware', 'a'],
      [null, '02/12/2026', 'Already there', 'Hardware', 'B'],
    ];
    const { rows } = parseCaseSheet(sheet, lk);
    markExisting(rows, new Set([duplicateKey('2026-12-02', 'Already there', 'B')]));
    expect(rows.map((r) => r.duplicate)).toEqual([undefined, 'file', 'existing']);
  });

  it('rejects files without the required columns', () => {
    expect(parseCaseSheet([['foo', 'bar']], lk).fileError).toBeTruthy();
    expect(parseCaseSheet([['ຫົວຂໍ້ເລື່ອງ', 'ຊື່ຜູ້ແຈ້ງ']], lk).missingColumns).toEqual(['ປະເພດເຄສ']);
  });
});

describe('lookup sheets', () => {
  it('skips names that exist or repeat', () => {
    const { rows } = parseNameSheet([['ຊື່'], ['Finance'], ['HR'], ['hr'], [''], ['x'.repeat(130)]], ['finance'], 120);
    expect(rows.map((r) => r.state)).toEqual(['exists', 'new', 'file', 'error']);
  });

  it('creates missing modules and functions, carrying the module down blank cells', () => {
    const { rows } = parseModuleSheet([
      ['Module', 'Function'],
      ['Accounting', 'General Ledger'],
      [null, 'Payables'],
      ['HR', 'Payroll'],
      [null, 'Leave'],
      ['HR', 'Payroll'],
    ], lk.modules, lk.functions);
    expect(rows.map((r) => [r.module, r.fn, r.state, !!r.newModule])).toEqual([
      ['Accounting', 'General Ledger', 'exists', false],
      ['Accounting', 'Payables', 'new', false],
      ['HR', 'Payroll', 'new', true],
      ['HR', 'Leave', 'new', false],
      ['HR', 'Payroll', 'file', false],
    ]);
  });
});
