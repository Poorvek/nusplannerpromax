import { ResidentialCollegeChoice } from '@/features/setup/residential-college-choice';
import { useGlide } from '@/components/ui/glide';
import { nusCollegeOffer, resolveDegree, switchNusCollege, switchUtcp, refileCurriculum, utcpAvailable } from '@plannerpromax/curriculum';
import { buildSemesters } from '@plannerpromax/domain';
import { useNavigate } from '@tanstack/react-router';
import { Compass, Download, MessageSquare, Upload } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { Field, Input } from '@/components/ui/field';
import { ChipGroup, ChoiceField, SemesterPicker } from '@/components/ui/pickers';
import { openFeedback } from '@/features/feedback/feedback-store';
import { InstallCard } from '@/features/install/install-card';
import { NusCollegeChoice } from '@/features/setup/nus-college-choice';
import { SyncCard } from '@/features/sync/sync-card';
import { openTour } from '@/features/tour/tour-store';
import { exportPlanFile, importBackupFile } from '@/lib/backup';
import { useCurriculum } from '@/lib/curriculum';
import { useMedia, useMeta } from '@/lib/hooks';
import { useSyncState } from '@/lib/sync-state';
import { requestPersistentStorage, type PersistenceState } from '@/lib/persistence';
import { usePlan } from '@/lib/plan-context';
import { plans } from '@/lib/plans';
import { BackgroundPicker, MenuSettings } from './personalise';
import { WhatsNew } from './whats-new';
import { ThemeMenu } from '@/components/theme-menu';
import { Switch } from '@/components/ui/switch';
import { useExtras } from '@/lib/extras';
import { toastImported } from '@/components/toaster';
import { cn, newId } from '@/lib/utils';
import { APP_VERSION } from '@/lib/version';
import { PALETTES, usePalette, type PaletteId } from '@/features/timetable/palettes';

const TABS = [
  { id: 'plan', label: 'Plan' },
  { id: 'appearance', label: 'Appearance' },
  { id: 'data', label: 'Backup and app' },
  { id: 'help', label: 'Help' },
] as const;
type Tab = (typeof TABS)[number]['id'];
/** Name, what the app takes from it, link. */
const SOURCES = [
  ['NUSMods', 'courses, timetables, exam dates, venues, bus stops', 'https://nusmods.com'],
  ['OpenStreetMap', 'venue maps', 'https://www.openstreetmap.org/copyright'],
  ['NUS Registrar', 'academic calendar, CourseReg', 'https://www.nus.edu.sg/registrar'],
  ['NUS faculty pages', 'degree requirements', 'https://www.nus.edu.sg/education/undergraduate-programme'],
  ['Graduate Employment Survey', 'graduate outcomes', 'https://data.gov.sg/datasets/d_3c55210de27fcccda2ed0c63fdd2b352/view'],
  ['Ministry of Manpower', 'public holidays', 'https://www.mom.gov.sg/employment-practices/public-holidays'],
] as const;
const tabFromHash = (): Tab => TABS.find((t) => `#${t.id}` === window.location.hash)?.id ?? 'plan';

const persistenceText: Record<PersistenceState, string> = {
  persistent: 'Your browser keeps this data when you close it.',
  'best-effort': 'Your browser may clear this data.\nInstall the app or export a backup to keep it.',
  unsupported: 'This browser cannot promise to keep data.\nExport a backup after big changes.',
};

