export interface Pt {
  x: number;
  y: number;
}

/** Y range that hugs the data with padding, snapped to half points and capped at `cap`. */
export function niceDomain(values: number[], cap = 5): { lo: number; hi: number } {
  if (!values.length) return { lo: 0, hi: cap };
  let lo = Math.max(0, Math.floor((Math.min(...values) - 0.3) * 2) / 2);
  const hi = Math.min(cap, Math.max(Math.ceil((Math.max(...values) + 0.2) * 2) / 2, lo + 1));
  lo = Math.min(lo, hi - 1);
  return { lo: Math.max(0, lo), hi };
}

/** Gridline values from top to bottom: halves for a short range, whole numbers for a tall one. */
export function ticks(lo: number, hi: number): number[] {
  const step = hi - lo > 2.5 ? 1 : 0.5;
  const out: number[] = [];
  for (let v = hi; v >= lo - 1e-9; v -= step) out.push(Number(v.toFixed(2)));
  return out;
}

/** Indices of x labels to show, evenly thinned to at most `max`; the last label is always kept. */
export function visibleLabels(count: number, max: number): number[] {
  if (count <= max) return Array.from({ length: count }, (_, i) => i);
  const stride = Math.ceil(count / max);
  const out: number[] = [];
  for (let i = count - 1; i >= 0; i -= stride) out.unshift(i);
  return out;
}

/** Smooth curve through the points that never overshoots them (monotone cubic, Fritsch–Carlson). */
export function monotonePath(pts: Pt[]): string {
  const f = (n: number) => n.toFixed(1);
  if (!pts.length) return '';
  if (pts.length === 1) return `M${f(pts[0]!.x)},${f(pts[0]!.y)}`;
  const n = pts.length;
  const dx: number[] = [];
  const slope: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    dx.push(pts[i + 1]!.x - pts[i]!.x);
    slope.push((pts[i + 1]!.y - pts[i]!.y) / (dx[i] || 1));
  }
  const t: number[] = [slope[0]!];
  for (let i = 1; i < n - 1; i++) t.push(slope[i - 1]! * slope[i]! <= 0 ? 0 : (slope[i - 1]! + slope[i]!) / 2);
  t.push(slope[n - 2]!);
  for (let i = 0; i < n - 1; i++) {
    if (slope[i] === 0) {
      t[i] = 0;
      t[i + 1] = 0;
      continue;
    }
    const a = t[i]! / slope[i]!;
    const b = t[i + 1]! / slope[i]!;
    const s = a * a + b * b;
    if (s > 9) {
      const k = 3 / Math.sqrt(s);
      t[i] = k * a * slope[i]!;
      t[i + 1] = k * b * slope[i]!;
    }
  }
  let d = `M${f(pts[0]!.x)},${f(pts[0]!.y)}`;
  for (let i = 0; i < n - 1; i++) {
    const p = pts[i]!;
    const q = pts[i + 1]!;
    d += ` C${f(p.x + dx[i]! / 3)},${f(p.y + (t[i]! * dx[i]!) / 3)} ${f(q.x - dx[i]! / 3)},${f(q.y - (t[i + 1]! * dx[i]!) / 3)} ${f(q.x)},${f(q.y)}`;
  }
  return d;
}

/** Closes a curve down to the baseline so it can be filled. */
export function areaPath(pts: Pt[], baseline: number): string {
  if (pts.length < 2) return '';
  const first = pts[0]!;
  const last = pts[pts.length - 1]!;
  return `${monotonePath(pts)} L${last.x.toFixed(1)},${baseline.toFixed(1)} L${first.x.toFixed(1)},${baseline.toFixed(1)} Z`;
}

/** Index of the point whose x is closest to `x`. */
export function nearestIndex(xs: number[], x: number): number {
  let best = 0;
  for (let i = 1; i < xs.length; i++) if (Math.abs(xs[i]! - x) < Math.abs(xs[best]! - x)) best = i;
  return best;
}

export const easeOutCubic = (t: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
