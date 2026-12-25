import { describe, expect, it } from 'vitest';
import catalogue from '../../../config/course-catalogue.json';

// scripts/build-course-catalogue.mjs must keep writing this shape
describe('the bundled course catalogue', () => {
  it.each(Object.entries(catalogue))('has the expected fields for every %s course', (year, courses) => {
    const bad = Object.entries(courses as Record<string, Record<string, unknown>>).filter(
      ([code, c]) =>
        typeof c.t !== 'string' ||
        typeof c.u !== 'number' ||
        !Array.isArray(c.s) ||
        ['rawPrerequisite', 'rawPreclusion', 'rawCorequisite'].some((k) => typeof c[k] !== 'string') ||
        c.prereqTree === undefined ||
        typeof c.manualPrerequisite !== 'boolean' ||
        c.source !== `https://api.nusmods.com/v2/${year}-${Number(year) + 1}/modules/${code}.json`,
    );
    expect(bad.map(([code]) => code)).toEqual([]);
  });
});
