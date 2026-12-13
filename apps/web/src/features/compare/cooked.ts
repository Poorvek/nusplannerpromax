import { type CourseFacts, type Plan, type Semester } from '@plannerpromax/domain';

export type CookedStage = 'Newbie' | 'Cooking' | 'Cooked';

export interface Cooked {
  score: number;
  stage: CookedStage;
  semId: string;
  semLabel: string;
  hours: number;
  /** Score points added by exams on the same or back-to-back days. */
  crunch: number;
  reasons: string[];
}

/** NUSMods' rule of thumb when a course gives no workload: about 10 hours a week for 4 units. */
const HOURS_PER_UNIT = 2.5;
const INTERNSHIP_HOURS = 40;
const EXCHANGE_UNITS = 20;
const SAME_DAY = 10;
const NEXT_DAY = 7;
const DAY = 86_400_000;
const SGT = 8 * 3_600_000;

export const cookedStage = (score: number): CookedStage => (score >= 70 ? 'Cooked' : score >= 40 ? 'Cooking' : 'Newbie');

/** 40 h is still light, 50 h (a 20u load) mid Cooking, 60 h on the edge of Cooked. */
const hoursScore = (hours: number) => (hours - 15) * 1.5;

/** Exam crunch: points for each pair of exams on the same day or back-to-back days, plus the tightest run. */
export function examCrunch(isoDates: readonly string[]): { points: number; worst: { exams: number; days: number } | null } {
  const days = isoDates.map((d) => Math.floor((Date.parse(d) + SGT) / DAY)).filter((d) => !Number.isNaN(d));
  days.sort((a, b) => a - b);
  let points = 0;
  let worst: { exams: number; days: number } | null = null;
  let start = 0;
  for (let i = 1; i <= days.length; i++) {
    const gap = i < days.length ? days[i]! - days[i - 1]! : Infinity;
    if (gap === 0) points += SAME_DAY;
    else if (gap === 1) points += NEXT_DAY;
    else {
      const run = { exams: i - start, days: days[i - 1]! - days[start]! + 1 };
      if (run.exams > 1 && (!worst || run.exams / run.days > worst.exams / worst.days || (run.exams / run.days === worst.exams / worst.days && run.exams > worst.exams)))
        worst = run;
      start = i;
    }
  }
  return { points, worst };
}

/** How heavy each semester with anything in it is, scored 0 to 100. */
export function semesterLoads(plan: Plan, semesters: readonly Semester[], facts: (code: string) => CourseFacts | undefined): Cooked[] {
  const out: Cooked[] = [];
  for (const s of semesters) {
    const internships = plan.internships.filter((i) => i.sem === s.id);
    const internshipCodes = new Set(internships.map((i) => i.code.toUpperCase()).filter(Boolean));
    // An internship's own course is the internship, not extra study on top.
    const mods = plan.modules.filter((m) => (m.split ? (m.split[s.id] ?? 0) > 0 : m.sem === s.id) && !internshipCodes.has(m.code.toUpperCase()));
    const slots = plan.slots.filter((x) => x.sem === s.id);
    const exchange = plan.exchangeSems.includes(s.id);
    if (!mods.length && !slots.length && !internships.length && !exchange) continue;

    let units = 0;
    let study = 0;
    const exams: string[] = [];
    const type = s.type;
    for (const m of mods) {
      const share = m.split ? (m.split[s.id] ?? 0) : m.units;
      const f = m.exchange ? undefined : facts(m.code);
      units += share;
      study += f?.weeklyHours !== undefined && m.units > 0 ? (f.weeklyHours * share) / m.units : share * HOURS_PER_UNIT;
      const exam = f?.exams?.[type];
      if (exam && (!m.split || m.sem === s.id)) exams.push(exam);
    }
    for (const x of slots) {
      units += x.units;
      study += x.units * HOURS_PER_UNIT;
    }
    const assumed = exchange && units === 0;
    if (assumed) {
      units = EXCHANGE_UNITS;
      study = EXCHANGE_UNITS * HOURS_PER_UNIT;
    }
    const hours = Math.round(study + internships.length * INTERNSHIP_HOURS);
    const crunch = examCrunch(exams);
    const score = Math.round(Math.max(0, Math.min(100, hoursScore(hours) + crunch.points)));

    const reasons = [`${hours} hrs a week`];
    if (internships.length) reasons.push(units ? `Internship plus ${units}u` : 'Full-time internship');
    else if (assumed) reasons.push(`Exchange, ${EXCHANGE_UNITS}u assumed`);
    else reasons.push(`${units}u of courses`);
    const w = crunch.worst;
    if (w) reasons.push(w.days === 1 ? `${w.exams} exams on one day` : `${w.exams} exams in ${w.days} days`);
    out.push({ score, stage: cookedStage(score), semId: s.id, semLabel: s.label, hours, crunch: crunch.points, reasons });
  }
  return out;
}

/** The plan's heaviest semester, or null when nothing is planned. */
export function cookedMeter(plan: Plan, semesters: readonly Semester[], facts: (code: string) => CourseFacts | undefined): Cooked | null {
  return semesterLoads(plan, semesters, facts).reduce<Cooked | null>(
    (best, c) => (!best || c.score > best.score || (c.score === best.score && c.hours > best.hours) ? c : best),
    null,
  );
}
