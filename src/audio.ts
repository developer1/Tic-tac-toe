let context: AudioContext | null = null;
let master: GainNode | null = null;
let muted = false;

export function setMuted(next: boolean): void {
  muted = next;
}

export function unlockAudio(): void {
  if (muted) return;
  try {
    const ctx = ensure();
    if (ctx.state === 'suspended') void ctx.resume();
  } catch {
    /* Sound is optional if a browser blocks the audio device. */
  }
}

export function playPlace(mark: 'X' | 'O', step: number): void {
  const ctx = running();
  if (!ctx) return;
  const base = mark === 'X' ? 620 : 415;
  const freq = base * (1 + Math.min(step, 8) * 0.035);
  tone(ctx, freq, ctx.currentTime, 0.09, 'triangle', 0.16);
  tone(ctx, freq * 2.01, ctx.currentTime, 0.07, 'sine', 0.045);
}

export function playWin(): void {
  const ctx = running();
  if (!ctx) return;
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((freq, index) => {
    tone(ctx, freq, ctx.currentTime + index * 0.08, 0.18, 'triangle', 0.14);
    tone(ctx, freq * 2, ctx.currentTime + index * 0.08, 0.12, 'sine', 0.03);
  });
}

export function playLose(): void {
  const ctx = running();
  if (!ctx) return;
  [392, 311.13, 246.94].forEach((freq, index) => {
    tone(ctx, freq, ctx.currentTime + index * 0.09, 0.2, 'sine', 0.1);
  });
}

export function playTie(): void {
  const ctx = running();
  if (!ctx) return;
  tone(ctx, 440, ctx.currentTime, 0.14, 'triangle', 0.1);
  tone(ctx, 554.37, ctx.currentTime + 0.1, 0.18, 'sine', 0.08);
}

export function playUndo(): void {
  const ctx = running();
  if (!ctx) return;
  const start = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(520, start);
  osc.frequency.exponentialRampToValueAtTime(140, start + 0.12);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(0.08, start + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.13);
  osc.connect(gain);
  gain.connect(bus(ctx));
  osc.start(start);
  osc.stop(start + 0.14);
  noise(ctx, start, 0.09, 0.04);
}

export function playButton(): void {
  const ctx = running();
  if (!ctx) return;
  tone(ctx, 880, ctx.currentTime, 0.045, 'square', 0.04);
}

function running(): AudioContext | null {
  if (muted) return null;
  try {
    const ctx = ensure();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx.state === 'running' ? ctx : null;
  } catch {
    return null;
  }
}

function ensure(): AudioContext {
  if (context) return context;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  context = new Ctor();
  master = context.createGain();
  master.gain.value = 0.85;
  master.connect(context.destination);
  return context;
}

function bus(ctx: AudioContext): GainNode {
  if (!master) {
    master = ctx.createGain();
    master.gain.value = 0.85;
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
  gain.gain.exponentialRampToValueAtTime(amp, start + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(gain);
  gain.connect(bus(ctx));
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

function noise(ctx: AudioContext, start: number, duration: number, amp: number): void {
  const length = Math.floor(ctx.sampleRate * duration);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / length);
  }
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'highpass';
  filter.frequency.value = 900;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(amp, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  source.connect(filter);
  filter.connect(gain);
  gain.connect(bus(ctx));
  source.start(start);
  source.stop(start + duration);
}
