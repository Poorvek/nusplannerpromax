import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { academicYear, createNusmodsClient, currentAcademicYearStart, NusmodsError, searchModules } from '../src';

const is3150 = JSON.parse(readFileSync(fileURLToPath(new URL('./IS3150.json', import.meta.url)), 'utf8'));
const respond = (body: unknown, status = 200) => vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }));

describe('NUSMods client', () => {
  it('parses a real module detail response', async () => {
    const fetch = respond(is3150);
    const m = await createNusmodsClient({ fetch }).module('2026-2027', ' is3150 ');
    expect(fetch).toHaveBeenCalledWith('https://api.nusmods.com/v2/2026-2027/modules/IS3150.json', expect.objectContaining({ credentials: 'omit' }));
    expect(m).toMatchObject({ moduleCode: 'IS3150', moduleCredit: 4, title: 'Digital Marketing in the Age of AI' });
    expect(m.semesterData[0]?.timetable[0]).toMatchObject({ lessonType: 'Tutorial', day: 'Friday' });
    expect(m.prereqTree).toEqual({ or: ['IS2101:D', 'ES2002:D', 'NTW%:D'] });
  });

  it('reports missing modules and bad codes clearly', async () => {
    const client = createNusmodsClient({ fetch: respond({}, 404) });
    await expect(client.module('2026-2027', 'IS9999')).rejects.toMatchObject({ kind: 'not-found' });
    await expect(client.module('2026-2027', 'not a code')).rejects.toBeInstanceOf(NusmodsError);
  });

  it('rejects responses in the wrong shape', async () => {
    const client = createNusmodsClient({ fetch: respond([{ nope: true }]) });
    await expect(client.moduleList('2026-2027')).rejects.toMatchObject({ kind: 'invalid' });
  });

  it('turns network failures into a readable error', async () => {
    const client = createNusmodsClient({
      fetch: vi.fn(async () => {
        throw new TypeError('Failed to fetch');
      }),
    });
    await expect(client.moduleList('2026-2027')).rejects.toMatchObject({ kind: 'network' });
  });

  it('works out academic years', () => {
    expect(academicYear(2026)).toBe('2026-2027');
    expect(currentAcademicYearStart(new Date('2026-12-09'))).toBe(2026);
    expect(currentAcademicYearStart(new Date('2027-03-01'))).toBe(2026);
    expect(currentAcademicYearStart(new Date('2027-08-01'))).toBe(2027);
  });
});

describe('module search', () => {
  const list = [
    { moduleCode: 'IS3150', title: 'Digital Marketing in the Age of AI', semesters: [2] },
    { moduleCode: 'IS3103', title: 'Digital Transformation and Leadership Communication', semesters: [1, 2] },
    { moduleCode: 'IS1108', title: 'Digital Ethics and Data Privacy', semesters: [1, 2] },
    { moduleCode: 'CS2040', title: 'Data Structures and Algorithms', semesters: [1, 2] },
  ];

  it('ranks exact code, then code prefix, then title words', () => {
    expect(searchModules(list, 'is3150').map((m) => m.moduleCode)).toEqual(['IS3150']);
    expect(searchModules(list, 'IS3').map((m) => m.moduleCode)).toEqual(['IS3103', 'IS3150']);
    expect(searchModules(list, 'digital marketing').map((m) => m.moduleCode)).toEqual(['IS3150']);
  });

  it('filters by semester offered', () => {
    expect(searchModules(list, 'digital', { semester: 1 }).map((m) => m.moduleCode)).toEqual(['IS1108', 'IS3103']);
  });
});
