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
  /** Background loop for the round; picks up speed for the last stretch. */
  music(): void;
  hurry(): void;
  stopMusic(): void;
  close(): void;
}

// An original two-bar loop in A minor, as MIDI notes per sixteenth (null rests).
const LEAD = [69, null, 72, null, 76, null, 81, null, 79, null, 76, null, 72, null, 76, null, 77, null, 81, null, 84, null, 81, null, 79, null, 76, null, 74, null, 76, 79];
// Chord roots per half bar: Am, C, F, G.
const ROOTS = [45, 48, 41, 43];
const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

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

  // A short burst of noise for the hi-hat, made once.
  let noise: AudioBuffer | null = null;
  const hat = (at: number) => {
    if (!ctx || api.muted) return;
    if (!noise) {
      noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.05), ctx.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const src = ctx.createBufferSource();
    const hp = ctx.createBiquadFilter();
    const g = ctx.createGain();
    hp.type = 'highpass';
    hp.frequency.value = 7000;
    g.gain.setValueAtTime(0.025, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.04);
    src.buffer = noise;
    src.connect(hp).connect(g).connect(ctx.destination);
    src.start(at);
  };

  // Notes are scheduled a little ahead on the audio clock, so timers that run late don't make it stutter.
  let loop: ReturnType<typeof setInterval> | null = null;
  let step = 0;
  let nextAt = 0;
  let bpm = 150;
  const schedule = () => {
    if (!ctx) return;
    while (nextAt < ctx.currentTime + 0.2) {
      const at = nextAt - ctx.currentTime;
      const sixteenth = 60 / bpm / 4;
      const lead = LEAD[step % LEAD.length];
      if (lead != null) tone(hz(lead), at, sixteenth * 1.6, 'square', 0.03);
      if (step % 2 === 0) {
        const root = ROOTS[Math.floor(step / 8) % ROOTS.length]!;
        tone(hz(step % 4 === 0 ? root : root + 12), at, sixteenth * 1.8, 'triangle', 0.07);
      }
      if (step % 4 === 2) hat(nextAt);
      nextAt += sixteenth;
      step++;
    }
  };
  const stopMusic = () => {
    if (loop) clearInterval(loop);
    loop = null;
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
    music: () => {
      if (!ctx || loop) return;
      step = 0;
      bpm = 150;
      nextAt = ctx.currentTime + 0.05;
      schedule();
      loop = setInterval(schedule, 50);
    },
    hurry: () => {
      bpm = 180;
    },
    stopMusic,
    close: () => {
      stopMusic();
      void ctx?.close().catch(() => undefined);
      ctx = null;
    },
  };
  return api;
}
