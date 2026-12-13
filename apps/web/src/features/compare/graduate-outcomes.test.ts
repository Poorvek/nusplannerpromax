import { describe, expect, it } from 'vitest';
import { degreeOutcome, outcomeLines } from './graduate-outcomes';

const none = { ges: null, year: null, employed: null, ftPerm: null, medianPay: null };

describe('outcomeLines', () => {
  it('shows figures, then the note one idea per line', () => {
    const o = {
      ges: 'BSc',
      year: 2024,
      employed: 85.9,
      ftPerm: 77,
      medianPay: 5400,
      scope: 'closest' as const,
      note: 'Closest: Information Systems. New degree, no graduates surveyed yet.',
    };
    expect(outcomeLines(o)).toEqual({
      figures: ['85.9% employed', '$5,400 median a month', 'GES 2024'],
      notes: ['Closest: Information Systems', 'New degree, no graduates surveyed yet.'],
    });
  });

  it('shows only the note when there are no figures', () => {
    expect(outcomeLines({ ...none, scope: 'none', note: 'Not surveyed.' })).toEqual({ figures: [], notes: ['Not surveyed.'] });
  });

  it('is empty for a missing degree', () => {
    expect(outcomeLines(undefined)).toEqual({ figures: [], notes: [] });
    expect(degreeOutcome(null)).toBeUndefined();
    expect(degreeOutcome('no-such-degree')).toBeUndefined();
  });
});
