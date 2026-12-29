import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { CourseBundle, CurriculumData, FacultyFramework } from '../src';

export const CONFIG_DIR = resolve(import.meta.dirname, '../../../config');
const read = (p: string) => JSON.parse(readFileSync(resolve(CONFIG_DIR, p), 'utf8'));
const jsonFiles = (dir: string) =>
  readdirSync(resolve(CONFIG_DIR, dir))
    .filter((n) => n.endsWith('.json'))
    .sort();

/** Loads config/ from disk, mirroring what the web app bundles. */
export function loadConfig(): CurriculumData {
  return {
    catalogue: read('catalogue.json'),
    frameworks: Object.fromEntries(
      jsonFiles('faculties').map((n) => {
        const f = read(`faculties/${n}`) as FacultyFramework;
        return [f.family, f.versions];
      }),
    ),
    courseBundles: jsonFiles('course-research').flatMap((n) => read(`course-research/${n}`) as CourseBundle[]),
    additional: read('additional-programmes.json'),
    guidance: read('study-guidance.json'),
    courses: read('course-catalogue.json'),
    nusCollege: read('nus-college.json'),
  };
}
