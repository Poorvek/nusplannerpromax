import { describe, expect, it } from 'vitest';
import { buildDraftPlan, type SetupAnswers } from '../src';
import { loadConfig } from './load';

const data = loadConfig();

const answers = (degreeId: string, took?: string): SetupAnswers => ({
  matricYear: 2024,
  degreeId,
  combination: { secondDegree: null, secondMajors: [], minors: [], totalUnits: null },
  currentSem: 'Y1S2',
  exchangeSems: [],
  internships: [],
  history: took ? [{ code: took, title: took, units: 4, sem: 'Y1S1', grade: '' }] : [],
  prefer: [],
});
const planned = (a: SetupAnswers) => buildDraftPlan(data, a)!.modules.map((m) => m.code);

describe('a named pillar course drops out once another course clears the pillar', () => {
  it('drops ES2660 once GEX1000 clears Critique & Expression', () => {
    expect(planned(answers('soc-cs'))).toContain('ES2660');
    expect(planned(answers('soc-cs', 'GEX1000'))).not.toContain('ES2660');
  });

  it('keeps a CS1010 course that CS2040 needs, even once GEI1001 clears Digital Literacy', () => {
    // A choice of CS1010 courses is suggested as an open slot rather than planned.
    expect(JSON.stringify(buildDraftPlan(data, answers('soc-bais', 'GEI1001')))).toContain('CS1010S');
  });
});
