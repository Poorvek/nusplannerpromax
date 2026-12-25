// When is the hand-kept data about to run out? Pure date logic, so tests can pass any "today".

/** How long before something is needed the warning starts. */
export const LEAD_DAYS = 60;

const shift = (day, days) => new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

/** The year an academic year starts in: classes begin in August. */
export const academicYearOf = (day) => Number(day.slice(0, 4)) - (day.slice(5) < '08-01' ? 1 : 0);

/**
 * `today` is yyyy-mm-dd. `festivalYears` are the years with moving festival dates,
 * `catalogueYears` the academic years in the bundled course catalogue.
 */
export function freshnessWarnings(today, { calendar, festivalYears, catalogueYears, latestResearchedCohort }) {
  const out = [];
  const soon = shift(today, LEAD_DAYS);
  const calendarFile = 'config/academic-calendar.json';

  for (const [year, terms] of Object.entries(calendar.years)) {
    for (const [key, name] of [
      ['sem1', 'Semester 1'],
      ['sem2', 'Semester 2'],
    ]) {
      const sem = terms[key];
      if (!sem) continue;
      const label = `AY${year} ${name}`;
      if (sem.classesStart <= soon && today < sem.classesStart && !sem.courseReg)
        out.push(`${label}: classes start ${sem.classesStart} and there is no CourseReg schedule (${calendarFile}).`);
      // from before the exams until a while after them
      if (sem.exams && sem.exams[0] <= soon && today <= shift(sem.exams[1], LEAD_DAYS)) {
        if (!sem.results) out.push(`${label}: no results release date (${calendarFile}).`);
        if (!sem.suDeclaration) out.push(`${label}: no S/U declaration period (${calendarFile}).`);
      }
    }
  }

  // the academic year in progress, or the one starting within the lead time
  const year = academicYearOf(soon);
  if (!calendar.years[year]) out.push(`The academic calendar has no AY${year} (${calendarFile}).`);
  if (!catalogueYears.includes(year)) out.push(`The course catalogue has no AY${year}. See docs/data-sources/course-data.md.`);
  if (latestResearchedCohort < year) out.push(`The AY${year} intake has not been researched (latestResearchedCohort is ${latestResearchedCohort} in config/catalogue.json).`);

  // from October, look ahead to the coming year instead
  const festivalYear = Number(today.slice(0, 4)) + (today.slice(5) >= '10-01' ? 1 : 0);
  if (!festivalYears.includes(festivalYear)) out.push(`No moving festival dates for ${festivalYear} (apps/web/src/features/festive/festivals.ts).`);
  return out;
}
