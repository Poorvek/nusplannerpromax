import { ChevronDown } from 'lucide-react';
import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { usePhone } from '@/lib/hooks';
import { cn } from '@/lib/utils';
import { dateLabel, nearby, type Mark, type Progress } from './semester-progress';
import './semester-path.css';

const H = 50;
const BASE = 45;
const LEFT = 8;
const RIGHT = 16;
const LINE = 5;
/** Trees, flags and the student, against their drawn size. */
const SMALL = 0.68;
const WALK_MS = 900;

/** The student walks in once per visit, not each time Home is opened. */
let walked = false;

const still = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
const pointColour = (m: Mark) => ({ '--c': m.colour }) as CSSProperties;

/** Where the semester stands, in words, over a hill to walk up on wide screens or a slim bar on phones. */
export function SemesterPath({ progress }: { progress: Progress }) {
  const phone = usePhone();
  return phone ? <SemesterBar progress={progress} /> : <Hill progress={progress} />;
}

function Caption({ progress: p }: { progress: Progress }) {
  return (
    <span className="flex flex-wrap justify-between gap-x-3 whitespace-nowrap text-xs">
      <span>
        <b className="font-semibold">{p.label}</b> <span className="text-muted">· {p.term}</span>
      </span>
      <span className="text-muted">{p.toGo}</span>
    </span>
  );
}

