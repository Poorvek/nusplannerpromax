import { X } from 'lucide-react';
import type { ReactNode } from 'react';
import { toast } from '@/components/toaster';
import { setExtra, useExtras } from '@/lib/extras';
import { useNow } from '@/lib/hooks';
import { festiveOn, type Festive, type FestivalId } from './festivals';
import './festive.css';

/** Today's celebration, or null when there is none or the student turned festive touches off. Changes over at midnight in an open tab. */
export function useFestive(): Festive | null {
  const [extras] = useExtras();
  const now = useNow();
  return extras.festiveTouches ? festiveOn(now) : null;
}

// Hanging pieces, drawn on a 40x60 board and hung from (20, 0).
const cord = (to: number, stroke = '#b08d3c') => <path d={`M20 0V${to}`} stroke={stroke} strokeWidth="1.5" />;
const bauble = (fill: string) => (
  <>
    {cord(18)}
    <rect x="16" y="17" width="8" height="5" rx="1.5" fill="#d9b44a" />
    <circle cx="20" cy="35" r="14" fill={fill} />
    <path d="M7 32q13 7 26 0" stroke="#fff" strokeOpacity=".7" strokeWidth="2.5" fill="none" />
    <circle cx="15" cy="29" r="3" fill="#fff" opacity=".55" />
  </>
);
const star = (fill: string) => (
  <>
    {cord(14)}
    <path d="M20 13l4.6 9.6 10.4 1.5-7.5 7.4 1.8 10.5-9.3-5-9.3 5 1.8-10.5L5 24.1l10.4-1.5z" fill={fill} />
  </>
);
const lantern = (
  <>
    {cord(10)}
    <rect x="13" y="9" width="14" height="4" rx="1" fill="#e0a92e" />
    <ellipse cx="20" cy="25" rx="17" ry="13" fill="#d42a20" />
    <path d="M20 12v26M12 13.5q-6 11.5 0 23M28 13.5q6 11.5 0 23" stroke="#ff8d6b" strokeWidth="1.3" fill="none" />
    <rect x="13" y="37" width="14" height="4" rx="1" fill="#e0a92e" />
    <path d="M20 41v16M16.5 41v11M23.5 41v11" stroke="#e0a92e" strokeWidth="1.6" />
  </>
);
const orange = (
  <>
    {cord(20)}
    <circle cx="20" cy="33" r="13" fill="#f58a1f" />
    <path d="M20 21q8-9 14-4-5 7-14 4z" fill="#3f8f3a" />
    <circle cx="15" cy="28" r="3" fill="#fff" opacity=".4" />
  </>
);
const ketupat = (
  <>
    {cord(12, '#5c8f2e')}
    <g transform="translate(20 28) rotate(45)">
      <rect x="-11.5" y="-11.5" width="23" height="23" rx="2" fill="#8cc04b" />
      <path d="M-11.5-3.8h7.7v7.7h7.6v7.6M-3.8-11.5v7.7h7.6v7.7h7.7" stroke="#4f8424" strokeWidth="2.2" fill="none" />
      <rect x="-3.8" y="-3.8" width="7.6" height="7.6" fill="#d6e98a" />
    </g>
    <path d="M20 44q-5 7-3 14M20 44q5 7 3 14" stroke="#6ba336" strokeWidth="2" fill="none" />
  </>
);
const moon = (
  <>
    {cord(14)}
    <path d="M27 15a14 14 0 1 0 7 21 11.5 11.5 0 1 1-7-21z" fill="#e8bd45" />
    <path d="M29 22l1.7 3.5 3.8.5-2.8 2.7.7 3.8-3.4-1.8-3.4 1.8.7-3.8-2.8-2.7 3.8-.5z" fill="#e8bd45" />
  </>
);
const marigold = (
  <>
    {cord(44, '#4d8a35')}
    {[10, 26, 42].map((y, i) => (
      <g key={y}>
        <circle cx="20" cy={y} r="8" fill={i === 1 ? '#f7c22c' : '#f59b16'} />
        <circle cx="20" cy={y} r="4" fill={i === 1 ? '#e08a0a' : '#d96a08'} />
      </g>
    ))}
    <path d="M20 50l4 8h-8z" fill="#4d8a35" />
  </>
);
const diya = (
  <>
    <path d="M4 0L6 31M36 0L34 31" stroke="#b08d3c" strokeWidth="1.5" />
    <path d="M20 10q9 11 0 19-9-8 0-19z" fill="#ffb52e" />
    <path d="M20 17q4 6 0 11-4-5 0-11z" fill="#fff2b8" />
    <path d="M3 30h34q-3 18-17 18T3 30z" fill="#b5452c" />
    <path d="M6 35h28" stroke="#f3b53c" strokeWidth="2.5" strokeDasharray="2.5 3" />
  </>
);
const pennants = (
  <>
    {['#d8232a', '#fff', '#d8232a'].map((fill, i) => (
      <path key={i} d={`M${i * 23 - 23} ${i === 1 ? 0 : -3}h20l-10 21z`} fill={fill} stroke={i === 1 ? '#d6d6d0' : 'none'} />
    ))}
  </>
);

