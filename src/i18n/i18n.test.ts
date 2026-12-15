import { describe, expect, it } from 'vitest';
import { EN } from './en';

const sources = import.meta.glob(['../**/*.{ts,tsx}', '!../**/*.test.ts', '!./**'], {
  query: '?raw', import: 'default', eager: true,
}) as Record<string, string>;

function keysInCode(): Map<string, string> {
  const found = new Map<string, string>();
  for (const [file, src] of Object.entries(sources)) {
    for (const m of src.matchAll(/\bt\('((?:[^'\\]|\\.)*)'/g)) {
      found.set(m[1].replace(/\\(.)/g, (_, c: string) => (c === 'n' ? '\n' : c)), file);
    }
  }
  return found;
}

const placeholders = (s: string) => [...s.matchAll(/\{\d+\}/g)].map((m) => m[0]).sort().join();

describe('i18n', () => {
  it('scans the source tree', () => {
    expect(keysInCode().size).toBeGreaterThan(300);
  });

  it('every t() key has an English translation', () => {
    const missing = [...keysInCode()].filter(([k]) => !(k in EN)).map(([k, f]) => `${f}: ${k}`);
    expect(missing).toEqual([]);
  });

  it('translations keep the same {n} placeholders', () => {
    const bad = Object.entries(EN).filter(([k, v]) => placeholders(k) !== placeholders(v)).map(([k]) => k);
    expect(bad).toEqual([]);
  });

  it('no Lao text is left untranslated outside t()', () => {
    const lao = /[຀-໿]/;
    const offenders: string[] = [];
    for (const [file, src] of Object.entries(sources)) {
      src.split('\n').forEach((line, i) => {
        const code = line.replace(/\bt\('(?:[^'\\]|\\.)*'/g, '').replace(/\/\/.*$|\/\*.*?\*\/|^\s*\*.*$/g, '');
        if (lao.test(code)) offenders.push(`${file}:${i + 1}`);
      });
    }
    // labels.ts ມີຊຸດປ້າຍພາສາລາວແບບກຳນົດເອງ (ACTION_LABEL), LangSwitch ສະແດງຊື່ພາສາ,
    // importWords.ts ເປັນຄຳສັບຈັບຄູ່ຫົວຖັນ Excel ທີ່ຕ້ອງມີທັງສອງພາສາສະເໝີ
    expect(offenders.filter((o) => !/labels\.ts|LangSwitch\.tsx|importWords\.ts/.test(o))).toEqual([]);
  });
});
