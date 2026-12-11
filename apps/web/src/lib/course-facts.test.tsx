import { buildSemesters, emptyPlan, newModule } from '@plannerpromax/domain';
import { cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useCourseFacts } from './course-facts';

vi.mock('./curriculum', () => ({ useCurriculum: () => ({ status: 'loading' }) }));
vi.mock('./nusmods', () => ({
  getModule: vi.fn(async (year: number, code: string) => ({ value: {
    moduleCode: code, acadYear: `${year}-${year + 1}`, title: 'Test', moduleCredit: 4,
    semesterData: [{ semester: 1, timetable: [], examDate: `${year}-11-20T09:00:00+08:00` }],
  } })),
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
