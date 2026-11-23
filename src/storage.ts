import type { Difficulty, FirstChoice, Mark, Scores, Settings, Tally } from './types';

const SETTINGS_KEY = 'neon-tac.settings.v1';
const SCORES_KEY = 'neon-tac.scores.v1';

export const DEFAULT_SETTINGS: Settings = {
  sound: true,
  haptics: true,
  difficulty: 'easy',
  humanMark: 'X',
  first: 'player',
  friendYou: 'You',
  friendOpp: 'Kid',
  robotYou: 'You',
  robotOpp: 'Robot',
};

export const DEFAULT_SCORES: Scores = {
  friend: { you: 0, opp: 0, ties: 0 },
  robot: { you: 0, opp: 0, ties: 0 },
};

export function loadSettings(): Settings {
  const raw = read(SETTINGS_KEY);
  if (!raw) return { ...DEFAULT_SETTINGS };
  try {
    const parsed = JSON.parse(raw) as Partial<Settings>;
    return {
      sound: bool(parsed.sound, DEFAULT_SETTINGS.sound),
      haptics: bool(parsed.haptics, DEFAULT_SETTINGS.haptics),
      difficulty: difficulty(parsed.difficulty),
      humanMark: mark(parsed.humanMark),
      first: first(parsed.first),
      friendYou: name(parsed.friendYou, DEFAULT_SETTINGS.friendYou),
      friendOpp: name(parsed.friendOpp, DEFAULT_SETTINGS.friendOpp),
      robotYou: name(parsed.robotYou, DEFAULT_SETTINGS.robotYou),
      robotOpp: name(parsed.robotOpp, DEFAULT_SETTINGS.robotOpp),
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: Settings): void {
  write(SETTINGS_KEY, JSON.stringify(settings));
}

export function loadScores(): Scores {
  const raw = read(SCORES_KEY);
  if (!raw) return cloneScores(DEFAULT_SCORES);
  try {
    const parsed = JSON.parse(raw) as Partial<Scores>;
    return {
      friend: tally(parsed.friend),
      robot: tally(parsed.robot),
    };
  } catch {
    return cloneScores(DEFAULT_SCORES);
  }
}

export function saveScores(scores: Scores): void {
  write(SCORES_KEY, JSON.stringify(scores));
}

export function displayName(value: string, fallback: string): string {
  const clean = value.replace(/\s+/g, ' ').trim();
  return clean.length > 0 ? clean.slice(0, 18) : fallback;
}

function cloneScores(scores: Scores): Scores {
  return {
    friend: { ...scores.friend },
    robot: { ...scores.robot },
  };
}

function tally(value: Partial<Tally> | undefined): Tally {
  return {
    you: count(value?.you),
    opp: count(value?.opp),
    ties: count(value?.ties),
  };
}

function count(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

function bool(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function difficulty(value: unknown): Difficulty {
  return value === 'easy' || value === 'medium' || value === 'hard' ? value : DEFAULT_SETTINGS.difficulty;
}

function mark(value: unknown): Mark {
  return value === 'O' ? 'O' : 'X';
}

function first(value: unknown): FirstChoice {
  return value === 'opponent' || value === 'random' || value === 'player' ? value : 'player';
}

function name(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  return value.replace(/\s+/g, ' ').trim().slice(0, 18);
}

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* Private mode and full storage still leave the in-memory session playable. */
  }
}
