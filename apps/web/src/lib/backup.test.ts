import { emptyPlan } from '@plannerpromax/domain';
import { describe, expect, it } from 'vitest';
import { needsBackupReminder } from './backup';

const now = new Date('2026-12-20T00:00:00Z');
const plan = (createdAt: string, updatedAt: string) => ({ ...emptyPlan({ id: 'p', name: 'P', matricYear: 2025 }), createdAt, updatedAt });

describe('backup reminder', () => {
  it('reminds after the first day when nothing was ever exported', () => {
    expect(needsBackupReminder(plan('2026-12-19T12:00:00Z', '2026-12-19T12:00:00Z'), undefined, undefined, now)).toBe(false);
    expect(needsBackupReminder(plan('2026-12-10T00:00:00Z', '2026-12-10T00:00:00Z'), undefined, undefined, now)).toBe(true);
  });

  it('reminds only when the plan changed since an export older than 14 days', () => {
    expect(needsBackupReminder(plan('2026-11-01T00:00:00Z', '2026-12-19T00:00:00Z'), '2026-12-01T00:00:00Z', undefined, now)).toBe(true);
    expect(needsBackupReminder(plan('2026-11-01T00:00:00Z', '2026-11-20T00:00:00Z'), '2026-12-01T00:00:00Z', undefined, now)).toBe(false);
    expect(needsBackupReminder(plan('2026-11-01T00:00:00Z', '2026-12-19T00:00:00Z'), '2026-12-15T00:00:00Z', undefined, now)).toBe(false);
  });

  it('stays quiet for three days after being dismissed', () => {
    expect(needsBackupReminder(plan('2026-11-01T00:00:00Z', '2026-12-19T00:00:00Z'), undefined, '2026-12-18T00:00:00Z', now)).toBe(false);
  });
});
