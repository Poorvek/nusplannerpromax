import type { ResolvedDegree } from './resolve';
import type { CurriculumData, NusCollegeTrack, Requirement } from './types';

const covers = (t: NusCollegeTrack, family: string, programme: string) =>
  t.families.includes(family) && !t.except?.includes(programme) && (!t.programmes || t.programmes.includes(programme));

/** The entry for a programme and intake; one naming the programme beats one for its whole family. */
export function nusCollegeTrack(data: CurriculumData, family: string, programme: string, year: number): NusCollegeTrack | null {
  const found = data.nusCollege?.tracks.filter((t) => covers(t, family, programme) && year >= t.from && year <= t.to) ?? [];
  return found.find((t) => t.programmes) ?? found[0] ?? null;
}

/** Whether any intake of this programme is covered. */
export function nusCollegeAdmits(data: CurriculumData, family: string, programme: string): boolean {
  return !!data.nusCollege?.tracks.some((t) => covers(t, family, programme));
}

/**
 * The degree as a NUS College student takes it: NUS College requirements in place of the home common curriculum
 * they fulfil, with unrestricted electives making up the rest of the degree total.
 */
export function applyNusCollege(data: CurriculumData, degree: ResolvedDegree, track: NusCollegeTrack): ResolvedDegree {
  const nus = data.nusCollege!;
  const components = track.nusc.map((key) => nus.components[key]!);
  const added: Requirement[] = components.map(({ labels: _labels, check: _check, ...r }) => r);
  const home = degree.requirements.flatMap((r) => {
    const units = track.home[r.id];
    if (units !== undefined) return [{ ...r, units }];
    return r.categories.includes('CORE') || r.categories.includes('UE') ? [r] : [];
  });
  const isElective = (r: Requirement) => r.categories.includes('UE') && !r.categories.includes('CORE');
  const required = [...home.filter((r) => !isElective(r)), ...added];
  const rest = (degree.totalUnits ?? 0) - required.reduce((n, r) => n + (r.units ?? 0), 0);
  const requirements = [...required, ...home.filter(isElective).map((r) => ({ ...r, units: rest }))];

  const categories = { ...degree.categories };
  const used = new Set(requirements.flatMap((r) => r.categories));
  for (const c of degree.requirements.flatMap((r) => r.categories)) if (!used.has(c)) delete categories[c];
  for (const c of components) Object.assign(categories, c.labels);

  const requiredCourses = degree.requiredCourses
    .filter((g) => !g.codes.some((c) => track.drop.includes(c)))
    .map((g) => (g.codes.some((c) => track.majorCourses?.includes(c)) ? { ...g, category: 'CORE' } : g));
  if (track.cc) requiredCourses.push({ ...nus.culturesAndConnections, source: track.source });

  const checks = [...nus.checks, ...components.flatMap((c) => c.check ?? []), ...(track.checks ?? [])];
  return {
    ...degree,
    categories,
    requirements,
    requiredCourses,
    manualChecks: [...degree.manualChecks.filter((m) => !track.dropChecks?.includes(m.name)), ...checks.map((c) => ({ ...c, source: track.source }))],
    sources: [...degree.sources, ['NUS College requirements', track.source]],
  };
}
