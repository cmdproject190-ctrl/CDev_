import { describe, expect, it } from 'vitest';
import { validateCase, toCasePayload, validatePassword, type CaseFormValues } from './validation';
import { checkFile, resolveFileType, safeStorageName } from './files';
import { toCsv } from './csv';
import { toThaiError } from './errors';
import { addDays, daysBetween, dueInfo, isOverdue, todayBangkok, formatDate } from './format';

const base: CaseFormValues = {
  received_date: '2026-12-09', title: 'เครื่องพิมพ์เสีย', category_id: 'c1', module_id: '', function_id: '', company_id: '', reporter_name: 'สมชาย',
  department: '', description: '', priority: 'medium', status: 'new', assigned_to: '',
  resolution: '', due_date: '', note: '',
};

describe('validateCase', () => {
  it('accepts a valid case', () => expect(validateCase(base)).toEqual({}));
  it('mirrors database rules', () => {
    const e = validateCase({ ...base, title: 'ab', category_id: '', reporter_name: ' ', priority: 'x', due_date: '2026-12-01' });
    expect(Object.keys(e).sort()).toEqual(['category_id', 'due_date', 'priority', 'reporter_name', 'title']);
  });
  it('payload trims and nulls empty strings', () => {
    const p = toCasePayload({ ...base, title: '  abc  ', department: '  ' });
    expect(p.title).toBe('abc');
    expect(p.department).toBeNull();
    expect(p.assigned_to).toBeNull();
    expect(p.due_date).toBeNull();
    expect(p.module_id).toBeNull();
    expect(p.function_id).toBeNull();
  });
  it('module/function are optional; function is dropped without a module', () => {
    expect(toCasePayload({ ...base, module_id: 'm1', function_id: 'f1' })).toMatchObject({ module_id: 'm1', function_id: 'f1' });
    expect(toCasePayload({ ...base, module_id: '', function_id: 'f1' })).toMatchObject({ module_id: null, function_id: null });
  });
});

describe('passwords', () => {
  it('needs 8+ chars with letters and numbers', () => {
    expect(validatePassword('abc12345')).toBeNull();
    expect(validatePassword('abcdefgh')).not.toBeNull();
    expect(validatePassword('a1')).not.toBeNull();
  });
});

describe('files', () => {
  it('allows listed types and falls back to extension', () => {
    expect(resolveFileType({ name: 'a.csv', type: '' })).toBe('text/csv');
    expect(checkFile({ name: 'a.exe', type: 'application/x-msdownload', size: 10 })).toMatch('ບໍ່ຮອງຮັບ');
    expect(checkFile({ name: 'a.pdf', type: 'application/pdf', size: 11 * 1024 * 1024 })).toMatch('ໃຫຍ່ເກີນ');
    expect(checkFile({ name: 'a.pdf', type: 'application/pdf', size: 100 })).toBeNull();
  });
  it('makes safe storage names', () => {
    expect(safeStorageName('../../รายงาน ปี 2569.PDF')).toBe('2569.pdf');
    expect(safeStorageName('my report (final).docx')).toBe('my-report-final.docx');
    expect(safeStorageName('ภาษาไทย.png')).toBe('file.png');
  });
});

describe('csv', () => {
  it('escapes quotes, commas and formula injection, adds BOM', () => {
    const csv = toCsv([{ a: 'x,"y"', b: '=SUM(A1)' }], [
      { header: 'A', value: (r) => r.a }, { header: 'B', value: (r) => r.b },
    ]);
    expect(csv.startsWith('﻿')).toBe(true);
    expect(csv).toContain('"x,""y"""');
    expect(csv).toContain("'=SUM(A1)");
  });
});

describe('errors', () => {
  it('maps known messages to Thai', () => {
    expect(toThaiError(new TypeError('Failed to fetch'))).toMatch('ອິນເຕີເນັດ');
    expect(toThaiError({ message: 'new row violates row-level security policy' })).toBe('ທ່ານບໍ່ມີສິດເຮັດລາຍການນີ້');
    expect(toThaiError({ message: 'Invalid login credentials' })).toBe('ອີເມວ ຫຼື ລະຫັດຜ່ານບໍ່ຖືກຕ້ອງ');
  });
});

describe('dates', () => {
  it('uses Bangkok time for today', () => {
    expect(todayBangkok(new Date('2026-12-08T18:30:00Z'))).toBe('2026-12-09');
  });
  it('adds days and detects overdue', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(isOverdue('2026-12-01', 'in_progress', '2026-12-09')).toBe(true);
    expect(isOverdue('2026-12-01', 'closed', '2026-12-09')).toBe(false);
    expect(isOverdue(null, 'new', '2026-12-09')).toBe(false);
  });
  it('formats date-only values without shifting the day', () => {
    expect(formatDate('2026-12-09')).toContain('9');
  });
});

describe('dueInfo', () => {
  it('is empty for closed cases or no due date', () => {
    expect(dueInfo('2026-12-01', 'resolved', '2026-12-14')).toBeNull();
    expect(dueInfo(null, 'new', '2026-12-14')).toBeNull();
  });
  it('tells overdue, due today, soon and later apart', () => {
    expect(dueInfo('2026-12-12', 'new', '2026-12-14')?.tone).toBe('over');
    expect(dueInfo('2026-12-12', 'new', '2026-12-14')?.text).toContain('2');
    expect(dueInfo('2026-12-14', 'pending', '2026-12-14')?.tone).toBe('soon');
    expect(dueInfo('2026-12-17', 'in_progress', '2026-12-14')?.tone).toBe('soon');
    expect(dueInfo('2026-12-24', 'in_progress', '2026-12-14')).toEqual({ text: expect.stringContaining('10'), tone: 'normal' });
  });
  it('counts days across month ends', () => expect(daysBetween('2026-11-30', '2026-12-02')).toBe(2));
});
