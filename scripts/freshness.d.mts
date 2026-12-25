export const LEAD_DAYS: number;
export function academicYearOf(day: string): number;
export function freshnessWarnings(
  today: string,
  data: {
    calendar: { years: Record<string, unknown> };
    festivalYears: number[];
    catalogueYears: number[];
    latestResearchedCohort: number;
  },
): string[];
