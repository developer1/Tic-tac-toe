let context: AudioContext | null = null;
let master: GainNode | null = null;
let muted = false;

export function setMuted(next: boolean): void {
  muted = next;
  if (master) master.gain.value = next ? 0 : 1;
}

/**
 * Safari only keeps audio if resume() and the first nodes are started in the
 * same turn as the tap. Waiting on the resume promise, or starting a buffer
 * before resume(), leaves the context suspended and every later note silent.
 */
export function unlockAudio(): void {
  if (muted) return;
  try {
    const ctx = ensure();
    void ctx.resume().catch(() => undefined);
    const buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.start(0);
  } catch {
    /* The real notes below still try to resume and play. */
  }
}

export function playPlace(mark: 'X' | 'O', step: number): void {
  audible((ctx) => {
    const base = mark === 'X' ? 740 : 494;
    const freq = base * (1 + Math.min(step, 8) * 0.03);
    tone(ctx, freq, 0, 0.14, 'triangle', 0.62);
    tone(ctx, freq * 2, 0, 0.1, 'sine', 0.28);
  });
}

export function playWin(): void {
  audible((ctx) => {
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, index) => {
      const delay = index * 0.09;
      tone(ctx, freq, delay, 0.22, 'triangle', 0.55);
      tone(ctx, freq * 2, delay, 0.16, 'sine', 0.2);
    });
  });
}

export function playLose(): void {
  audible((ctx) => {
    [392, 311.13, 246.94].forEach((freq, index) => {
      tone(ctx, freq, index * 0.1, 0.24, 'triangle', 0.5);
    });
  });
}

export function playTie(): void {
  audible((ctx) => {
    tone(ctx, 494, 0, 0.18, 'triangle', 0.5);
    tone(ctx, 659.25, 0.1, 0.22, 'sine', 0.42);
  });
}

export function playUndo(): void {
  audible((ctx) => {
    const start = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(640, start);
    osc.frequency.exponentialRampToValueAtTime(180, start + 0.16);
    gain.gain.setValueAtTime(0.5, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.16);
    osc.connect(gain);
    gain.connect(bus(ctx));
    osc.start(start);
    osc.stop(start + 0.18);
    tone(ctx, 220, 0, 0.1, 'triangle', 0.36);
  });
}

export function playButton(): void {
  audible((ctx) => {
    tone(ctx, 880, 0, 0.09, 'triangle', 0.5);
    tone(ctx, 1320, 0, 0.07, 'sine', 0.24);
  });
}

function audible(play: (ctx: AudioContext) => void): void {
  if (muted) return;
  let ctx: AudioContext;
  try {
    ctx = ensure();
  } catch {
    return;
  }
  // Call resume, then start the notes, before this turn ends. Safari ignores
  // notes created in the resume promise.
  if (ctx.state !== 'running') void ctx.resume().catch(() => undefined);
  try {
    play(ctx);
  } catch {
    /* One bad note should not stop the move. */
  }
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
  delay: number,
  duration: number,
  type: OscillatorType,
  amp: number,
): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const start = ctx.currentTime + delay;
  const end = start + Math.max(duration, 0.04);
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  gain.gain.setValueAtTime(Math.max(amp, 0.001), start);
  gain.gain.exponentialRampToValueAtTime(0.001, end);
  osc.connect(gain);
  gain.connect(bus(ctx));
  osc.start(start);
  osc.stop(end + 0.02);
}
