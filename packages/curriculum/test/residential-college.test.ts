import { emptyPlan, newModule } from '@plannerpromax/domain';
import { describe, expect, it } from 'vitest';
import {
  buildDraftPlan,
  courseInfo,
  emptyCombination,
  pillarFor,
  requirementProgress,
  residentialCourse,
  resolveDegree,
  suggestedCategoryForDegree,
  type SetupAnswers,
} from '../src';
import { loadConfig } from './load';
const data = loadConfig();

describe('residential course coverage', () => {
  it.each([2024, 2025, 2026])('bundles the residential offerings with units and real semester data for %s', (year) => {
    const entries = Object.entries(data.courses![year]!).filter(([code]) => residentialCourse(code));
    expect(entries.length).toBeGreaterThan(100);
    for (const [, info] of entries) {
      expect(info.t).toBeTruthy();
      expect(info.u).toBeGreaterThan(0);
      expect(info.s.length).toBeGreaterThan(0);
    }
    for (const code of ['UTC1702B', 'UTC1402', 'UTC1102C', 'UTS2709', 'UTW1001A', 'RVC1000', 'RVN2000', 'RVX1000', 'RVSS1000']) expect(courseInfo(data, code, year)).toBeTruthy();
  });
  it('includes Acacia from its first published year', () => {
    expect(data.courses![2024]!.UTC2851).toBeUndefined();
    expect(data.courses![2025]!.UTC2851).toBeTruthy();
    expect(data.courses![2026]!.UTC2852).toBeTruthy();
  });
  it('suggests the RVRC pillars without treating UTCP as four independent pillar exemptions', () => {
    const degree = resolveDegree(data, 'soc-bais', 2026)!;
    expect(['RVC1000', 'RVN2000', 'RVX1000', 'RVSS1000'].map((c) => suggestedCategoryForDegree(data, degree, c))).toEqual(['GE-CC', 'GE-CN', 'GE-CE', 'GE-SS']);
    expect(suggestedCategoryForDegree(data, degree, 'UTC1702B')).toBe('UE');
    expect(suggestedCategoryForDegree(data, degree, 'UTW1001A')).toBe('UE');
  });
  it('keeps earlier SoC communication requirements and avoids substituting CHS common courses', () => {
    const older = resolveDegree(data, 'soc-cs', 2025)!;
    const newer = resolveDegree(data, 'soc-cs', 2026)!;
    expect(pillarFor(data, older, 'RVX1000')).toBeNull();
    expect(pillarFor(data, newer, 'RVX1000')).toBe('Critique & Expression');
    expect(suggestedCategoryForDegree(data, resolveDegree(data, 'chs-fass-economics', 2026)!, 'RVC1000')).toBe('UE');
    expect(pillarFor(data, resolveDegree(data, 'law-llb', 2026)!, 'RVC1000')).toBeNull();
  });
  it('drops the AY2026 SoC named pillar course when RVX clears it, preserving the earlier cohort', () => {
    const answers = (matricYear: number): SetupAnswers => ({
      degreeId: 'soc-cs',
      matricYear,
      combination: emptyCombination(),
      currentSem: 'Y1S2',
      exchangeSems: [],
      internships: [],
      history: [{ code: 'RVX1000', title: 'RVX1000', units: 4, sem: 'Y1S1', grade: '' }],
      prefer: [],
    });
    expect(buildDraftPlan(data, answers(2025))!.modules.map((m) => m.code)).toContain('ES2660');
    expect(buildDraftPlan(data, answers(2026))!.modules.map((m) => m.code)).not.toContain('ES2660');
  });
  it('shows approval conditions in Degree for residential courses already in a plan', () => {
    const plan = emptyPlan({ id: 'rc-test', name: 'RC test', degreeId: 'soc-bais', matricYear: 2026 });
    plan.modules = [newModule({ id: 'writing', code: 'UTW1001A', title: 'I&E', units: 4, sem: 'Y1S1', category: 'UE' })];
    expect(requirementProgress(data, plan)!.manual.some((m) => m.detail.includes('as a block'))).toBe(true);
  });
});
