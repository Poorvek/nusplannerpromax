import { activeInSemester, type Plan, type Semester } from '@plannerpromax/domain';
import type { PlacedLesson } from '@plannerpromax/nusmods';
import { Volume2, VolumeX } from 'lucide-react';
import { createPortal } from 'react-dom';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode, type RefObject } from 'react';
import { useExtras } from '@/lib/extras';
import { getModule } from '@/lib/nusmods';
import { HOUR_H, HOUR_W } from '../timetable/timetable-grid';
import { termData } from '../timetable/use-semester-lessons';
import { buildDeck, emptySlots, examSeason, type Deck, type ExamInfo, type ModCard, type PoolCourse, type Season } from './pool';
import { applyHit, applyMiss, lifeMs, multiplier, pickKind, readBest, readMuted, ROUND_MS, saveBest, saveMuted, spawnDelayMs, type Tally } from './scoring';
import { createSound, type Sound } from './sound';
import './whack.css';

const FINE_DESKTOP = '(min-width: 1024px) and (hover: hover) and (pointer: fine)';
const REDUCED = '(prefers-reduced-motion: reduce)';
const MAX_UP = 3;

function useMedia(query: string): boolean {
  const mq = () => (typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia(query) : null);
  return useSyncExternalStore(
    (cb) => {
      const m = mq();
      m?.addEventListener('change', cb);
      return () => m?.removeEventListener('change', cb);
    },
    () => mq()?.matches ?? false,
    () => false,
  );
}

type Phase = 'idle' | 'count' | 'play' | 'over';
interface Cell {
  key: string;
  x: number;
  y: number;
  w: number;
  h: number;
}
interface ActiveMod {
  id: number;
  cell: Cell;
  card: ModCard;
  state: 'up' | 'hit' | 'miss';
}
interface Fx {
  id: number;
  x: number;
  y: number;
  text: string;
  tone: 'pos' | 'neg' | 'gold';
}

const label = (season: Season) => (season === 'exam' ? 'Exam week' : 'Reading week');
const isTypingTarget = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));

export interface WhackArgs {
  plan: Plan;
  semesters: Semester[];
  /** The semester whose grid is shown. */
  sem: Semester;
  codes: string[];
  chosen: PlacedLesson[];
  /** Exam dates of the shown semester's courses. */
  exams: ExamInfo[];
  days: string[];
  hours: number[];
  layout: 'vertical' | 'horizontal';
  /** The timetable colour of a course in the shown semester. */
  colourOf: (code: string) => string | undefined;
  fallbackColours: readonly string[];
  /** Called as a round starts, so the timetable can close what it has open. */
  onStart?: () => void;
}

async function loadExams(codes: string[], sem: Semester): Promise<ExamInfo[]> {
  const startYear = Number(sem.nusmodsYear.slice(0, 4));
  const found = await Promise.all(
    codes.map(async (code) => {
      try {
        const { value, acadYear } = await getModule(startYear, code);
        // An older year's exam dates would be wrong for this semester.
        const date = acadYear === sem.nusmodsYear ? termData(value, sem)?.examDate : undefined;
        return date ? { code, date } : null;
      } catch {
        return null;
      }
    }),
  );
  return found.filter((e): e is ExamInfo => e !== null);
}

