import outcomes from '../../../../../config/graduate-outcomes.json';

export interface Outcome {
  /** Degree name as the survey reports it. */
  ges: string | null;
  year: number | null;
  employed: number | null;
  ftPerm: number | null;
  medianPay: number | null;
  scope?: 'exact' | 'broad' | 'closest' | 'none';
  note?: string;
}

const data = outcomes as unknown as { _source?: string; degrees?: Record<string, Outcome | undefined> };
export const OUTCOMES_SOURCE = data._source;

/** Survey figures, then the note one idea per line. Empty when there is nothing to say. */
export function outcomeLines(o: Outcome | undefined): { figures: string[]; notes: string[] } {
  const figures: string[] = [];
  if (o?.employed != null) figures.push(`${o.employed}% employed`);
  if (o?.medianPay != null) figures.push(`$${o.medianPay.toLocaleString('en-SG')} median a month`);
  if (figures.length && o?.year != null) figures.push(`GES ${o.year}`);
  const notes = (o?.note ?? '')
    .split('. ')
    .map((n) => n.trim())
    .filter(Boolean);
  return { figures, notes };
}

export const degreeOutcome = (degreeId: string | null): Outcome | undefined => (degreeId ? data.degrees?.[degreeId] : undefined);
