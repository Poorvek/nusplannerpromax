import type { Plan, PlanModule, Slot } from './schema';
import { semesterIndex, type Semester } from './semesters';

/** Does this course fill this open space? Listed spaces take their own courses; a GE or other unlisted space takes its category. */
export function fitsSpace(s: Slot, m: Pick<PlanModule, 'code' | 'category'>): boolean {
  if (s.kind === 'internship' || s.kind === 'exchange') return false;
  return s.codes.length ? s.codes.includes(m.code) : s.category === m.category && s.category !== 'UE';
}

/**
 * A course added on its own fills the open space it fits, the nearest semester first, so its units aren't counted
 * twice. The course takes the space's programme. Returns the space it filled, if any.
 * A course `replaced` by this one leaves alone the spaces it would have filled itself: that requirement is already met.
 */
export function fillOpenSpace(plan: Pick<Plan, 'slots'>, m: PlanModule, semesters: readonly Semester[], replaced?: Pick<PlanModule, 'code' | 'category'>): Slot | null {
  if (m.exchange) return null;
  const at = semesterIndex(semesters, m.sem);
  const gap = (s: Slot) => (s.sem === null ? Infinity : Math.abs(semesterIndex(semesters, s.sem) - at));
  const space = plan.slots.filter((s) => fitsSpace(s, m) && !(replaced && fitsSpace(s, replaced))).sort((a, b) => gap(a) - gap(b))[0];
  if (!space) return null;
  if (space.codes.length) m.category = space.category;
  if (space.programme && !m.programmes.includes(space.programme)) m.programmes.push(space.programme);
  if (space.units > m.units) space.units -= m.units;
  else plan.slots = plan.slots.filter((s) => s !== space);
  return space;
}