export function SettingsPage() {
  const { plan, semesters } = usePlan();
  const curriculum = useCurriculum();
  // S/U entitlements differ: Law, Medicine and part-time degrees have none.
  // Same years as setup, and only those this plan's degree has requirements for, so a change never loses the degree.
  const matricYears = [
    ...new Set([
      plan.matricYear,
      ...(curriculum.status === 'ready'
        ? Array.from(
            { length: curriculum.data.catalogue.latestResearchedCohort + 2 - curriculum.data.catalogue.supportedFrom },
            (_, i) => curriculum.data.catalogue.supportedFrom + i,
          ).filter((y) => y === plan.matricYear || !plan.degreeId || resolveDegree(curriculum.data, plan.degreeId, y, plan.combination))
        : []),
    ]),
  ].sort((x, y) => x - y);
  // Changing the year keeps the plan's courses and spaces, so an NUS College student first switches it off
  // to reach an intake with other NUS College requirements, or none published.
  const nusCollegeRows = (y: number) =>
    curriculum.status === 'ready' && plan.degreeId && plan.combination?.nusCollege
      ? (resolveDegree(curriculum.data, plan.degreeId, y, true)?.requirements ?? [])
          .filter((r) => r.id.startsWith('nusc-'))
          .map((r) => `${r.id} ${r.units}`)
          .join()
      : '';
  const needsSwitchOff = (y: number) => !!nusCollegeRows(plan.matricYear) && nusCollegeRows(y) !== nusCollegeRows(plan.matricYear);
  const suDefaults = curriculum.status === 'ready' && plan.degreeId ? resolveDegree(curriculum.data, plan.degreeId, plan.matricYear, plan.combination)?.suDefaults : undefined;
  const suTotal = suDefaults?.total ?? 32;
  const suFlex = suDefaults?.carryCap ?? 12;
  const navigate = useNavigate();
  const lastExport = useMeta('lastExportAt');
  const synced = useSyncState(plan.id)?.on ?? false;
  const [persistence, setPersistence] = useState<PersistenceState | null>(null);
  const [message, setMessage] = useState('');
  const [extras, setExtra] = useExtras();
  const [palette, setPalette] = usePalette();
  // The tab lives in the URL hash, so a link or reload lands on it.
  const [tab, setTab] = useState<Tab>(tabFromHash);
  const marker = useGlide(tab);
  const wide = useMedia('(min-width: 768px)');
  useEffect(() => {
    const onHash = () => setTab(tabFromHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  const pick = (t: Tab) => {
    setTab(t);
    history.replaceState(history.state, '', `#${t}`);
  };

  useEffect(() => {
    void requestPersistentStorage().then(setPersistence);
  }, []);

  async function save(reason: string, change: Parameters<typeof plans.update>[2]) {
    try {
      await plans.update(plan.id, reason, change);
      setMessage('Saved.');
    } catch (e) {
      setMessage((e as Error).message);
    }
  }

  async function importFile(file: File | undefined) {
    if (!file) return;
    try {
      const { plan: imported, undoSettings } = await importBackupFile(file, file.name.replace(/\.json$/i, ''));
      // The new plan is now the active one: show it on Home, with a note that outlives the switch.
      toastImported(imported.name, undoSettings);
      await navigate({ to: '/' });
    } catch (e) {
      setMessage((e as Error).message);
    }
  }

  async function removePlan() {
    if (
      !window.confirm(
        `Delete “${plan.name}” from this device?\n\n${synced ? 'Sync stops here. Your other devices keep it.' : 'This cannot be undone.'}\nExport it first if you may need it.`,
      )
    )
      return;
    await plans.remove(plan.id);
    await navigate({ to: '/' });
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <h1 className="m-0 text-[26px] font-semibold leading-tight tracking-tight md:text-[30px]">Settings and data</h1>
        <p role="status" aria-live="polite" className="m-0 text-[13px] text-muted">
          {message}
        </p>
      </div>

      <div
        role="tablist"
        aria-label="Settings"
        className="-mt-2 flex gap-1 overflow-x-auto shadow-[inset_0_-1px_0_var(--color-line)]"
        onKeyDown={(e) => {
          const i = TABS.findIndex((t) => t.id === tab);
          const next = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? TABS.length - 1 : null;
          if (next === null) return;
          e.preventDefault();
          const t = TABS[(next + TABS.length) % TABS.length]!;
          pick(t.id);
          document.getElementById(`tab-${t.id}`)?.focus();
        }}
      >
        {TABS.map((t) => (
          <button
            key={t.id}
            id={`tab-${t.id}`}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            aria-controls={`panel-${t.id}`}
            tabIndex={tab === t.id ? 0 : -1}
            onClick={() => pick(t.id)}
            className={cn('relative shrink-0 px-3 py-2 text-sm font-medium transition-colors', tab === t.id ? 'text-ink' : 'text-muted hover:text-ink')}
          >
            {t.label}
            {tab === t.id && marker}
          </button>
        ))}
      </div>

      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} className="flex flex-col gap-5">
        {tab === 'plan' && (
          <>
            <Card aria-labelledby="plan-settings" className="flex flex-col gap-4">
              <CardTitle id="plan-settings">This plan</CardTitle>
              <Field label="Plan name">
                <Input
                  key={plan.name}
                  defaultValue={plan.name}
                  maxLength={120}
                  onBlur={(e) => e.target.value.trim() && e.target.value !== plan.name && void save('Renamed plan', (d) => void (d.name = e.target.value.trim()))}
                />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <ChoiceField
                  label="Matriculation year"
                  hint={`Changes the calendar labels; your courses stay where they are.${matricYears.some(needsSwitchOff) ? '\nAnswer No to the NUSC question to pick a greyed-out year.' : ''}`}
                  className="sm:col-span-2"
                >
                  <ChipGroup
                    label="Matriculation year"
                    size="sm"
                    options={matricYears.map((y) => ({
                      value: y,
                      label: `AY${y}/${String(y + 1).slice(2)}`,
                      disabled: needsSwitchOff(y) || (!!plan.combination?.residentialCollege && plan.combination.residentialCollege === 'acacia' && y < 2025),
                    }))}
                    value={plan.matricYear}
                    onChange={(y) =>
                      void save('Changed matriculation year', (d) => {
                        if (curriculum.status !== 'ready' || !d.degreeId) {
                          d.matricYear = y;
                          return;
                        }
                        const next = structuredClone(d);
                        next.matricYear = y;
                        const home = resolveDegree(curriculum.data, d.degreeId, y);
                        if (home && next.combination?.residentialCollege && !utcpAvailable(home, next.combination.residentialCollege)) {
                          next.combination.utcp = false;
                          delete next.combination.utcpEngagement;
                          delete next.combination.utcpAcaciaApc;
                        }
                        Object.assign(d, refileCurriculum(curriculum.data, d, next, newId));
                      })
                    }
                  />
                </ChoiceField>
                {curriculum.status === 'ready' && plan.degreeId && (
                  <div className="sm:col-span-2 empty:hidden">
                    <NusCollegeChoice
                      offer={nusCollegeOffer(curriculum.data, plan.degreeId, plan.matricYear)}
                      on={!!plan.combination?.nusCollege}
                      onChange={(on) => void save(on ? 'Added NUS College' : 'Removed NUS College', (d) => void Object.assign(d, switchNusCollege(curriculum.data, d, on, newId)))}
                    />
                  </div>
                )}
                {curriculum.status === 'ready' && plan.degreeId && (
                  <div className="sm:col-span-2">
                    <ResidentialCollegeChoice
                      degree={resolveDegree(curriculum.data, plan.degreeId, plan.matricYear)!}
                      combination={plan.combination}
                      onChange={(college, full) =>
                        void save('Changed residential college programme', (d) => void Object.assign(d, switchUtcp(curriculum.data, d, college, full, newId)))
                      }
                      onApc={(on) =>
                        void save('Changed Acacia APC pathway', (d) => {
                          const next = structuredClone(d);
                          if (next.combination) next.combination.utcpAcaciaApc = on;
                          Object.assign(d, refileCurriculum(curriculum.data, d, next, newId));
                        })
                      }
                      onEngagement={(on) =>
                        void save('Updated college engagement', (d) => {
                          if (d.combination) d.combination.utcpEngagement = on;
                        })
                      }
                    />
                  </div>
                )}
                <ChoiceField label="Current semester" className="sm:col-span-2">
                  <SemesterPicker
                    label="Current semester"
                    semesters={buildSemesters(plan.matricYear, plan.durationYears)}
                    value={plan.currentSem}
                    onChange={(id) => void save('Changed current semester', (d) => void (d.currentSem = id))}
                  />
                </ChoiceField>
                <ChoiceField label="A-level H2 Math or equivalent?" hint="If yes, warnings about bridging courses are hidden." className="sm:col-span-2">
                  <ChipGroup
                    label="A-level H2 Math or equivalent"
                    size="sm"
                    options={[
                      { value: 'yes', label: 'Yes' },
                      { value: 'no', label: 'No' },
                    ]}
                    value={plan.entryQualified === false ? 'no' : 'yes'}
                    onChange={(v) => void save('Changed entry qualification', (d) => void (d.entryQualified = v === 'yes'))}
                  />
                </ChoiceField>
              </div>
            </Card>

            <Card aria-labelledby="grade-settings" className="flex flex-col gap-4">
              <CardTitle id="grade-settings">Grades and S/U</CardTitle>
              <div className="grid gap-4 sm:grid-cols-2">
                <ChoiceField label="Show GPA and grades?" hint="Hide them if you'd rather plan without the numbers. Your grades stay saved." className="sm:col-span-2">
                  <ChipGroup
                    label="Show GPA and grades"
                    size="sm"
                    options={[
                      { value: 'show', label: 'Show' },
                      { value: 'hide', label: 'Hide' },
                    ]}
                    value={plan.hideGpa ? 'hide' : 'show'}
                    onChange={(v) => void save(v === 'hide' ? 'Hid GPA' : 'Showed GPA', (d) => void (d.hideGpa = v === 'hide'))}
                  />
                </ChoiceField>
                <Field
                  label="Total S/U units"
                  hint={
                    suTotal
                      ? `Your degree's default is ${suTotal}, including ${suFlex} flexible units. Check your own entitlement.`
                      : 'Your degree has no S/U by default. Check your own entitlement.'
                  }
                >
                  <Input
                    type="number"
                    min={0}
                    max={200}
                    key={plan.suTotal}
                    defaultValue={plan.suTotal}
                    onBlur={(e) => void save('Changed S/U total', (d) => void (d.suTotal = Number(e.target.value)))}
                  />
                </Field>
                <Field label="Flexible S/U units" hint={`Usable in any year. Your degree's default is ${suFlex}.`}>
                  <Input
                    type="number"
                    min={0}
                    max={200}
                    key={plan.suCarryCap}
                    defaultValue={plan.suCarryCap}
                    onBlur={(e) => void save('Changed flexible S/U', (d) => void (d.suCarryCap = Number(e.target.value)))}
                  />
                </Field>
              </div>
              <div className="flex flex-col gap-0.5 text-xs text-muted">
                <p className="m-0">{semesters.length / 3}-year programme.</p>
                <p className="m-0">Confirm requirements on EduRec and with your faculty.</p>
              </div>
            </Card>

            <Card aria-labelledby="delete-settings" className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <CardTitle id="delete-settings">Delete this plan</CardTitle>
                <p className="m-0 text-[13px] text-muted">This cannot be undone.</p>
              </div>
              <Button variant="danger" onClick={() => void removePlan()}>
                Delete “{plan.name}”
              </Button>
            </Card>
          </>
        )}

        {tab === 'appearance' && (
          <>
            <Card aria-labelledby="look-settings" className="flex flex-col gap-5">
              <CardTitle id="look-settings">Look</CardTitle>
              <ChoiceField label="Theme" hint="System follows your device.">
                <ThemeMenu labels />
              </ChoiceField>
              <BackgroundPicker hint="Applies to every plan on this device." />
              <ChoiceField label="Timetable colours" hint="Each course gets a colour from the set.">
                <PalettePicker value={palette} onChange={setPalette} />
              </ChoiceField>
            </Card>

            {wide && (
              <Card aria-labelledby="menu-settings" className="flex flex-col gap-5">
                <CardTitle id="menu-settings">Getting around</CardTitle>
                <MenuSettings />
              </Card>
            )}

            <Card aria-labelledby="show-settings" className="flex flex-col gap-1">
              <CardTitle id="show-settings">Show or hide</CardTitle>
              <Switch label="Cooked meter" hint="Workload toaster in Compare." checked={extras.cookedMeter} onChange={(on) => setExtra('cookedMeter', on)} />
              <Switch label="Graduate outcomes" hint="Survey figures in Compare." checked={extras.graduateOutcomes} onChange={(on) => setExtra('graduateOutcomes', on)} />
              <Switch
                label="Dates in the top pill"
                hint="Next key date and exam, on computers."
                checked={extras.homeHighlights}
                onChange={(on) => setExtra('homeHighlights', on)}
              />
              <Switch
                label="Compact phone timetable"
                hint="One day at a time on Home, phones only."
                checked={extras.compactPhone}
                onChange={(on) => setExtra('compactPhone', on)}
              />
              <Switch label="Whack-a-Mod" hint="Mini game on Home, desktop only." checked={extras.whackAMod} onChange={(on) => setExtra('whackAMod', on)} />
              <Switch label="Festive touches" hint="Decorations around Singapore holidays." checked={extras.festiveTouches} onChange={(on) => setExtra('festiveTouches', on)} />
            </Card>
          </>
        )}

        {tab === 'data' && (
          <>
            <SyncCard key={plan.id} plan={plan} onJoined={() => void navigate({ to: '/' })} />

            <Card aria-labelledby="data-settings" className="flex flex-col gap-4">
              <div>
                <CardTitle id="data-settings">Backup and restore</CardTitle>
                <p className="m-0 text-[13px] text-muted">
                  {synced ? 'A backup still works if you lose your sync code.' : 'Your plan and settings are saved only in this browser.'}
                </p>
                <p className="m-0 text-[13px] text-muted">
                  {synced ? 'It brings back this plan and your settings.' : 'A backup file brings them back, here or on another device.'}
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="flex flex-col items-start gap-3 rounded-xl border border-accent/30 bg-accent-soft p-4">
                  <div>
                    <b className="text-sm">Save a backup</b>
                    <p className="m-0 text-[13px] text-muted">{lastExport ? `Last one: ${new Date(lastExport).toLocaleString()}` : 'You have none yet.'}</p>
                  </div>
                  <Button variant="primary" className="mt-auto" onClick={() => void exportPlanFile(plan).then(() => setMessage('Backup downloaded.'))}>
                    <Download aria-hidden /> Export backup
                  </Button>
                </div>
                <div className="flex flex-col items-start gap-3 rounded-xl border border-line bg-surface p-4">
                  <div>
                    <b className="text-sm">Restore a backup</b>
                    <p className="m-0 text-[13px] text-muted">Your plans stay. It is added as a new one.</p>
                    <p className="m-0 text-[13px] text-muted">Your settings change to match the backup.</p>
                  </div>
                  <Button asChild className="mt-auto">
                    <label className="cursor-pointer">
                      <Upload aria-hidden /> Import a backup
                      <input type="file" accept=".json,application/json" className="sr-only" onChange={(e) => void importFile(e.target.files?.[0])} />
                    </label>
                  </Button>
                </div>
              </div>
              {persistence && <p className="m-0 whitespace-pre-line text-[13px] text-muted">{persistenceText[persistence]}</p>}
            </Card>

            <InstallCard plan={plan} onMessage={setMessage} />

            <Card aria-labelledby="privacy-settings" className="flex flex-col gap-1">
              <CardTitle id="privacy-settings">Privacy</CardTitle>
              <p className="m-0 text-[13px] text-muted">{synced ? 'This plan is synced, encrypted. Only your code opens it.' : 'Your courses and grades are not uploaded.'}</p>
              <p className="m-0 text-[13px] text-muted">We count anonymous visits, with your faculty.</p>
            </Card>
          </>
        )}

        {tab === 'help' && (
          <>
            <Card aria-labelledby="feedback-settings" className="flex flex-col gap-3">
              <CardTitle id="feedback-settings">Feedback</CardTitle>
              <div className="text-[13px] text-muted">
                <p className="m-0">Found a bug or a wrong requirement?</p>
                <p className="m-0">Tell us. A screenshot is optional.</p>
              </div>
              <Button variant="primary" className="self-start" onClick={openFeedback}>
                <MessageSquare aria-hidden /> Send feedback
              </Button>
              <div className="text-xs text-muted">
                <p className="m-0">Feedback you send is stored so we can read it.</p>
                <p className="m-0">We only see your plan if you attach it.</p>
              </div>
            </Card>

            <Card aria-labelledby="help-settings" className="flex flex-col gap-3">
              <CardTitle id="help-settings">Getting around</CardTitle>
              <p className="m-0 text-[13px] text-muted">A quick look at Home, Plan, Degree, search and backups.</p>
              <Button className="self-start" onClick={openTour}>
                <Compass aria-hidden /> Replay tour
              </Button>
            </Card>

            <WhatsNew />

            <Card aria-labelledby="about-creators" className="flex flex-col gap-3">
              <CardTitle id="about-creators">About the creators</CardTitle>
              <div className="flex flex-col gap-2 text-[13px] text-muted">
                <p className="m-0">
                  Created by <span className="font-medium text-ink">Shounak Mirji</span> and <span className="font-medium text-ink">Devireddy Poorvek Reddy</span>.
                </p>
                <p className="m-0">We are Year 2 Business Artificial Intelligence Systems (BAIS) students at the NUS School of Computing.</p>
                <p className="m-0">
                  Have a question? Contact us on Telegram: {/* Their own line on phones, so the two tap areas never overlap. */}
                  <span className="max-sm:mt-1.5 max-sm:block">
                    <a href="https://t.me/miirji" target="_blank" rel="noreferrer" className="-my-2.5 inline-block py-2.5 text-accent underline underline-offset-2">
                      Shounak (@miirji)
                    </a>{' '}
                    or{' '}
                    <a href="https://t.me/Poorvek" target="_blank" rel="noreferrer" className="-my-2.5 inline-block py-2.5 text-accent underline underline-offset-2">
                      Poorvek (@Poorvek)
                    </a>
                    .
                  </span>
                </p>
              </div>
            </Card>

            <Card aria-labelledby="data-sources" className="flex flex-col gap-2">
              <CardTitle id="data-sources">Data from</CardTitle>
              <ul className="m-0 flex list-none flex-col p-0 text-[13px]">
                {SOURCES.map(([name, what, url]) => (
                  <li key={url} className="text-muted">
                    <a href={url} target="_blank" rel="noreferrer" className="inline-flex min-h-9 items-center text-accent underline underline-offset-2 md:min-h-8">
                      {name}
                    </a>
                    : {what}
                  </li>
                ))}
              </ul>
              {/* The notice the licence asks for. Update the date when the figures are refreshed. */}
              <p className="m-0 text-xs text-muted">
                Survey and holiday data from data.gov.sg, accessed December 2026, under the{' '}
                <a href="https://data.gov.sg/open-data-licence" target="_blank" rel="noreferrer" className="-my-2.5 inline-block py-2.5 text-accent underline underline-offset-2">
                  Singapore Open Data Licence 1.0
                </a>
                .
              </p>
            </Card>
            <p className="m-0 text-center text-xs text-muted">Version {APP_VERSION} · Unofficial; not affiliated with NUS.</p>
          </>
        )}
      </div>
    </div>
  );
}

/** Colour sets as cards with a strip of their first colours, picked like chips. */
function PalettePicker({ value, onChange }: { value: PaletteId; onChange: (id: PaletteId) => void }) {
  const ids = Object.keys(PALETTES) as PaletteId[];
  return (
    <div
      role="radiogroup"
      aria-label="Timetable colours"
      className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6"
      onKeyDown={(e) => {
        const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
        if (!step) return;
        e.preventDefault();
        const next = ids[(ids.indexOf(value) + step + ids.length) % ids.length]!;
        onChange(next);
        document.getElementById(`palette-${next}`)?.focus();
      }}
    >
      {ids.map((id) => {
        const on = id === value;
        return (
          <button
            key={id}
            id={`palette-${id}`}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={on ? 0 : -1}
            onClick={() => onChange(id)}
            className={cn(
              'flex flex-col gap-2 rounded-xl border bg-surface p-2.5 text-left text-[13px] font-medium transition-colors',
              on ? 'border-accent ring-2 ring-accent/25' : 'border-line hover:border-line-strong',
            )}
          >
            <span aria-hidden className="flex h-5 overflow-hidden rounded-md">
              {PALETTES[id].colours.slice(0, 6).map((c) => (
                <span key={c} className="flex-1" style={{ background: c }} />
              ))}
            </span>
            {PALETTES[id].label}
          </button>
        );
      })}
    </div>
  );
}
