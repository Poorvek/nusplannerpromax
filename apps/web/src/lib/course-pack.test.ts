import { describe, expect, it } from 'vitest';
import catalogue from '../../../../config/course-catalogue.json';
import { packCourses, unpackCourses } from './course-pack';

describe('the packed course catalogue', () => {
  const packed = JSON.stringify(packCourses(catalogue));

  it('unpacks to the same courses, without the fields the app never reads', () => {
    const expected = Object.fromEntries(
      Object.entries(catalogue).map(([year, courses]) => [
        year,
        Object.fromEntries(Object.entries(courses).map(([code, { source: _s, manualPrerequisite: _m, ...kept }]) => [code, kept])),
      ]),
    );
    expect(unpackCourses(JSON.parse(packed))).toEqual(expected);
  });

  it('is much smaller than the file', () => {
    expect(packed.length).toBeLessThan(JSON.stringify(catalogue).length * 0.6);
  });
});
