import type { CatalogueCourse, CourseBundle, CurriculumData, FacultyFramework } from '@plannerpromax/curriculum';
import { codesInText, coreqTree, programmeEntry, type CourseFacts, type PrereqTree } from '@plannerpromax/domain';
import { useEffect, useState } from 'react';
import { unpackCourses } from './course-pack';

/**
 * The researched degree data lives in the repository's config/ folder, shared with the original planner.
 * It is split into lazy chunks so the first screen does not wait for 4 MB of JSON.
 */
const faculties = import.meta.glob<FacultyFramework>('../../../../config/faculties/*.json', { import: 'default' });
const research = import.meta.glob<CourseBundle[]>('../../../../config/course-research/*.json', { import: 'default' });

type RawCourse = CatalogueCourse & { rawPreclusion?: string; rawPrerequisite?: string; rawCorequisite?: string };

let pending: Promise<CurriculumData> | null = null;
let loaded: CurriculumData | null = null;

/** The degree data if it has loaded, for code that cannot wait for it. */
export const loadedCurriculum = (): CurriculumData | null => loaded;

export function loadCurriculum(): Promise<CurriculumData> {
  pending ??= (async () => {
    const [catalogue, additional, guidance, nusCollege, courses, frameworkList, bundleList] = await Promise.all([
      import('../../../../config/catalogue.json').then((m) => m.default),
      import('../../../../config/additional-programmes.json').then((m) => m.default),
      import('../../../../config/study-guidance.json').then((m) => m.default),
      import('../../../../config/nus-college.json').then((m) => m.default),
      import('../../../../config/course-catalogue.json').then((m) => unpackCourses(m.default)),
      Promise.all(Object.values(faculties).map((load) => load())),
      Promise.all(Object.values(research).map((load) => load())),
    ]);
    return (loaded = {
      catalogue,
      additional,
      guidance,
      nusCollege,
      courses,
      frameworks: Object.fromEntries(frameworkList.map((f) => [f.family, f.versions])),
      courseBundles: bundleList.flat(),
    } as unknown as CurriculumData);
  })();
  pending.catch(() => {
    pending = null;
  });
  return pending;
}

export type CurriculumState = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; data: CurriculumData };

export function useCurriculum(): CurriculumState {
  const [state, setState] = useState<CurriculumState>({ status: 'loading' });
  useEffect(() => {
    let live = true;
    loadCurriculum()
      .then((data) => live && setState({ status: 'ready', data }))
      .catch((e: Error) => live && setState({ status: 'error', message: e.message }));
    return () => {
      live = false;
    };
  }, []);
  return state;
}

/** Facts about a course from the bundled catalogue, newest year first. Exam dates come from NUSMods later. */
export function catalogueFacts(data: CurriculumData, code: string): CourseFacts | undefined {
  const years = Object.keys(data.courses ?? {})
    .sort()
    .reverse();
  for (const y of years) {
    const c = data.courses?.[y]?.[code] as RawCourse | undefined;
    if (c)
      return {
        prereqTree: (c.prereqTree as PrereqTree | null) ?? null,
        programmeEntry: programmeEntry(c.rawPrerequisite),
        coreqTree: coreqTree(c.rawCorequisite),
        offered: c.s,
        preclusions: codesInText(c.rawPreclusion, code),
      };
  }
  return undefined;
}