const GOLD = '#e8bd45';
/** A foil balloon of one digit of the new year. */
const digit = (n: string) => (
  <>
    {cord(12)}
    <text x="20" y="52" textAnchor="middle" fontSize="52" fontWeight="900" fill={GOLD} stroke="#a87b12" strokeWidth="1.5" strokeLinejoin="round">
      {n}
    </text>
  </>
);
const discoBall = (
  <>
    {cord(14)}
    <circle cx="20" cy="30" r="16" fill="#8f7bea" />
    <path d="M4 30h32M6.5 21h27M6.5 39h27M20 14v32M20 14q-15 16 0 32M20 14q15 16 0 32" stroke="#d9d0ff" strokeWidth="1.2" fill="none" />
    <circle cx="14" cy="23" r="3" fill="#fff" opacity=".8" />
  </>
);
const confetti = (fill: string) => <path d="M12 26l12-5 4 9-12 5z" fill={fill} />;

/** Where each firework bursts, in % of the screen, with its size in px and colours. */
const BURSTS = [
  { x: 22, y: 24, size: 260, ray: '#e2a81c', spark: '#ef6fa8' },
  { x: 74, y: 20, size: 300, ray: '#8f7bea', spark: '#e8bd45' },
  { x: 48, y: 44, size: 340, ray: '#e5487f', spark: '#4fb3d9' },
  { x: 86, y: 58, size: 240, ray: '#2f9fcb', spark: '#e8bd45' },
  { x: 12, y: 66, size: 280, ray: '#e5487f', spark: '#8f7bea' },
];
const RAYS = Array.from({ length: 14 }, (_, i) => (i * 360) / 14);

