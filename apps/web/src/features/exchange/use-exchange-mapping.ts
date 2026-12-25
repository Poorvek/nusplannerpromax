import {
  hostCourses,
  hostNames,
  newModule,
  parseSemesterId,
  recordTaken,
  semesterExchangeSummary,
  type Plan,
  type PlanModule,
  type Semester,
  type Slot,
} from '@plannerpromax/domain';
import { allocationCategories, requirementProgress } from '@plannerpromax/curriculum';
import { useMemo, useState } from 'react';
import { savePlan } from '@/components/toaster';
import { useCurriculum } from '@/lib/curriculum';
import { plans } from '@/lib/plans';
import { newId } from '@/lib/utils';
import { creditFor, systemById } from './credit-systems';
import { isUnlisted, UNLISTED_PREFIX } from './mapped-course-row';
import { findSep, SEP_SYSTEM, sepFacultyOf } from './sep';

/** Thrown to cancel a swap when the picker closed without a new course, so nothing is saved. */
const NO_SWAP = new Error('no swap');

/** Mapping work for exchange semesters, shared by the Exchange page and the plan's exchange sheet. */
export function useExchangeMapping(plan: Plan, semesters: Semester[]) {
  const [pick, setPick] = useState<Slot | null>(null);
  // Changing a row's NUS course: the picker adds the new course, then the host details move over to it.
  const [swap, setSwap] = useState<{ fromId: string; before: Set<string> } | null>(null);
  const label = (id: string) => semesters.find((s) => s.id === id)?.label ?? id;
  /** The exchange itself: a semester, a summer, or the winter break in a semester spent at NUS. */
  const title = (id: string) => {
    const s = parseSemesterId(id);
    return s?.type === 3 ? `Y${s.year} Summer` : plan.exchangeSems.includes(id) ? label(id) : `Y${s?.year} Winter`;
  };
  const faculty = sepFacultyOf(plan);

  const update = (reason: string, fn: Parameters<typeof plans.update>[2]) => void savePlan(plan.id, reason, fn);
  const editModule = (id: string, reason: string, fn: (m: PlanModule) => void) =>
    update(reason, (d) => {
      const m = d.modules.find((x) => x.id === id);
      if (m) fn(m);
    });

  const curriculum = useCurriculum();
  const data = curriculum.status === 'ready' ? curriculum.data : null;
  const names = useMemo(() => allocationCategories(data, plan), [data, plan]);
  const progress = useMemo(() => (data ? requirementProgress(data, plan) : null), [data, plan]);
  // A mapped course can also count for a minor, second major or specialisation.
  const programmes = useMemo(() => progress?.parts.map((p) => `${p.kind}: ${p.name}`) ?? [], [progress]);
  /** Empty spaces the plan no longer needs. */
  const unneeded = useMemo(() => new Set(progress?.unneeded), [progress]);

  // "Counts as": UE first, then the programme and GE categories this plan already uses.
  const categories = ['UE', ...[...new Set([...plan.modules, ...plan.slots].map((x) => x.category))].filter((c) => c !== 'UE').sort()];

  // Degree slots shown here are filled by host courses, so the pick is always an exchange course.
  const openPick = (s: Slot) => setPick({ ...s, kind: 'exchange' });

  /** A blank pick for one more exchange course in this semester. */
  const anotherCourse = (sem: string): Slot => ({
    id: `ex-${sem}`,
    sem,
    units: 4,
    category: 'UE',
    label: 'Exchange course',
    detail: '',
    programme: '',
    codes: [],
    kind: 'exchange',
  });

  function changeCourse(m: PlanModule) {
    // Exchange rows already in this semester: a course moved in from later in the plan is new here too.
    setSwap({ fromId: m.id, before: new Set(plan.modules.filter((x) => x.exchange && x.sem === m.sem).map((x) => x.id)) });
    setPick({
      id: `swap-${m.id}`,
      sem: m.sem,
      units: m.units,
      category: m.category,
      label: `NUS course for ${hostNames(m) || m.mappedAs || m.code}`,
      detail: '',
      programme: '',
      codes: [],
      kind: 'exchange',
    });
  }

  /** Closes the picker; returns true when it was a plain pick rather than a course change. */
  function closePicker() {
    setPick(null);
    if (!swap) return true;
    setSwap(null);
    plans
      .update(plan.id, 'Changed NUS course', (d) => {
        const old = d.modules.find((x) => x.id === swap.fromId);
        const added = old && d.modules.find((x) => x.exchange && x.sem === old.sem && !swap.before.has(x.id));
        if (!old || !added) throw NO_SWAP;
        // The new course keeps its own category: a core course mapped here still counts as core.
        Object.assign(added, {
          hostCourse: old.hostCourse,
          hostCredits: old.hostCredits,
          hostCreditSystem: old.hostCreditSystem,
          hostExtras: old.hostExtras,
          hostFallback: old.hostFallback,
          hostOptions: old.hostOptions,
          mappingStatus: old.mappingStatus,
          note: old.note,
        });
        // A placeholder row now has a real course, so its "unlisted" label no longer applies.
        if (old.mappedAs && !isUnlisted(old)) added.mappedAs = old.mappedAs;
        d.modules = d.modules.filter((x) => x.id !== old.id);
      })
      .catch((e: unknown) => {
        if ((e as Error).message !== NO_SWAP.message) throw e;
      });
    return false;
  }

  /** Maps a course planned for later (or for this semester at NUS) here. An exchange space trades places with it, so neither semester loses units. */
  function mapPlanned(id: string, sem: string) {
    const m = plan.modules.find((x) => x.id === id);
    update(`Mapped ${m?.code} on exchange in ${title(sem)}`, (d) => {
      const x = d.modules.find((y) => y.id === id);
      if (!x) return;
      const from = x.sem;
      recordTaken(d, x, d.exchangeSems.includes(sem) ? 'exchange' : 'winter', sem);
      delete x.assumed;
      const space = from === sem ? undefined : d.slots.find((s) => s.kind === 'exchange' && s.sem === sem);
      if (space) Object.assign(space, { sem: from, kind: 'elective', detail: '' });
    });
  }

  function addUnlisted(sem: string) {
    update(`Mapped an unlisted course in ${label(sem)}`, (d) => {
      let n = 1;
      while (d.modules.some((m) => m.code === `${UNLISTED_PREFIX}${n}`)) n++;
      d.modules.push(
        newModule({
          id: newId(),
          code: `${UNLISTED_PREFIX}${n}`,
          sem,
          units: 4,
          category: 'UE',
          exchange: true,
          grading: 'EXCH',
          mappingStatus: 'draft',
          mappedAs: 'Unlisted course',
          ...(d.exchangeSems.includes(sem) ? {} : { winter: true }),
        }),
      );
    });
  }

  function rateFor(sem: string) {
    const credit = creditFor(plan, sem);
    const system = systemById(credit.system);
    const sep = findSep(plan.exchangeHosts[sem] ?? '', faculty);
    const unitLabel = credit.system === SEP_SYSTEM && sep ? sep.unit : system.id === 'Other' ? 'credits' : system.label;
    return { credit, system, sep, unitLabel };
  }

  /** Props for a MappedCourseRow, so both screens edit a mapping the same way. */
  function rowProps(m: PlanModule) {
    const { credit, system, sep } = rateFor(m.sem);
    return {
      m,
      rate: credit.hostCredits > 0 && credit.nusUnits > 0 ? credit : null,
      systemLabel: credit.system === SEP_SYSTEM && sep ? sep.unit : system.id === 'Other' ? 'host' : system.label,
      categories,
      names,
      programmes,
      sharesHost: semesterExchangeSummary(plan, m.sem).shared.some((name) => hostCourses(m).some((c) => c.name.trim().toLowerCase() === name.toLowerCase())),
      edit: (reason: string, fn: (x: PlanModule) => void) => editModule(m.id, reason, fn),
      onRemove: () => update(`Removed ${m.mappedAs || m.code}`, (d) => void (d.modules = d.modules.filter((x) => x.id !== m.id))),
      onChangeCourse: () => changeCourse(m),
    };
  }

  return { pick, openPick, anotherCourse, closePicker, mapPlanned, addUnlisted, rateFor, rowProps, label, title, faculty, update, names, programmes, unneeded };
}
