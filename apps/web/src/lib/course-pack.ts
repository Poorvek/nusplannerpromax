/**
 * A smaller form of config/course-catalogue.json for the browser to download.
 * vite.config.ts packs it at build time and lib/curriculum.ts unpacks it.
 * Most courses are the same from year to year, so a repeat is sent as 0.
 */
type Course = Record<string, unknown>;
type Years = Record<string, Record<string, Course | 0>>;

export function packCourses(catalogue: Record<string, Record<string, Course>>): Years {
  const last = new Map<string, string>();
  const packed: Years = {};
  for (const year of Object.keys(catalogue).sort()) {
    packed[year] = {};
    for (const [code, course] of Object.entries(catalogue[year]!)) {
      // the app never reads these two
      const { source: _source, manualPrerequisite: _manual, ...kept } = course;
      const text = JSON.stringify(kept);
      packed[year][code] = last.get(code) === text ? 0 : kept;
      last.set(code, text);
    }
  }
  return packed;
}

/** Puts the repeats back. A catalogue that was never packed (tests read the file itself) passes through unchanged. */
export function unpackCourses(packed: Years): Record<string, Record<string, Course>> {
  const last = new Map<string, Course>();
  return Object.fromEntries(
    Object.keys(packed)
      .sort()
      .map((year) => [
        year,
        Object.fromEntries(
          Object.entries(packed[year]!).map(([code, course]) => {
            const full = course || last.get(code)!;
            last.set(code, full);
            return [code, full];
          }),
        ),
      ]),
  );
}
