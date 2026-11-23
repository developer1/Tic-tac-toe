let context: AudioContext | null = null;
let master: GainNode | null = null;
let muted = false;

export function setMuted(next: boolean): void {
  muted = next;
  if (master) master.gain.value = next ? 0 : 1;
}

/** Create and resume the context inside a user gesture. Safari stays silent until this runs. */
export function unlockAudio(): void {
  try {
    const ctx = ensure();
    const buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.start();
    if (ctx.state !== 'running') void ctx.resume();
  } catch {
    /* Sound is optional if a browser blocks the audio device. */
  }
}

export function playPlace(mark: 'X' | 'O', step: number): void {
  audible((ctx, when) => {
    const base = mark === 'X' ? 740 : 494;
    const freq = base * (1 + Math.min(step, 8) * 0.03);
    tone(ctx, freq, when, 0.12, 'triangle', 0.55);
    tone(ctx, freq * 2, when, 0.09, 'sine', 0.22);
  });
}

export function playWin(): void {
  audible((ctx, when) => {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, index) => {
      const start = when + index * 0.09;
      tone(ctx, freq, start, 0.2, 'triangle', 0.48);
      tone(ctx, freq * 2, start, 0.14, 'sine', 0.16);
    });
  });
}

export function playLose(): void {
  audible((ctx, when) => {
    [392, 311.13, 246.94].forEach((freq, index) => {
      tone(ctx, freq, when + index * 0.1, 0.22, 'triangle', 0.42);
    });
  });
}

export function playTie(): void {
  audible((ctx, when) => {
    tone(ctx, 494, when, 0.16, 'triangle', 0.42);
    tone(ctx, 659.25, when + 0.11, 0.2, 'sine', 0.36);
  });
}

export function playUndo(): void {
  audible((ctx, when) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(640, when);
    osc.frequency.exponentialRampToValueAtTime(160, when + 0.14);
    gain.gain.setValueAtTime(0.4, when);
    gain.gain.linearRampToValueAtTime(0.0001, when + 0.15);
    osc.connect(gain);
    gain.connect(bus(ctx));
    osc.start(when);
    osc.stop(when + 0.16);
    tone(ctx, 220, when, 0.08, 'triangle', 0.28);
  });
}

export function playButton(): void {
  audible((ctx, when) => {
    tone(ctx, 988, when, 0.06, 'triangle', 0.4);
    tone(ctx, 1480, when, 0.05, 'sine', 0.18);
  });
}

function audible(play: (ctx: AudioContext, when: number) => void): void {
  if (muted) return;
  let ctx: AudioContext;
  try {
    ctx = ensure();
  } catch {
    return;
  }
  const run = () => {
    if (muted || ctx.state !== 'running') return;
    play(ctx, ctx.currentTime + 0.015);
  };
  if (ctx.state === 'running') {
    run();
    return;
  }
  void ctx.resume().then(run).catch(() => undefined);
}

function ensure(): AudioContext {
  if (context) return context;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  context = new Ctor();
  master = context.createGain();
  master.gain.value = muted ? 0 : 1;
  master.connect(context.destination);
  return context;
}

function bus(ctx: AudioContext): GainNode {
  if (!master) {
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 1;
    master.connect(ctx.destination);
  }
  return master;
}

function tone(
  ctx: AudioContext,
  freq: number,
  start: number,
  duration: number,
  type: OscillatorType,
  amp: number,
): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(amp, start + 0.012);
  gain.gain.linearRampToValueAtTime(0.0001, start + duration);
  osc.connect(gain);
  gain.connect(bus(ctx));
  osc.start(start);
  osc.stop(start + duration + 0.02);
}
