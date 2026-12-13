import { useId } from 'react';
import { cn } from '@/lib/utils';
import type { CookedStage } from './cooked';

export const STAGES: CookedStage[] = ['Newbie', 'Cooking', 'Cooked'];

/** The bread: a slice with a rounded top. */
const SLICE = 'M34 76L34 34C27 33 26 22 33 19C37 17 42 17 48 17C54 17 59 17 63 19C70 22 69 33 62 34L62 76Z';

/**
 * Toast in a toaster. The bread is drawn first and clipped to the area above the slot,
 * so nothing of it shows below or through the toaster body.
 */
function Toast({ stage, className }: { stage: CookedStage; className?: string }) {
  const clip = `cm-clip-${useId().replace(/\W/g, '')}`;
  return (
    <div className={cn('cm', className)} data-stage={STAGES.indexOf(stage)} aria-hidden="true">
      <svg viewBox="0 0 96 96" focusable="false">
        <defs>
          <clipPath id={clip}>
            <rect x="0" y="-30" width="96" height="92.5" />
          </clipPath>
        </defs>
        <ellipse className="cm-shadow" cx="48" cy="92" rx="38" ry="3" />
        <g className="cm-layer cm-s0">
          <g transform="translate(80 40) scale(.7)">
            <path className="cm-sparkle" d="M0-6L1.6-1.6 6 0 1.6 1.6 0 6-1.6 1.6-6 0-1.6-1.6Z" />
          </g>
          <g transform="translate(15 48) scale(.6)">
            <path className="cm-sparkle" style={{ animationDelay: '.8s' }} d="M0-6L1.6-1.6 6 0 1.6 1.6 0 6-1.6 1.6-6 0-1.6-1.6Z" />
          </g>
        </g>
        <g className="cm-layer cm-s1">
          <path className="cm-steam" d="M42 12Q39 8 42 4" />
          <path className="cm-steam" style={{ animationDelay: '.7s' }} d="M54 12Q51 8 54 4" />
        </g>
        <g clipPath={`url(#${clip})`}>
          <g className="cm-rise">
            <g className="cm-idle">
              <path className="cm-o" d={SLICE} />
              <path className="cm-i" d={SLICE} transform="translate(48 46) scale(.78) translate(-48 -46)" />
              <g className="cm-layer cm-s0">
                <circle className="cm-f" cx="41" cy="30" r="1.9" />
                <circle className="cm-f" cx="55" cy="30" r="1.9" />
                <path className="cm-st" style={{ strokeWidth: 1.4 }} d="M44 35Q48 39 52 35" />
              </g>
              <g className="cm-layer cm-s1">
                <path className="cm-st" d="M37 31Q41 26 45 31M51 31Q55 26 59 31" />
                <path className="cm-f" d="M42 37Q48 46 54 37Z" />
                <ellipse className="cm-cheek" cx="36" cy="38" rx="3" ry="2" />
                <ellipse className="cm-cheek" cx="60" cy="38" rx="3" ry="2" />
              </g>
              <g className="cm-layer cm-s2">
                <path className="cm-st" style={{ stroke: '#fbf6ec' }} d="M37 28L45 35M45 28L37 35M51 28L59 35M59 28L51 35" />
                <path className="cm-st" style={{ stroke: '#fbf6ec' }} d="M41 42q2-3 4 0t4 0t4 0" />
                <circle cx="40" cy="55" r="1.4" fill="#1a1a1a" opacity=".6" />
                <circle cx="56" cy="52" r="1.2" fill="#1a1a1a" opacity=".6" />
              </g>
            </g>
          </g>
        </g>
        <rect x="12" y="62" width="68" height="26" rx="9" fill="var(--cm-metal)" />
        <rect x="14" y="63" width="64" height="4" rx="2" fill="#fff" opacity=".35" />
        <rect x="22" y="60" width="48" height="5" rx="2.5" fill="#26262b" />
        <rect x="83" y="67" width="3" height="15" rx="1.5" fill="#26262b" opacity=".25" />
        <rect className="cm-lever" x="79" y="76" width="11" height="5" rx="2.5" />
        <circle className="cm-led" cx="26" cy="77" r="3" />
        <circle cx="40" cy="77" r="4.5" fill="var(--cm-metal2)" />
        <path className="cm-st" style={{ strokeWidth: 1.3, stroke: '#26262b' }} d="M40 73.5V77" />
        <g className="cm-layer cm-s2">
          {[0, 1, 2].map((i) => (
            <circle key={i} className="cm-smoke" style={{ animationDelay: `${i * 0.7}s` }} cx={46 + (i - 1) * 4} cy="12" r={3.2 + i * 0.4} />
          ))}
          <g transform="translate(80 19)">
            <g className="cm-ring">
              <circle cx="-4" cy="-8" r="2.4" fill="#ff9a90" />
              <circle cx="4" cy="-8" r="2.4" fill="#ff9a90" />
              <circle r="6.5" fill="#fff" stroke="#1a1a1a" strokeWidth="1.6" />
              <path className="cm-st" style={{ strokeWidth: 1.3 }} d="M0-3.5V0L2.5 1.5" />
            </g>
          </g>
          <path className="cm-arcs" d="M89 12Q92 18 89 24" />
          <path className="cm-arcs" style={{ animationDelay: '.25s' }} d="M92 9Q96 18 92 27" />
        </g>
      </svg>
    </div>
  );
}

/**
 * How heavy a plan's worst semester is, as toast in a toaster.
 * `shown` is the stage drawn right now, for the intro that steps up to `stage`.
 */
export function CookedMeter({ stage, score, size = 'sm', hours, shown = stage }: { stage: CookedStage; score: number; size?: 'sm' | 'lg'; hours?: number; shown?: CookedStage }) {
  const label = `Cooked meter: ${stage}, ${hours !== undefined ? `${hours} hours a week` : `${score} out of 100`}`;
  return (
    <div role="img" aria-label={label} className={cn(size === 'lg' ? 'mx-auto aspect-square w-full max-w-60 max-[375px]:max-w-40' : 'size-12 shrink-0')}>
      <Toast stage={shown} className="size-full" />
    </div>
  );
}
