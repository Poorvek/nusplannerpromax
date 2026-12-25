import { buildSemesters, emptyPlan, newModule } from '@plannerpromax/domain';
import { cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { factsFromDetail, useCourseFacts } from './course-facts';

vi.mock('./curriculum', () => ({ useCurriculum: () => ({ status: 'loading' }) }));
// NUSMods has published up to AY2026/27. GONE1000 was dropped that year; MD1000 has a page but was never on the list.
vi.mock('./nusmods', () => ({
  getModuleList: vi.fn(async (year: number) => {
    const latest = Math.min(year, 2026);
    const codes = latest === 2026 ? ['CS1010'] : ['CS1010', 'GONE1000'];
    return { acadYear: `${latest}-${latest + 1}`, value: codes.map((moduleCode) => ({ moduleCode, title: 'Test', semesters: [1] })) };
  }),
  getModule: vi.fn(async (year: number, code: string) => ({
    value: {
      moduleCode: code,
      acadYear: `${year}-${year + 1}`,
      title: 'Test',
      moduleCredit: 4,
      semesterData: [{ semester: 1, timetable: [], examDate: `${year}-11-20T09:00:00+08:00` }],
    },
  })),
}));
afterEach(cleanup);

describe('course facts syncing', () => {
  it('reloads exam facts when the same course moves to another academic year', async () => {
    const plan = emptyPlan({ id: 'p', name: 'Test', matricYear: 2025, modules: [newModule({ id: 'm', code: 'CS1010', sem: 'Y1S1' })] });
    const semesters = buildSemesters(2025);
    const { result, rerender } = renderHook(({ p }) => useCourseFacts(p, semesters), { initialProps: { p: plan } });
    await waitFor(() => expect(result.current('CS1010')?.exams?.[1]).toContain('2025-11-20'));
    rerender({ p: { ...plan, modules: [{ ...plan.modules[0]!, sem: 'Y2S1' }] } });
    await waitFor(() => expect(result.current('CS1010')?.exams?.[1]).toContain('2026-11-20'));
  });
});

describe('exam length', () => {
  it('is kept with the exam time, and left out with another year', () => {
    const detail = { moduleCode: 'CS1010', acadYear: '2026/2027', semesterData: [{ semester: 1, examDate: '2026-11-25T01:00:00.000Z', examDuration: 150 }] };
    expect(factsFromDetail(detail as never, undefined, 2026).examMinutes).toEqual({ 1: 150 });
    expect(factsFromDetail(detail as never, undefined, 2027).examMinutes).toEqual({});
  });
});

describe('courses removed from NUSMods', () => {
  const unlisted = async (code: string, sem: string) => {
    const plan = emptyPlan({ id: 'p', name: 'Test', matricYear: 2025, modules: [newModule({ id: 'x', code, sem })] });
    const { result } = renderHook(() => useCourseFacts(plan, buildSemesters(2025)));
    await waitFor(() => expect(result.current(code)?.exams).toBeTruthy());
    return result.current(code)?.unlistedIn;
  };

  it('are flagged for the year that no longer lists them', async () => {
    expect(await unlisted('GONE1000', 'Y2S1')).toBe('AY2026/27');
  });

  it('are not flagged for a year NUSMods has not published', async () => {
    expect(await unlisted('GONE1000', 'Y3S1')).toBeUndefined();
  });

  it('are not confused with courses NUSMods never listed', async () => {
    expect(await unlisted('MD1000', 'Y2S1')).toBeUndefined();
  });
});
