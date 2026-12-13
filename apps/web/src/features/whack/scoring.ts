import type { CardKind } from './pool';

export const ROUND_MS = 30_000;
export const GOLDEN_POINTS = 3;
export const TRAP_PENALTY = 2;

export interface Tally {
  score: number;
  combo: number;
}

/** x1, rising by one every five hits in a row, up to x4. */
export const multiplier = (combo: number) => Math.min(4, 1 + Math.floor(combo / 5));

/** A hit: normal is +1, gold +3, both times the multiplier. A trap costs 2, breaks the combo, and never goes below 0. */
export function applyHit(t: Tally, kind: CardKind): Tally & { delta: number } {
  if (kind === 'trap') {
    const score = Math.max(0, t.score - TRAP_PENALTY);
    return { score, combo: 0, delta: score - t.score };
  }
  const combo = t.combo + 1;
  const delta = (kind === 'golden' ? GOLDEN_POINTS : 1) * multiplier(combo);
  return { score: t.score + delta, combo, delta };
}

/** A normal mod that ducks away unhit breaks the combo. */
export const applyMiss = (t: Tally, kind: CardKind): Tally => (kind === 'normal' ? { ...t, combo: 0 } : t);

/** How long a card stays up, in ms: about a second, a little shorter as the round goes on. `progress` is 0 to 1. */
export function lifeMs(kind: CardKind, progress: number, rand = Math.random()) {
  const speed = 1 - 0.15 * progress;
  return Math.round((kind === 'golden' ? 800 : kind === 'trap' ? 1150 : 950 + rand * 100) * speed);
}

/** Pause before the next card. */
export const spawnDelayMs = (progress: number, rand = Math.random()) => Math.round(620 - progress * 220 + rand * 160);

/** Mostly normal cards, now and then gold or a trap. */
export function pickKind(rand: number, hasGolden: boolean): CardKind {
  if (hasGolden && rand < 0.07) return 'golden';
  return rand < 0.19 ? 'trap' : 'normal';
}

const BEST_KEY = 'plannerpromax:whack-best';
const MUTE_KEY = 'plannerpromax:whack-muted';

export function readBest(): number {
  try {
    return Number(localStorage.getItem(BEST_KEY)) || 0;
  } catch {
    return 0;
  }
}

export function saveBest(n: number) {
  try {
    localStorage.setItem(BEST_KEY, String(n));
  } catch {
    /* private mode: not kept */
  }
}

export function readMuted(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

export function saveMuted(m: boolean) {
  try {
    localStorage.setItem(MUTE_KEY, m ? '1' : '0');
  } catch {
    /* private mode: not kept */
  }
}
