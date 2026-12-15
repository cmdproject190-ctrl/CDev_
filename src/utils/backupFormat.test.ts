import { describe, expect, it } from 'vitest';
import { EXCEL_CELL_MAX, backupFileName, columnsOf, daysSince, toCell, toSheetRows } from './backupFormat';

describe('backupFormat', () => {
  it('collects columns from every row in first-seen order', () => {
    expect(columnsOf([{ a: 1, b: 2 }, { b: 3, c: 4 }])).toEqual(['a', 'b', 'c']);
  });
  it('keeps numbers and booleans, stores objects as JSON, blanks null', () => {
    expect(toCell(5).value).toBe(5);
    expect(toCell(false).value).toBe(false);
    expect(toCell({ status: 'new' }).value).toBe('{"status":"new"}');
    expect(toCell(null).value).toBeNull();
    expect(toCell(undefined).value).toBeNull();
  });
  it('cuts text longer than an Excel cell and reports it', () => {
    const c = toCell('x'.repeat(EXCEL_CELL_MAX + 10));
    expect(c.truncated).toBe(true);
    expect((c.value as string).length).toBe(EXCEL_CELL_MAX);
  });
  it('builds sheet rows with missing keys as null', () => {
    const r = toSheetRows([{ id: '1', note: 'a' }, { id: '2' }]);
    expect(r.header).toEqual(['id', 'note']);
    expect(r.data).toEqual([['1', 'a'], ['2', null]]);
    expect(r.truncatedCells).toBe(0);
    expect(toSheetRows([]).header).toEqual([]);
  });
  it('names files with Bangkok date and time', () => {
    expect(backupFileName('xlsx', new Date('2026-12-15T17:05:00Z'))).toBe('cmd-backup-20261216-0005.xlsx');
    expect(backupFileName('json', new Date('2026-12-15T07:30:00Z'))).toBe('cmd-backup-20261215-1430.json');
  });
  it('counts whole days since the last backup', () => {
    expect(daysSince('2026-12-08T10:00:00Z', new Date('2026-12-15T09:59:00Z'))).toBe(6);
    expect(daysSince('2026-12-08T10:00:00Z', new Date('2026-12-15T10:00:00Z'))).toBe(7);
  });
});
