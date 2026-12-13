/** Synthesised effects, no audio files. The context is made on the click that starts a round. */
export interface Sound {
  muted: boolean;
  hit(): void;
  chime(combo: number): void;
  golden(): void;
  trap(): void;
  tick(): void;
  go(): void;
  end(): void;
  close(): void;
}

type Wave = OscillatorType;

export function createSound(muted: boolean): Sound {
  const w = window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
  const Ctor = w.AudioContext ?? w.webkitAudioContext;
  let ctx: AudioContext | null = null;
  try {
    ctx = Ctor ? new Ctor() : null;
    void ctx?.resume();
  } catch {
    ctx = null;
  }

  const tone = (freq: number, at: number, dur: number, type: Wave, gain: number, to?: number) => {
    if (!ctx || api.muted) return;
    const t = ctx.currentTime + at;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (to) osc.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  };

  const api: Sound = {
    muted,
    hit: () => tone(520, 0, 0.09, 'square', 0.1, 220),
    // Pitch climbs a semitone per hit in a row, capped at two octaves.
    chime: (combo) => {
      const f = 523.25 * 2 ** (Math.min(combo, 24) / 12);
      tone(f, 0.05, 0.16, 'triangle', 0.12);
      tone(f * 1.5, 0.1, 0.18, 'sine', 0.06);
    },
    golden: () => {
      tone(988, 0, 0.08, 'square', 0.09);
      tone(1319, 0.08, 0.3, 'square', 0.09);
    },
    trap: () => {
      tone(110, 0, 0.35, 'sawtooth', 0.16, 70);
      tone(117, 0, 0.35, 'sawtooth', 0.12, 74);
    },
    tick: () => tone(660, 0, 0.08, 'sine', 0.1),
    go: () => tone(990, 0, 0.3, 'sine', 0.13),
    end: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.12, 0.22, 'triangle', 0.12)),
    close: () => {
      void ctx?.close().catch(() => undefined);
      ctx = null;
    },
  };
  return api;
}