/** Fireworks. `once` bursts over the page as it opens and is gone in seconds; the others carry on behind everything. */
function Fireworks({ once = false }: { once?: boolean }) {
  return (
    <div aria-hidden className={once ? 'festive-fireworks festive-fireworks-once' : 'festive-fireworks'}>
      {BURSTS.map((b, i) => (
        <svg key={i} viewBox="-50 -50 100 100" style={{ left: `${b.x}%`, top: `${b.y}%`, width: b.size, animationDelay: `${0.3 + i * 0.9}s` }}>
          {RAYS.map((deg) => (
            <g key={deg} transform={`rotate(${deg})`}>
              <path d="M0-14V-38" stroke={b.ray} strokeWidth="1.8" strokeLinecap="round" />
              <circle cy="-45" r="2.2" fill={b.ray} />
              <circle cy="-26" r="1.6" fill={b.spark} transform="rotate(13)" />
            </g>
          ))}
        </svg>
      ))}
    </div>
  );
}
/** What hangs (in turn), the string and its lights, and what drifts down. */
const LOOKS: Record<FestivalId, { hang: ReactNode[]; string: string; lights: string[]; drift: [ReactNode, ReactNode] }> = {
  christmas: {
    hang: [bauble('#c62828'), star(GOLD), bauble('#1b7a43'), bauble('#d9a62e')],
    string: '#2f7d46',
    lights: ['#ffc93c', '#ff6b5e', '#5cc47e'],
    drift: [star(GOLD), bauble('#c62828')],
  },
  newYear: {
    hang: [], // The digits of the year, set below.
    string: '#a89bd9',
    lights: [],
    drift: [confetti('#e5487f'), confetti('#2f9fcb')],
  },
  chineseNewYear: { hang: [lantern, orange], string: '#d9a62e', lights: ['#ffc93c'], drift: [orange, lantern] },
  hariRayaPuasa: { hang: [ketupat, moon, ketupat, star(GOLD)], string: '#d9a62e', lights: ['#ffc93c', '#7fd08e'], drift: [ketupat, star(GOLD)] },
  nationalDay: { hang: [pennants], string: '#a8a8a2', lights: [], drift: [star('#d8232a'), star(GOLD)] },
  deepavali: { hang: [marigold, diya], string: '#4d8a35', lights: ['#ffc93c', '#ff9d5c'], drift: [marigold, star('#f7c22c')] },
};

const SWAGS = Array.from({ length: 30 }, (_, i) => i);
const DRIFTING = Array.from({ length: 12 }, (_, i) => i);
/** Where the four lights sit on a swag 92 wide that dips 16 in the middle. */
const LIGHTS = [0.2, 0.36, 0.64, 0.8].map((t) => ({ x: 92 * t, y: 64 * t * (1 - t) + 4 }));

/** A garland across the top of the page, with small pieces drifting down behind everything, and a button to turn it all off. */
export function FestiveDecor() {
  const festive = useFestive();
  const festival = festive?.festival;
  if (!festival) return null;
  const look = LOOKS[festival];
  const hang = festival === 'newYear' ? [...festive.greeting.replace(/\D/g, '')].map(digit).concat(discoBall) : look.hang;
  const hide = () => {
    setExtra('festiveTouches', false);
    toast('Decorations are off. Turn them back on in Settings, Extras.', { undo: false });
  };
  return (
    <div data-festive={festival} className="festive">
      <button
        type="button"
        onClick={hide}
        aria-label="Hide decorations"
        title="Hide decorations"
        className="absolute right-2 top-2 z-10 flex min-h-11 items-center gap-1 rounded-full border border-line bg-surface px-3 text-xs font-medium text-muted shadow-sm hover:text-ink md:right-4 md:min-h-8"
      >
        <X className="size-3.5" aria-hidden /> Hide
      </button>
      <div aria-hidden className="festive-garland">
        {SWAGS.map((i) => (
          <div key={i} className="festive-swag">
            <svg viewBox="0 0 92 78">
              <path d="M0 1q46 32 92 0" stroke={look.string} strokeWidth="2.5" fill="none" />
              {look.lights.length > 0 &&
                LIGHTS.map((l, j) => (
                  <circle key={j} className={(i + j) % 2 ? 'festive-light' : undefined} cx={l.x} cy={l.y} r="3.6" fill={look.lights[(i + j) % look.lights.length]} />
                ))}
            </svg>
            <svg viewBox="0 0 40 60" className="festive-hang" style={{ animationDelay: `${-i * 0.7}s` }}>
              {hang[i % hang.length]}
            </svg>
          </div>
        ))}
      </div>
      {festival === 'newYear' && (
        <>
          <Fireworks />
          <Fireworks once />
        </>
      )}
      <div aria-hidden className="festive-drift">
        {DRIFTING.map((i) => (
          <svg key={i} viewBox="0 10 40 48" style={{ left: `${(i * 37 + 4) % 98}%`, animationDuration: `${14 + (i % 5) * 3}s`, animationDelay: `${-i * 2.3}s` }}>
            {look.drift[i % 2]}
          </svg>
        ))}
      </div>
    </div>
  );
}
