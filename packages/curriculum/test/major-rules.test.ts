import { describe, expect, it } from 'vitest';
import { emptyPlan } from '@plannerpromax/domain';
import { codeMatches, listCategory, majorRuleIssues, resolveDegree, suggestedCategory } from '../src';
import { loadConfig } from './load';

const data = loadConfig();

const mods = (...codes: string[]) => codes.map((code) => ({ code, units: 4 }));

describe('major rules', () => {
  it('asks for units at a level or above', () => {
    const rules = {
      levels: [
        { level: 3, minUnits: 12 },
        { level: 4, minUnits: 8 },
      ],
    };
    expect(majorRuleIssues(rules, mods('EC1101E', 'EC3101', 'EC4101'))).toEqual(['Needs 4u more at level 3000 or above.', 'Needs 4u more at level 4000 or above.']);
    expect(majorRuleIssues(rules, mods('EC3101', 'EC4101', 'EC4102'))).toEqual([]);
  });

  it('asks for a minimum from a set and caps another', () => {
    const rules = {
      atLeast: [{ name: 'BT-coded electives', prefixes: ['BT'], minUnits: 12 }],
      atMost: [{ name: 'LSM22xx courses', prefixes: ['LSM22'], maxUnits: 8 }],
    };
    expect(majorRuleIssues(rules, mods('BT4012', 'LSM2201', 'LSM2202', 'LSM2203'))).toEqual([
      'Needs 8u more from BT-coded electives.',
      'Only 8u from LSM22xx courses can count (12u planned).',
    ]);
  });

  it('leaves excluded courses off an elective list', () => {
    const lists = [{ category: 'CORE', codes: [], prefixes: ['MA3', 'MA4'], exclude: ['MA3288', 'MA4288'] }];
    expect(listCategory(lists, 'MA3209')).toBe('CORE');
    expect(listCategory(lists, 'MA3288')).toBeNull();
    expect(listCategory(lists, 'MA4288R')).toBeNull();
  });

  it('matches a bare subject only to that subject', () => {
    expect(codeMatches('GE', 'GE3201')).toBe(true);
    expect(codeMatches('GE', 'GEA1000')).toBe(false);
    expect(codeMatches('LSM22', 'LSM2201')).toBe(true);
  });

  it('come from the researched data', () => {
    expect(resolveDegree(data, 'soc-cs', 2025)?.majorRules?.levels).toEqual([{ level: 4, minUnits: 12 }]);
    const plan = emptyPlan({ id: 'p', name: 'P', matricYear: 2025, degreeId: 'chs-fos-mathematics' });
    expect(suggestedCategory(data, plan, 'MA3209')).toBe('CORE');
    expect(suggestedCategory(data, plan, 'MA3288')).toBe('UE');
  });
});
