import { expect, it } from 'vitest';
import { categoriesInOrder, requiredCategory, resolveDegree, suggestedCategoryForDegree } from '../src';
import { loadConfig } from './load';

const data = loadConfig();

// Every course a degree lists (ID/CD lists, major electives, compulsory groups) counts towards what the list says,
// whether added to the plan or ticked as taken in setup. Compulsory courses win over a list they also appear on.
it('every listed course, in every degree and cohort, counts towards its list', () => {
  const wrong: string[] = [];
  for (const d of data.catalogue.faculties.flatMap((f) => f.degrees)) {
    for (const year of [2023, 2024, 2025]) {
      const deg = resolveDegree(data, d.id, year);
      if (!deg) continue;
      const lists = [...deg.requirements.flatMap((r) => r.lists ?? []), ...deg.majorElectives];
      for (const l of lists)
        for (const code of l.codes) {
          const got = suggestedCategoryForDegree(data, deg, code);
          const want = requiredCategory(data, deg, code).category || l.category;
          if (got !== want) wrong.push(`${d.id} ${year} ${code}: ${got}, not ${want}`);
          if (categoriesInOrder(data, deg, [{ code, units: 4 }])[0] !== got) wrong.push(`${d.id} ${year} ${code}: differs when taken`);
        }
      for (const g of deg.requiredCourses)
        for (const code of g.codes) {
          const want = requiredCategory(data, deg, code, g).category;
          if (want && suggestedCategoryForDegree(data, deg, code) !== want) wrong.push(`${d.id} ${year} ${code}: not ${want}`);
        }
    }
  }
  expect(wrong).toEqual([]);
});
