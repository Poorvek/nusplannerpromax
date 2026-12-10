import { describe, expect, it } from 'vitest';
import { majorPrefixes } from '@plannerpromax/curriculum';
import { categoryFilter, filterModules, GE_PREFIX, requirementFilters, type FilterContext } from './course-filter';

const list = [
  { moduleCode: 'GEA1000', title: 'Quantitative Reasoning with Data', semesters: [1, 2] },
  { moduleCode: 'GEX1014', title: 'Logic', semesters: [1] },
  { moduleCode: 'GEI1001', title: 'Computational Reasoning', semesters: [1] },
  { moduleCode: 'GE3204', title: 'Cities for People', semesters: [1] },
  { moduleCode: 'CS1010', title: 'Programming Methodology', semesters: [1, 2] },
  { moduleCode: 'CS3230', title: 'Design and Analysis of Algorithms', semesters: [1, 2] },
  { moduleCode: 'CS2030', title: 'Programming Methodology II', semesters: [1] },
  { moduleCode: 'IS3150', title: 'Digital Marketing', semesters: [2] },
];
const ctx: FilterContext = {
  family: 'soc',
  overlaps: [{ families: ['soc'], codes: ['CS1010'], category: 'GE-DL' }],
  majorPrefixes: ['CS', 'IS'],
};
const codes = (xs: { moduleCode: string }[]) => xs.map((m) => m.moduleCode);

describe('GE pillar filters', () => {
  it('maps every pillar category to a three-letter code', () => {
    expect(Object.values(GE_PREFIX).sort()).toEqual(['GEA', 'GEC', 'GEI', 'GEN', 'GES', 'GEX']);
  });

  it('matches by prefix and not geography GE3xxx codes', () => {
    const f = categoryFilter('GE-DA', 'Data Literacy', ctx);
    expect(codes(filterModules(list, f, '', new Set()))).toEqual(['GEA1000']);
    expect(f.test!('GE3204')).toBe(false);
  });

  it('adds approved overlaps for the degree family only', () => {
    expect(codes(filterModules(list, categoryFilter('GE-DL', 'Digital Literacy', ctx), '', new Set()))).toEqual(['CS1010', 'GEI1001']);
    expect(categoryFilter('GE-DL', 'x', { ...ctx, family: 'cde' }).test!('CS1010')).toBe(false);
  });

  it('leaves out courses already in the plan and applies the query inside the pillar', () => {
    const f = categoryFilter('GE-CE', 'Critique & Expression', ctx);
    expect(filterModules(list, f, '', new Set(['GEX1014']))).toEqual([]);
    expect(codes(filterModules(list, f, 'logic', new Set()))).toEqual(['GEX1014']);
  });
});

describe('other categories', () => {
  it('unrestricted electives take anything not in the plan, and only after typing', () => {
    const f = categoryFilter('UE', 'Unrestricted electives', ctx);
    expect(filterModules(list, f, '', new Set())).toEqual([]);
    expect(codes(filterModules(list, f, 'cs', new Set(['CS1010'])))).toEqual(['CS2030', 'CS3230']);
  });

  it('major electives are the major subject at level 3000 and above', () => {
    const f = categoryFilter('PE', 'Major electives', ctx);
    expect(codes(filterModules(list, f, '', new Set()))).toEqual(['CS3230', 'IS3150']);
  });

  it('major electives do not filter when the major has no subject prefix', () => {
    expect(categoryFilter('PE', 'Major electives', { ...ctx, majorPrefixes: [] }).test).toBeNull();
  });

  it('drops core from a core-and-electives requirement and keeps the others', () => {
    const names = { CORE: 'Core', PE: 'Major electives' };
    expect(requirementFilters(['CORE', 'PE'], names, ctx).map((f) => f.category)).toEqual(['PE']);
    expect(requirementFilters(['ID', 'CD'], { ID: 'Interdisciplinary', CD: 'Cross-disciplinary' }, ctx).map((f) => f.label)).toEqual(['Interdisciplinary', 'Cross-disciplinary']);
    expect(requirementFilters(['CORE'], names, ctx).map((f) => f.category)).toEqual(['CORE']);
  });
});

describe('majorPrefixes', () => {
  it('keeps the main subjects of core courses and skips GE codes', () => {
    const groups = [
      { codes: ['CS1231S', 'CS2030S', 'CS2040S', 'MA1522'], category: 'CORE' },
      { codes: ['IS1108', 'GEA1000'], category: 'CORE' },
      { codes: ['ES2660'], category: 'COMMON' },
    ];
    expect(majorPrefixes(groups)).toEqual(['CS']);
  });
});