function Hill({ progress: p }: { progress: Progress }) {
  const box = useRef<HTMLDivElement>(null);
  const man = useRef<SVGGElement>(null);
  const [w, setW] = useState(480);
  const [tip, setTip] = useState<Mark | null>(null);
  const [walking, setWalking] = useState(() => !walked && !still());
  const tipId = useId();

  useLayoutEffect(() => {
    const el = box.current!;
    const read = () => el.offsetWidth && setW(el.offsetWidth);
    read();
    if (!('ResizeObserver' in window)) return;
    const watch = new ResizeObserver(read);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  const span = p.end + 1 - p.start;
  const x = (d: number) => LEFT + (Math.min(Math.max(d - p.start, 0), span) / span) * (w - LEFT - RIGHT);
  const y = (d: number) => {
    const t = Math.min(Math.max(d - p.start, 0), span) / span;
    return BASE - 19 * t ** 1.5 - 3 * Math.sin(t * 9) * (1 - t);
  };
  const line = (from: number, to: number) => {
    let out = '';
    for (let i = 0; i <= 40; i++) {
      const d = from + ((to - from) * i) / 40;
      out += `${i ? 'L' : 'M'}${x(d).toFixed(1)} ${y(d).toFixed(1)}`;
    }
    return out;
  };
  const stand = (d: number) => `translate(${x(d).toFixed(1)} ${(y(d) - LINE / 2).toFixed(1)}) scale(${SMALL})`;

  const draw = useRef(stand);
  draw.current = stand;
  useEffect(() => {
    if (!walking) return;
    let frame = 0;
    let began = 0;
    const step = (t: number) => {
      began ||= t;
      const k = Math.min(1, (t - began) / WALK_MS);
      const eased = k < 0.5 ? 2 * k * k : 1 - (2 - 2 * k) ** 2 / 2;
      man.current?.setAttribute('transform', draw.current(p.start + (Math.min(Math.max(p.today, p.start), p.end + 1) - p.start) * eased));
      if (k < 1) frame = requestAnimationFrame(step);
      else {
        walked = true;
        setWalking(false);
      }
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [walking, p.start, p.end, p.today]);

  const bands = p.marks.filter((m) => m.to > m.from);
  const recess = bands.find((m) => m.kind === 'recess');
  const point = (m: Mark) => ({
    tabIndex: 0,
    role: 'img',
    'aria-label': `${m.title}, ${m.detail}`,
    'aria-describedby': tip === m ? tipId : undefined,
    'data-kind': m.kind,
    className: 'mark',
    onPointerEnter: () => setTip(m),
    onPointerLeave: () => setTip(null),
    onClick: () => setTip(m),
    onFocus: () => setTip(m),
    onBlur: () => setTip(null),
  });
  const tipDay = tip && (tip.from + Math.min(tip.to, p.end) + 1) / 2;

  return (
    <div className="sem">
      <Caption progress={p} />
      <div ref={box} className="relative">
        <svg className="block w-full overflow-visible" height={H} viewBox={`0 0 ${w} ${H}`} role="group" aria-label={`${p.label}, ${p.toGo}`}>
          <path d={`${line(p.start, p.end + 1)}V${H}H${LEFT}Z`} fill="var(--color-good)" opacity=".13" />
          {[0.05, 0.21, 0.29, 0.58, 0.69, 0.79].map((t, i) => {
            const d = p.start + span * t;
            return (
              <g key={t} aria-hidden transform={`translate(${x(d)} ${y(d)}) scale(${i % 2 ? 0.45 : 0.6})`} opacity=".55">
                <line y2="-7" stroke="var(--color-muted)" strokeWidth="2" />
                <path d="M0 -24L7 -6H-7z" fill="var(--color-good)" />
              </g>
            );
          })}
          <path d={line(p.start, p.end + 1)} fill="none" stroke="var(--color-line-strong)" strokeWidth={LINE} strokeLinecap="round" />
          {p.today > p.start && <path d={line(p.start, Math.min(p.today, p.end + 1))} fill="none" stroke="var(--color-accent)" strokeWidth={LINE} strokeLinecap="round" />}
          {bands.map((m) => {
            const d = line(m.from, Math.min(m.to, p.end) + 1);
            return (
              <g key={m.kind} {...point(m)}>
                <path d={d} fill="none" stroke="transparent" strokeWidth="22" />
                <path className="line" d={d} fill="none" stroke="var(--m)" strokeWidth={LINE} opacity={p.today > m.to ? 0.55 : 1} />
              </g>
            );
          })}
          {p.marks
            .filter((m) => m.kind === 'holiday')
            .map((m) => (
              <g key={m.title + m.from} {...point(m)}>
                <circle cx={x(m.from + 0.5)} cy={y(m.from + 0.5)} r="11" fill="transparent" />
                <circle className="dot" cx={x(m.from + 0.5)} cy={y(m.from + 0.5)} r="3" fill="var(--color-surface)" stroke="var(--m)" strokeWidth="2" />
              </g>
            ))}
          {p.marks
            .filter((m) => m.kind === 'exam')
            .map((m) => (
              <g key={m.title} {...point(m)} style={pointColour(m)} transform={`translate(${x(m.from + 0.5)} ${y(m.from + 0.5) - LINE / 2}) scale(${SMALL})`}>
                <rect x="-6" y="-24" width="16" height="28" fill="transparent" />
                <path d="M0 0v-20" stroke="var(--color-ink)" strokeWidth="1.5" />
                <path d="M0 -20l9 4-9 4z" fill="var(--m)" />
              </g>
            ))}
          {recess && !p.resting && (
            <path aria-hidden pointerEvents="none" fill="var(--rest)" d={`M${x((recess.from + recess.to + 1) / 2) - 6} ${y((recess.from + recess.to + 1) / 2) - 2}l6 -9l6 9z`} />
          )}
          <g aria-hidden transform={`translate(${x(p.end + 1) + 3} ${y(p.end + 1)}) scale(${SMALL})`}>
            <line y2="-30" stroke="var(--color-ink)" strokeWidth="2" />
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <rect key={i} x={1 + (i % 3) * 5} y={-30 + Math.floor(i / 3) * 5} width="5" height="5" fill={i % 2 ? 'var(--color-surface)' : 'var(--color-ink)'} />
            ))}
            <rect x="1" y="-30" width="15" height="10" fill="none" stroke="var(--color-ink)" strokeWidth=".8" />
          </g>
          <g ref={man} aria-hidden pointerEvents="none" className={cn('walker', walking && 'walking')} transform={stand(walking ? p.start : p.today)}>
            <Walker pose={walking ? 'walk' : p.today > p.end ? 'done' : p.resting ? 'rest' : 'stand'} />
          </g>
        </svg>
        {tip && tipDay !== null && (
          // Below the line, so a long list is never cut off by the top of the window; slides with the mark so it stays inside the card.
          <div
            id={tipId}
            role="tooltip"
            className="pointer-events-none absolute z-10 w-max max-w-full rounded-[10px] bg-ink px-3 py-2 text-xs leading-snug text-canvas shadow-lg"
            style={{ left: x(tipDay), top: y(tipDay) + 14, transform: `translateX(-${((x(tipDay) / w) * 100).toFixed(1)}%)` }}
          >
            {nearby(p.marks, tip, x).map((m, i) => (
              <div key={m.title + m.from} className={cn(i > 0 && 'mt-1.5 border-t border-canvas/20 pt-1.5')}>
                <b className="block text-[13px]">{m.title}</b>
                {m.detail}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/** A stick figure with a backpack, feet at 0,0. */
function Walker({ pose }: { pose: 'walk' | 'stand' | 'rest' | 'done' }) {
  const head = <circle cy="-26.5" r="4" fill="var(--color-ink)" />;
  const pack = <path className="pack" d="M-3.2 -20.5h-3.2a2 2 0 0 0-2 2v5a2 2 0 0 0 2 2h3.2z" />;
  if (pose === 'rest')
    return (
      <>
        <g className="bench">
          <line x1="-9" y1="-7" x2="9" y2="-7" />
          <line x1="-7" y1="-7" x2="-7" y2="0" />
          <line x1="7" y1="-7" x2="7" y2="0" />
        </g>
        <g transform="translate(-3 5)">
          {head}
          <path d="M0 -22V-13H8V-5.5M0 -19L6 -16" />
        </g>
      </>
    );
  if (pose === 'done')
    return (
      <>
        {pack}
        {head}
        <path d="M0 -22V-11M0 -11L-4 0M0 -11L4 0M0 -20L-6 -28M0 -20L6 -28" />
      </>
    );
  const step = pose === 'stand' ? 3 : 5;
  return (
    <>
      {pack}
      {head}
      <path d="M0 -22V-11M0 -19.5L5.5 -14" />
      <g transform="translate(0 -11)">
        <g className="leg">
          <line x2={-step} y2="11" />
        </g>
        <g className="leg">
          <line x2={step} y2="11" />
        </g>
      </g>
    </>
  );
}

/** Phones: one slim bar. Tapping it lists what is still to come. */
function SemesterBar({ progress: p }: { progress: Progress }) {
  const [open, setOpen] = useState(false);
  const span = p.end + 1 - p.start;
  const pct = (d: number) => `${(Math.min(Math.max(d - p.start, 0), span) / span) * 100}%`;
  const ahead = p.marks.filter((m) => m.to >= p.today);
  return (
    <div className="sem border-t border-line">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="block min-h-11 w-full py-1 text-left">
        <span className="flex items-center gap-1">
          <span className="min-w-0 flex-1">
            <Caption progress={p} />
          </span>
          <ChevronDown className={cn('size-4 shrink-0 text-muted transition-transform', open && 'rotate-180')} aria-hidden />
        </span>
        <span aria-hidden className="relative mt-1.5 block h-1.5 rounded-full bg-line-strong">
          <span className="absolute inset-y-0 left-0 rounded-full bg-accent" style={{ width: pct(p.today) }} />
          {p.marks
            .filter((m) => m.to > m.from)
            .map((m) => (
              <span key={m.kind} data-kind={m.kind} className="absolute inset-y-0 bg-[var(--m)]" style={{ left: pct(m.from), right: `calc(100% - ${pct(m.to + 1)})` }} />
            ))}
          <span className="absolute -top-[5px] -ml-2 size-4 rounded-full border-[3px] border-surface bg-accent" style={{ left: pct(p.today) }} />
        </span>
      </button>
      {open && (
        <ul className="m-0 mt-1 list-none p-0 text-[13px]">
          {ahead.map((m) => (
            <li key={m.title + m.from} data-kind={m.kind} style={pointColour(m)} className="flex items-center gap-2.5 py-1.5">
              <span aria-hidden className="size-2.5 shrink-0 rounded-full bg-[var(--m)]" />
              {m.title}
              <span className="ml-auto text-muted">
                {dateLabel(m.from)}
                {m.to > m.from && ` – ${dateLabel(m.to)}`}
              </span>
            </li>
          ))}
          {!ahead.length && <li className="py-1.5 text-muted">Nothing left this semester.</li>}
        </ul>
      )}
    </div>
  );
}