/** Whack-a-Mod over the Home timetable. Everything the timetable needs to show comes back as nodes. */
export function useWhack(a: WhackArgs) {
  const { plan, semesters, sem, days, hours, layout } = a;
  const [extras] = useExtras();
  const fine = useMedia(FINE_DESKTOP);
  const reduced = useMedia(REDUCED);
  const slots = useMemo(() => emptySlots(days, hours, a.chosen), [days, hours, a.chosen]);
  const available = extras.whackAMod && fine && !reduced && a.codes.length > 0 && slots.length > 0;
  const current = semesters.find((s) => s.id === plan.currentSem);
  const season = examSeason(current, new Date());

  const gridRef = useRef<HTMLDivElement>(null);
  const [phase, setPhase] = useState<Phase>('idle');
  const [count, setCount] = useState(3);
  const [go, setGo] = useState(false);
  const [tally, setTally] = useState<Tally>({ score: 0, combo: 0 });
  const [left, setLeft] = useState(ROUND_MS);
  const [mods, setMods] = useState<ActiveMod[]>([]);
  const [fx, setFx] = useState<Fx[]>([]);
  const [cells, setCells] = useState<Cell[]>([]);
  const [muted, setMuted] = useState(readMuted);
  const [best, setBest] = useState(0);
  const [newBest, setNewBest] = useState(false);
  const [shake, setShake] = useState(0);

  // Timers and rounds read the latest values through refs, so they never act on a stale render.
  const live = useRef({ phase, available, slots, hours, layout, a, season, muted });
  live.current = { phase, available, slots, hours, layout, a, season, muted };
  const run = useRef(0);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const tick = useRef<ReturnType<typeof setInterval> | null>(null);
  const sound = useRef<Sound | null>(null);
  const deck = useRef<Deck | null>(null);
  const tallyRef = useRef<Tally>({ score: 0, combo: 0 });
  const modsRef = useRef<ActiveMod[]>([]);
  const cellsRef = useRef<Cell[]>([]);
  const startedAt = useRef(0);
  const nextId = useRef(1);
  const returnTo = useRef<HTMLElement | null>(null);

  const later = (fn: () => void, ms: number) => {
    const r = run.current;
    const t = setTimeout(() => {
      timers.current.delete(t);
      if (r === run.current) fn();
    }, ms);
    timers.current.add(t);
  };
  const stopTimers = () => {
    timers.current.forEach(clearTimeout);
    timers.current.clear();
    if (tick.current) clearInterval(tick.current);
    tick.current = null;
  };
  const syncMods = (next: ActiveMod[]) => {
    modsRef.current = next;
    setMods(next);
  };
  const setScore = (t: Tally) => {
    tallyRef.current = t;
    setTally(t);
  };

  const measure = useCallback((): Cell[] => {
    const root = gridRef.current;
    if (!root) return [];
    const { hours: hs, layout: lay, slots: sl } = live.current;
    const open = new Set(sl.map((s) => `${s.day}|${s.hour}`));
    const base = root.getBoundingClientRect();
    const out: Cell[] = [];
    root.querySelectorAll<HTMLElement>('[data-whack-day]').forEach((track) => {
      const day = track.dataset.whackDay!;
      const r = track.getBoundingClientRect();
      hs.forEach((h, i) => {
        if (!open.has(`${day}|${h}`)) return;
        const across = lay === 'horizontal';
        out.push({
          key: `${day}-${h}`,
          x: r.left - base.left + (across ? i * HOUR_W : 0),
          y: r.top - base.top + (across ? 0 : i * HOUR_H),
          w: across ? HOUR_W : r.width,
          h: across ? r.height : HOUR_H,
        });
      });
    });
    return out;
  }, []);

  const exit = useCallback(() => {
    run.current++;
    stopTimers();
    sound.current?.close();
    sound.current = null;
    modsRef.current = [];
    setMods([]);
    setFx([]);
    setGo(false);
    setPhase('idle');
    const back = returnTo.current?.isConnected ? returnTo.current : gridRef.current;
    returnTo.current = null;
    // After the layer is gone, so the focus is not lost with it.
    requestAnimationFrame(() => back?.focus({ preventScroll: true }));
  }, []);

  const finish = () => {
    stopTimers();
    modsRef.current = [];
    setMods([]);
    const score = tallyRef.current.score;
    const prev = readBest();
    const isBest = score > prev;
    if (isBest) saveBest(score);
    setBest(Math.max(score, prev));
    setNewBest(isBest);
    setLeft(0);
    setPhase('over');
    sound.current?.stopMusic();
    sound.current?.end();
  };

  const floatText = (cell: Cell, text: string, tone: Fx['tone']) => {
    const f = { id: nextId.current++, x: cell.x + cell.w / 2, y: cell.y + cell.h / 2, text, tone };
    setFx((p) => [...p, f]);
    later(() => setFx((p) => p.filter((q) => q.id !== f.id)), 700);
  };

  const hit = (id: number) => {
    const m = modsRef.current.find((x) => x.id === id);
    if (!m || m.state !== 'up' || live.current.phase !== 'play') return;
    const kind = m.card.kind;
    const next = applyHit(tallyRef.current, kind);
    setScore({ score: next.score, combo: next.combo });
    const s = sound.current;
    if (kind === 'trap') {
      s?.trap();
      setShake((n) => n + 1);
    } else if (kind === 'golden') s?.golden();
    else {
      s?.hit();
      if (next.combo >= 3) s?.chime(next.combo);
    }
    syncMods(modsRef.current.map((x) => (x.id === id ? { ...x, state: 'hit' } : x)));
    later(() => syncMods(modsRef.current.filter((x) => x.id !== id)), 260);
    floatText(m.cell, next.delta > 0 ? `+${next.delta}` : `−${-next.delta}`, kind === 'trap' ? 'neg' : kind === 'golden' ? 'gold' : 'pos');
  };

  const miss = (id: number) => {
    const m = modsRef.current.find((x) => x.id === id);
    if (!m || m.state !== 'up') return;
    setScore({ ...tallyRef.current, ...applyMiss(tallyRef.current, m.card.kind) });
    syncMods(modsRef.current.map((x) => (x.id === id ? { ...x, state: 'miss' } : x)));
    later(() => syncMods(modsRef.current.filter((x) => x.id !== id)), 240);
  };

  const spawn = (progress: number) => {
    const d = deck.current;
    if (!d) return;
    const used = new Set(modsRef.current.map((m) => m.cell.key));
    const free = cellsRef.current.filter((c) => !used.has(c.key));
    if (!free.length) return;
    const cell = free[Math.floor(Math.random() * free.length)]!;
    const kind = pickKind(Math.random(), d.golden !== null);
    const card = kind === 'golden' ? d.golden! : kind === 'trap' ? d.trap : d.normal[Math.floor(Math.random() * d.normal.length)]!;
    const mod: ActiveMod = { id: nextId.current++, cell, card, state: 'up' };
    syncMods([...modsRef.current, mod]);
    later(() => miss(mod.id), lifeMs(kind, progress));
  };

  const spawnLoop = () => {
    if (live.current.phase !== 'play') return;
    const progress = Math.min(1, (performance.now() - startedAt.current) / ROUND_MS);
    if (modsRef.current.filter((m) => m.state === 'up').length < MAX_UP) spawn(progress);
    later(spawnLoop, spawnDelayMs(progress));
  };

  const start = useCallback(() => {
    const L = live.current;
    if (!L.available) return;
    stopTimers();
    const r = ++run.current;
    const active = document.activeElement;
    returnTo.current = active instanceof HTMLElement && active !== document.body ? active : null;
    // Made here, inside the click or key press that starts the round, so the browser lets it play.
    sound.current?.close();
    sound.current = createSound(L.muted);
    L.a.onStart?.();
    // Bring the board to the middle of the screen; the cells are measured against the grid, so scrolling doesn't move them.
    gridRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    const found = measure();
    if (!found.length) return exit();
    cellsRef.current = found;
    setCells(found);
    modsRef.current = [];
    setMods([]);
    setFx([]);
    setScore({ score: 0, combo: 0 });
    setLeft(ROUND_MS);
    setNewBest(false);
    setGo(false);
    setCount(3);
    setPhase('count');
    L.phase = 'count';

    const { plan: p, semesters: sems, exams, colourOf, fallbackColours } = L.a;
    const course = (code: string, title: string, i: number): PoolCourse => ({ code, title, colour: colourOf(code) ?? fallbackColours[i % fallbackColours.length]! });
    const real = p.modules.filter((m) => !m.exchange);
    const allCourses = [...new Map(real.map((m, i) => [m.code, course(m.code, m.title, i)])).values()];
    const currentSem = sems.find((s) => s.id === p.currentSem);
    const currentCourses = [...new Map(real.filter((m) => activeInSemester(m, p.currentSem)).map((m, i) => [m.code, course(m.code, m.title, i)])).values()];
    const now = new Date();
    const examsP =
      L.season && currentSem
        ? loadExams(
            currentCourses.map((c) => c.code),
            currentSem,
          )
        : Promise.resolve(exams);

    const sleep = (ms: number) =>
      new Promise<boolean>((res) => {
        const t = setTimeout(() => res(r === run.current), ms);
        timers.current.add(t);
      });
    void (async () => {
      for (const n of [3, 2, 1]) {
        setCount(n);
        sound.current?.tick();
        if (!(await sleep(800))) return;
      }
      const found2 = await examsP;
      if (r !== run.current) return;
      const d = buildDeck({ season: L.season, allCourses, currentCourses, exams: found2, now });
      if (!d) return exit();
      deck.current = d;
      cellsRef.current = measure();
      setCells(cellsRef.current);
      live.current.phase = 'play';
      setPhase('play');
      setGo(true);
      sound.current?.go();
      sound.current?.music();
      startedAt.current = performance.now();
      later(() => setGo(false), 600);
      tick.current = setInterval(() => {
        const remaining = Math.max(0, ROUND_MS - (performance.now() - startedAt.current));
        setLeft(remaining);
        // The music speeds up for the last ten seconds.
        if (remaining < 10_000) sound.current?.hurry();
        if (remaining <= 0) finish();
      }, 100);
      spawnLoop();
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    saveMuted(next);
    if (sound.current) sound.current.muted = next;
  };

  // Esc leaves at any moment.
  useEffect(() => {
    if (phase === 'idle') return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && exit();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [phase, exit]);

  // Typing "whack" on Home starts a round, unless the keys are going into a field.
  useEffect(() => {
    if (!available || phase !== 'idle') return;
    let buf = '';
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.key.length !== 1 || isTypingTarget(e.target)) return;
      buf = (buf + e.key.toLowerCase()).slice(-5);
      if (buf === 'whack') {
        buf = '';
        start();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [available, phase, start]);

  // Anything that changes the grid ends the round; a resize only re-measures it.
  useEffect(() => {
    if (live.current.phase !== 'idle') exit();
  }, [layout, sem.id, plan.id, available, exit]);
  useEffect(() => {
    const root = gridRef.current;
    if (phase === 'idle' || !root || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      cellsRef.current = measure();
      setCells(cellsRef.current);
    });
    ro.observe(root);
    return () => ro.disconnect();
  }, [phase, measure]);
  useEffect(
    () => () => {
      run.current++;
      stopTimers();
      sound.current?.close();
    },
    [],
  );

  const playing = phase !== 'idle';
  const mult = multiplier(tally.combo);
  const seconds = Math.ceil(left / 1000);

  const chip: ReactNode =
    available && season && !playing ? (
      <button type="button" className="whack-chip" onClick={start} aria-label={`Need a break? Play Whack-a-Mod, ${label(season)}`}>
        <svg width="14" height="14" viewBox="0 0 32 32" aria-hidden>
          <g transform="rotate(-35 16 16)">
            <rect x="14" y="12" width="4" height="18" rx="1.5" fill="currentColor" opacity=".55" />
            <rect x="6" y="3" width="20" height="11" rx="3" fill="var(--color-accent)" />
          </g>
        </svg>
        Need a break?
        <span className="whack-tag">{label(season)}</span>
      </button>
    ) : null;

  const hud: ReactNode = playing ? (
    <div className="whack-hud" role="group" aria-label="Whack-a-Mod">
      <span>
        <span className="lbl">Score</span>
        <b aria-live="polite" aria-atomic>
          {tally.score}
        </b>
      </span>
      <span className="whack-combo">{tally.combo > 1 ? `Combo ${tally.combo} · x${mult}` : ''}</span>
      <span>
        <span className="lbl">Time</span>
        <b>{`0:${String(Math.min(30, seconds)).padStart(2, '0')}`}</b>
      </span>
      <span className="whack-hint">
        <kbd>Esc</kbd> to exit
      </span>
      <button
        type="button"
        className="whack-mute"
        aria-pressed={muted}
        aria-label={muted ? 'Unmute sound' : 'Mute sound'}
        title={muted ? 'Unmute sound' : 'Mute sound'}
        onClick={toggleMute}
      >
        {muted ? <VolumeX size={16} aria-hidden /> : <Volume2 size={16} aria-hidden />}
      </button>
      <div className="whack-bar" aria-hidden>
        <i style={{ transform: `scaleX(${left / ROUND_MS})` }} />
      </div>
    </div>
  ) : null;

  const layer: ReactNode = playing ? (
    <div className="whack-layer" role="region" aria-label="Whack-a-Mod game">
      {cells.map((c) => (
        <div key={c.key} className="whack-hole" style={{ left: c.x + 7, top: c.y + 5, width: c.w - 14, height: c.h - 10 }} />
      ))}
      {mods.map((m) => (
        <button
          key={m.id}
          type="button"
          className={`whack-mod whack-mod--${m.card.kind} is-${m.state}`}
          style={{ left: m.cell.x + 7, top: m.cell.y + 5, width: m.cell.w - 14, height: m.cell.h - 10, '--c': m.card.colour } as CSSProperties}
          aria-label={m.card.aria}
          onPointerDown={(e) => {
            e.preventDefault();
            hit(m.id);
          }}
          onClick={(e) => e.detail === 0 && hit(m.id)}
        >
          <b>{m.card.code}</b>
          <i>{m.card.sub}</i>
        </button>
      ))}
      {fx.map((f) => (
        <div key={f.id} className={`whack-fx whack-fx--${f.tone}`} style={{ left: f.x, top: f.y }}>
          <span>{f.text}</span>
          {f.tone !== 'neg' && [0, 1, 2, 3, 4, 5].map((i) => <i key={i} style={{ '--a': `${i * 60}deg` } as CSSProperties} />)}
        </div>
      ))}
    </div>
  ) : null;

  const screen: ReactNode =
    phase === 'count' || (phase === 'play' && go) ? (
      <div className={`whack-screen ${phase === 'count' ? 'whack-screen--count' : 'whack-go'}`} aria-hidden>
        <div key={phase === 'count' ? count : 0} className="whack-count">
          {phase === 'count' ? count : 'Go!'}
        </div>
      </div>
    ) : phase === 'over' ? (
      <div className="whack-screen">
        <div className="whack-end" role="dialog" aria-label="Round over">
          <h3>{`Whacked ${tally.score} ${tally.score === 1 ? 'mod' : 'mods'}`}</h3>
          {newBest && <p className="nb">New best</p>}
          <p className="best">Best: {best}</p>
          <div className="btns">
            <button type="button" className="whack-btn pri" autoFocus onClick={start}>
              Play again
            </button>
            <button type="button" className="whack-btn" onClick={exit}>
              Back to timetable
            </button>
          </div>
        </div>
      </div>
    ) : null;

  // The whole page goes dark; the timetable and its header stay lit above it.
  const backdrop: ReactNode = playing ? createPortal(<div className="whack-backdrop" aria-hidden />, document.body) : null;

  return {
    backdrop,
    raised: playing ? 'whack-raised' : '',
    chip,
    hud,
    layer,
    screen,
    gridRef: gridRef as RefObject<HTMLDivElement | null>,
    playing,
    cardClass: playing ? `whack-card whack-raised${shake ? ` whack-shake-${shake % 2}` : ''}` : '',
  };
}
