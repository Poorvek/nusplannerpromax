import { addExchangeSem, chooseHost, hostNames, parseSemesterId, totalHostCredits, winterSem, type Plan, type PlanModule } from '@plannerpromax/domain';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { ArrowRight, Check, ChevronDown, Columns3, Plus, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { ChipGroup, ChipToggles, ChoiceField } from '@/components/ui/pickers';
import { UniversityInput } from '@/components/university-input';
import { CoursePicker } from '@/features/plan/course-picker';
import { useCourseFacts } from '@/lib/course-facts';
import { usePlan } from '@/lib/plan-context';
import { cn } from '@/lib/utils';
import { CheckPanel } from './check-panel';
import { compareUniversities, CompareUniversities } from './compare-universities';
import { CreditConversion } from './credit-conversion';
import { guessSystem, systemById, typicalCredit } from './credit-systems';
import { nusName, STATUS_LABELS, statusOf, type MappingStatus } from './exchange-check';
import { mapIdeas, type MapIdea } from './map-ideas';
import { categoryLabel, MappedCourseRow } from './mapped-course-row';
import { findSep, SEP_FACULTIES, SEP_SYSTEM, sepCredit } from './sep';
import { useExchangeMapping } from './use-exchange-mapping';

type Mapping = ReturnType<typeof useExchangeMapping>;
type Draft = Parameters<Parameters<Mapping['update']>[1]>[0];

const fmt = (n: number) => String(Math.round(n * 100) / 100);
const MAX_SHORTLIST = 10;
const STATUS_TONES = { approved: 'good', submitted: 'accent', draft: 'neutral', rejected: 'bad' } as const;

/** "30 ECTS = 20u", or just the unit name when there is no rate yet. */
const rule = (hostCredits: number, nusUnits: number, unit: string) => (hostCredits > 0 && nusUnits > 0 ? `${fmt(hostCredits)} ${unit} = ${fmt(nusUnits)}u` : unit);

export function StatusPill({ status }: { status: MappingStatus }) {
  return (
    <Badge tone={STATUS_TONES[status]} className="shrink-0">
      {STATUS_LABELS[status]}
    </Badge>
  );
}

/** Opens and closes its content with a smooth height change. Content stays mounted until the close has played. */
function Expand({ open, id, children }: { open: boolean; id: string; children: ReactNode }) {
  const [mounted, setMounted] = useState(open);
  useEffect(() => {
    if (open) return setMounted(true);
    const t = setTimeout(() => setMounted(false), 300);
    return () => clearTimeout(t);
  }, [open]);
  return (
    <div
      id={id}
      inert={!open}
      className={cn('grid transition-[grid-template-rows,opacity] duration-300 ease-out', open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0')}
    >
      <div className="min-h-0 overflow-hidden">{(open || mounted) && children}</div>
    </div>
  );
}

type Kind = 'winter' | 'summer' | 'sep';
const KINDS: { value: Kind; label: string }[] = [
  { value: 'winter', label: 'Winter' },
  { value: 'summer', label: 'Summer' },
  { value: 'sep', label: 'SEP' },
];

/** Each university keeps its own mappings and rate. A partner from the NUS SEP calculator starts with its rate. */
function setHost(d: Draft, sem: string, name: string, faculty: string) {
  const known = d.exchangeRates?.[name];
  chooseHost(d, sem, name);
  if (known) return;
  const s = findSep(name, faculty);
  if (s) (d.exchangeCredit ??= {})[sem] = sepCredit(s);
  else if (d.exchangeCredit?.[sem]?.system === SEP_SYSTEM) delete d.exchangeCredit[sem];
}

/** The universities a student is choosing between, the chosen one among them. */
const shortlistOf = (plan: Plan, sem: string) => [...new Set([...(plan.exchangeShortlist?.[sem] ?? []), plan.exchangeHosts[sem] ?? ''].filter(Boolean))];

/** Exchange tab: semesters on top, then universities, mappings and a live check side by side. */
export function ExchangeWorkspace() {
  const { plan, semesters } = usePlan();
  const facts = useCourseFacts(plan, semesters);
  const mapping = useExchangeMapping(plan, semesters);
  const { label, title, faculty, update } = mapping;
  const search = useSearch({ strict: false }) as { sem?: string };
  const navigate = useNavigate();
  // A winter exchange is known by its courses, so one just chosen is remembered here until the first is mapped.
  const [winterPick, setWinterPick] = useState<string | null>(null);
  const winterSems = [...new Set([...plan.modules.filter((m) => m.winter).map((m) => m.sem), ...(winterPick ? [winterPick] : [])])].filter((s) => !plan.exchangeSems.includes(s));
  const awaySems = [...plan.exchangeSems, ...winterSems].sort();
  const sem = search.sem && awaySems.includes(search.sem) ? search.sem : awaySems[0];
  const selectSem = (s: string) => void navigate({ to: '/exchange', search: { sem: s }, replace: true });

  // One mapping open at a time. A course just picked opens with the cursor in its host course.
  const [openId, setOpenId] = useState<string | null>(null);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [awaiting, setAwaiting] = useState<Set<string> | null>(null);
  const openedWith = useRef<Set<string>>(new Set());
  const openPick = (s: Parameters<Mapping['openPick']>[0]) => {
    openedWith.current = new Set(plan.modules.map((m) => m.id));
    mapping.openPick(s);
  };
  function closePicker() {
    if (mapping.closePicker()) setAwaiting(openedWith.current);
  }
  useEffect(() => {
    if (!awaiting) return;
    const added = plan.modules.find((m) => m.exchange && !awaiting.has(m.id));
    if (added) {
      setOpenId(added.id);
      setFocusId(added.id);
      setAwaiting(null);
      if (added.sem !== sem) selectSem(added.sem);
      return;
    }
    // Nothing was picked: stop waiting so a later change doesn't open a row.
    const t = setTimeout(() => setAwaiting(null), 3000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan, awaiting]);

  const [comparing, setComparing] = useState(false);
  const shortlist = sem ? shortlistOf(plan, sem) : [];
  const chooseUniversity = (name: string) => {
    if (name === plan.exchangeHosts[sem!]) return;
    update(`Chose ${name} for ${title(sem!)}`, (d) => {
      (d.exchangeShortlist ??= {})[sem!] = shortlist;
      setHost(d, sem!, name, faculty);
    });
  };
  const openLine = (id: string) => {
    setOpenId(id);
    setFocusId(id);
  };
  const ideas = useMemo(() => (sem ? mapIdeas(plan, semesters, sem, facts, { label, unneeded: mapping.unneeded }) : []), [plan, semesters, sem, facts, mapping.unneeded]); // eslint-disable-line react-hooks/exhaustive-deps

  const currentIndex = semesters.findIndex((s) => s.id === plan.currentSem);
  // One type of exchange at a time, starting with the one shown below.
  const kindOf = (s: string | undefined): Kind => (s === undefined ? 'sep' : parseSemesterId(s)?.type === 3 ? 'summer' : plan.exchangeSems.includes(s) ? 'sep' : 'winter');
  const [picked, setPicked] = useState<Kind | null>(null);
  const kind = picked ?? kindOf(sem);
  const [showPast, setShowPast] = useState(false);
  const terms = semesters.filter((s) =>
    kind === 'winter'
      ? winterSems.includes(s.id) ||
        (s.id === winterSem(s.year, plan.exchangeSems) && !plan.exchangeSems.includes(s.id) && !winterSems.some((w) => parseSemesterId(w)?.year === s.year))
      : kind === 'summer'
        ? s.type === 3
        : s.type !== 3 && (showPast || s.index >= currentIndex || plan.exchangeSems.includes(s.id)),
  );
  const chosenTerms = plan.exchangeSems.filter((s) => terms.some((t) => t.id === s));

  function setExchangeSems(next: string[]) {
    const added = next.find((s) => !plan.exchangeSems.includes(s));
    const removed = plan.exchangeSems.find((s) => !next.includes(s));
    const changed = added ?? removed;
    if (!changed) return;
    update(added ? `Planned exchange in ${label(changed)}` : `Removed exchange in ${label(changed)}`, (d) => {
      if (added) addExchangeSem(d, added);
      else d.exchangeSems = [...next].sort();
    });
    if (added) selectSem(added);
  }

  return (
    <>
      <Card aria-labelledby="sems-title" className="flex flex-col gap-3">
        <CardTitle id="sems-title">Your exchange</CardTitle>
        <ChoiceField label="Type" hint="You can go on more than one.">
          <ChipGroup
            label="Type of exchange"
            size="sm"
            // Each type says which years it is planned for, so several can be seen at once.
            options={KINDS.map((k) => {
              const years = [...new Set(awaySems.filter((s) => kindOf(s) === k.value).map((s) => `Y${parseSemesterId(s)?.year}`))];
              return { value: k.value, label: [k.label, years.join(', ')].filter(Boolean).join(' · ') };
            })}
            value={kind}
            onChange={setPicked}
          />
        </ChoiceField>
        {kind === 'winter' ? (
          <ChoiceField label="Which winter?" hint="In the December break, so your semesters stay at NUS.">
            <ChipGroup
              label="Which winter?"
              size="sm"
              options={terms.map((s) => ({ value: s.id, label: title(s.id) }))}
              value={sem && winterSems.includes(sem) ? sem : null}
              onChange={(s) => {
                setWinterPick(s);
                selectSem(s);
              }}
            />
          </ChoiceField>
        ) : (
          <ChoiceField label={kind === 'summer' ? 'Which summer?' : 'Which semesters?'} hint={kind === 'summer' ? 'In the special term, May to July.' : undefined}>
            <ChipToggles
              label={kind === 'summer' ? 'Summer exchanges' : 'Exchange semesters'}
              options={terms.map((s) => ({ value: s.id, label: kind === 'summer' ? title(s.id) : s.label }))}
              value={chosenTerms}
              onChange={(next) => setExchangeSems([...plan.exchangeSems.filter((s) => !chosenTerms.includes(s)), ...next])}
              more={kind === 'sep' && !showPast && currentIndex > 0 ? { label: 'Past', onClick: () => setShowPast(true) } : undefined}
            />
          </ChoiceField>
        )}
        {sem && (
          <ChoiceField label="Your faculty" hint="Decides which partner universities you see.">
            <ChipGroup
              label="Your faculty"
              size="sm"
              options={SEP_FACULTIES.map((f) => ({ value: f.value, label: f.label }))}
              value={faculty}
              onChange={(v) => update('Set faculty for exchange', (d) => void (d.sepFaculty = v))}
            />
          </ChoiceField>
        )}
      </Card>

      {sem && (
        <div className="grid items-start gap-4 lg:grid-cols-[240px_minmax(0,1fr)] xl:grid-cols-[240px_minmax(0,1fr)_260px]">
          <Universities
            sem={sem}
            awaySems={awaySems}
            mapping={mapping}
            onChoose={chooseUniversity}
            comparing={comparing && shortlist.length > 1}
            onCompare={() => setComparing((c) => !c)}
            onSelectSem={(s) => {
              setPicked(null);
              selectSem(s);
            }}
          />
          {comparing && shortlist.length > 1 ? (
            <CompareUniversities
              className="xl:col-span-2"
              plan={plan}
              sem={sem}
              names={shortlist}
              countsAs={(c) => mapping.names?.[c] ?? categoryLabel(c)}
              onChoose={chooseUniversity}
              onOpen={(name, id) => {
                chooseUniversity(name);
                openLine(id);
                setComparing(false);
              }}
              onClose={() => setComparing(false)}
            />
          ) : (
            <>
              <Mappings
                sem={sem}
                mapping={mapping}
                ideas={ideas}
                onIdea={(idea) => {
                  if (idea.course) {
                    mapping.mapPlanned(idea.course.id, sem);
                    openLine(idea.course.id);
                  } else if (idea.slot) openPick({ ...idea.slot, sem });
                }}
                openId={openId}
                focusId={focusId}
                onToggle={(id) => {
                  setFocusId(null);
                  setOpenId((o) => (o === id ? null : id));
                }}
                onPick={openPick}
              />
              <CheckPanel sem={sem} mapping={mapping} facts={facts} className="lg:col-start-2 xl:col-start-3 xl:row-start-1" />
            </>
          )}
        </div>
      )}

      <CoursePicker
        plan={plan}
        semesters={semesters}
        facts={facts}
        open={mapping.pick !== null}
        onOpenChange={(o) => !o && closePicker()}
        slot={mapping.pick}
        initialSem={mapping.pick?.sem ?? undefined}
      />
    </>
  );
}

/** Left column: the semester's chosen host and the other universities on its shortlist. */
function Universities({
  sem,
  awaySems,
  mapping,
  onChoose,
  comparing,
  onCompare,
  onSelectSem,
}: {
  sem: string;
  awaySems: string[];
  mapping: Mapping;
  onChoose: (name: string) => void;
  comparing: boolean;
  onCompare: () => void;
  onSelectSem: (sem: string) => void;
}) {
  const { plan } = usePlan();
  const { title: label, faculty, update } = mapping;
  const host = plan.exchangeHosts[sem] ?? '';
  const list = shortlistOf(plan, sem);
  const coverage = new Map(compareUniversities(plan, sem, list).map((u) => [u.name, u]));
  const { credit, sep, unitLabel } = mapping.rateFor(sem);
  // Resets the add field after each university.
  const [adding, setAdding] = useState(0);

  const save = (d: Draft, next: string[]) => void ((d.exchangeShortlist ??= {})[sem] = next);

  function add(name: string) {
    if (!name || list.includes(name)) return setAdding((n) => n + 1);
    update(`Added ${name} for ${label(sem)}`, (d) => {
      save(d, [...list, name]);
      if (!host) setHost(d, sem, name, faculty);
    });
    setAdding((n) => n + 1);
  }
  const remove = (name: string) =>
    update(`Removed ${name} for ${label(sem)}`, (d) => {
      save(
        d,
        list.filter((u) => u !== name),
      );
      if (name === host) setHost(d, sem, '', faculty);
    });

  function ruleFor(name: string) {
    if (name === host) return rule(credit.hostCredits, credit.nusUnits, unitLabel);
    const s = findSep(name, faculty);
    if (s) return rule(s.workload, 20, s.unit);
    const t = typicalCredit(guessSystem(name));
    const system = systemById(t.system);
    return rule(t.hostCredits, t.nusUnits, system.id === 'Other' ? 'credits' : system.label);
  }

  return (
    <Card aria-labelledby="unis-title" className="flex flex-col gap-3 p-4">
      {awaySems.length > 1 && <ChipGroup label="Exchange semester" size="sm" options={awaySems.map((s) => ({ value: s, label: label(s) }))} value={sem} onChange={onSelectSem} />}
      <div>
        <CardTitle id="unis-title">{label(sem)}</CardTitle>
        <p className="m-0 text-xs text-muted">Shortlist</p>
      </div>
      {list.length > 0 && (
        <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
          {list.map((name) => {
            const chosen = name === host;
            return (
              <li
                key={name}
                className={cn('flex items-center rounded-xl border transition-colors', chosen ? 'border-accent bg-accent-soft' : 'border-line hover:border-line-strong')}
              >
                <button type="button" aria-pressed={chosen} onClick={() => onChoose(name)} className="flex min-h-11 min-w-0 flex-1 flex-col px-3 py-2 text-left text-[13px]">
                  <span className="flex items-center gap-1.5 font-semibold">
                    {chosen && <Check className="size-3.5 shrink-0 text-accent" aria-hidden />}
                    <span className="min-w-0 truncate">{name}</span>
                  </span>
                  <span className="text-xs text-muted">
                    {ruleFor(name)}
                    {coverage.get(name)!.rows.length > 0 && ` · ${coverage.get(name)!.mapped} of ${coverage.get(name)!.rows.length} mapped`}
                  </span>
                </button>
                <Button variant="ghost" size="icon" aria-label={`Remove ${name}`} onClick={() => remove(name)}>
                  <X aria-hidden />
                </Button>
              </li>
            );
          })}
        </ul>
      )}
      {list.length > 1 && (
        <>
          <p className="m-0 text-xs text-muted">
            Tap one to map for it.
            <br />
            Each keeps its own mappings.
          </p>
          <Button aria-pressed={comparing} variant={comparing ? 'soft' : undefined} onClick={onCompare}>
            <Columns3 aria-hidden /> Compare
          </Button>
        </>
      )}
      {list.length < MAX_SHORTLIST && (
        <UniversityInput key={adding} label={list.length ? 'Add a university' : `Host university for ${label(sem)}`} value="" faculty={faculty} onCommit={add} />
      )}
      <details className="group rounded-[10px] border border-line">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-3 text-[13px] md:min-h-10 [&::-webkit-details-marker]:hidden">
          <span>
            <span className="font-medium">Credit rule</span> <span className="text-muted">· {rule(credit.hostCredits, credit.nusUnits, unitLabel)}</span>
          </span>
          <ChevronDown className="size-4 shrink-0 text-muted transition-transform group-open:rotate-180" aria-hidden />
        </summary>
        <div className="border-t border-line p-2">
          <CreditConversion semLabel={label(sem)} credit={credit} sep={sep} onChange={(next, reason) => update(reason, (d) => void ((d.exchangeCredit ??= {})[sem] = next))} />
        </div>
      </details>
    </Card>
  );
}

/** Middle column: one line per mapping, opening in place to edit. */
function Mappings({
  sem,
  mapping,
  ideas,
  onIdea,
  openId,
  focusId,
  onToggle,
  onPick,
}: {
  sem: string;
  mapping: Mapping;
  ideas: MapIdea[];
  onIdea: (idea: MapIdea) => void;
  openId: string | null;
  focusId: string | null;
  onToggle: (id: string) => void;
  onPick: Mapping['openPick'];
}) {
  const { plan } = usePlan();
  const rows = plan.modules.filter((m) => m.sem === sem && m.exchange);
  // In winter the semester's own spaces are for NUS courses.
  const spaces = plan.exchangeSems.includes(sem) ? plan.slots.filter((s) => s.sem === sem) : [];
  const host = plan.exchangeHosts[sem];
  const { unitLabel } = mapping.rateFor(sem);

  return (
    <Card aria-labelledby="maps-title" className="flex flex-col gap-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <CardTitle id="maps-title">{host ? `${host} mappings` : 'Mappings'}</CardTitle>
        <div className="flex flex-wrap gap-1">
          <Button variant="ghost" onClick={() => mapping.addUnlisted(sem)}>
            <Plus aria-hidden /> No exact NUS course
          </Button>
          <Button variant="soft" onClick={() => onPick(mapping.anotherCourse(sem))}>
            <Plus aria-hidden /> Map a course
          </Button>
        </div>
      </div>
      {rows.length === 0 && spaces.length === 0 && <p className="m-0 text-[13px] text-muted">No courses mapped yet.</p>}
      <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
        {rows.map((m) => (
          <MappingLine key={m.id} m={m} mapping={mapping} unit={unitLabel} open={openId === m.id} focusHost={focusId === m.id} onToggle={() => onToggle(m.id)} />
        ))}
        {spaces.map((s) => (
          <li key={s.id}>
            <button
              type="button"
              onClick={() => onPick(s)}
              className="flex min-h-11 w-full items-center gap-2 rounded-xl border-[1.5px] border-dashed border-line-strong px-3 py-2 text-left text-[13px] text-muted transition-colors hover:border-accent hover:text-accent"
            >
              <Plus className="size-4" aria-hidden />
              <span className="flex-1">Map: {s.label}</span>
              <span>{s.units}u</span>
            </button>
          </li>
        ))}
      </ul>
      {ideas.length > 0 && <Ideas key={sem} ideas={ideas} mapping={mapping} onIdea={onIdea} />}
    </Card>
  );
}

const FEW_IDEAS = 3;

/** Other parts of the plan this exchange could clear. One tap maps a planned course, or picks one for a requirement. */
function Ideas({ ideas, mapping, onIdea }: { ideas: MapIdea[]; mapping: Mapping; onIdea: (idea: MapIdea) => void }) {
  const [all, setAll] = useState(false);
  return (
    <section aria-labelledby="ideas-title" className="flex flex-col gap-2 border-t border-line pt-3">
      <div>
        <h3 id="ideas-title" className="m-0 text-[13px] font-semibold">
          What to map
        </h3>
        <p className="m-0 text-xs text-muted">From the rest of your plan, best fit first.</p>
      </div>
      <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
        {(all ? ideas : ideas.slice(0, FEW_IDEAS)).map((i) => {
          const name = i.course ? i.course.code : i.slot!.label;
          return (
            <li key={i.key} className="flex min-h-11 items-center gap-3 rounded-xl bg-canvas py-2 pl-3 pr-2 text-[13px]">
              <span className="min-w-0 flex-1">
                <span className="block truncate">
                  <b>{name}</b> <span className="text-muted">{i.course ? i.course.title : i.slot!.programme === 'Primary degree' ? '' : i.slot!.programme}</span>
                </span>
                <span className={cn('block text-xs', i.tone === 'accent' ? 'text-accent' : i.tone === 'warn' ? 'text-warn' : 'text-muted')}>
                  {i.why}
                  {i.course && i.tone !== 'neutral' && ` · ${mapping.names?.[i.course.category] ?? categoryLabel(i.course.category)}`}
                </span>
              </span>
              <span className="shrink-0 text-muted">{fmt(i.course?.units ?? i.slot!.units)}u</span>
              <Button size="sm" className="shrink-0" onClick={() => onIdea(i)} aria-label={`Map ${name}`}>
                Map
              </Button>
            </li>
          );
        })}
      </ul>
      {ideas.length > FEW_IDEAS && (
        <button type="button" onClick={() => setAll(!all)} className="min-h-9 self-start text-[13px] font-medium text-accent">
          {all ? 'Show fewer' : `Show ${ideas.length - FEW_IDEAS} more`}
        </button>
      )}
    </section>
  );
}

function MappingLine({ m, mapping, unit, open, focusHost, onToggle }: { m: PlanModule; mapping: Mapping; unit: string; open: boolean; focusHost: boolean; onToggle: () => void }) {
  const props = mapping.rowProps(m);
  const credits = totalHostCredits(m);
  const also = (props.programmes ?? []).filter((p) => m.programmes.includes(p));
  const countsAs = [props.names?.[m.category] ?? categoryLabel(m.category), ...also].join(' · ');
  return (
    <li id={`map-line-${m.id}`} className={cn('rounded-xl border bg-surface transition-colors', open ? 'border-line-strong' : 'border-line')}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={`map-${m.id}`}
        onClick={onToggle}
        className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[13px] transition-colors hover:bg-canvas"
      >
        <span className="flex min-w-0 flex-1 flex-col gap-1 sm:flex-row sm:items-center sm:gap-3">
          <span className="min-w-0 sm:flex-1">
            <b className="block truncate font-semibold">{hostNames(m) || 'No host course yet'}</b>
            <span className="text-xs text-muted">{credits === null ? 'No credits yet' : `${fmt(credits)} ${unit}`}</span>
          </span>
          <ArrowRight className="hidden size-4 shrink-0 text-muted sm:block" aria-hidden />
          <span className="min-w-0 sm:flex-1">
            <span className="block truncate">
              <b>{nusName(m)}</b> · {fmt(m.units)}u
            </span>
            <span className="block truncate text-xs text-muted">{countsAs}</span>
          </span>
        </span>
        <StatusPill status={statusOf(m)} />
        <ChevronDown className={cn('size-4 shrink-0 text-muted transition-transform duration-300', open && 'rotate-180')} aria-hidden />
      </button>
      <Expand open={open} id={`map-${m.id}`}>
        <div className="border-t border-line p-3">
          <MappedCourseRow {...props} inline focusHost={focusHost} />
        </div>
      </Expand>
    </li>
  );
}
