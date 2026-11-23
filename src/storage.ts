import type { BoardSize, Difficulty, FirstChoice, Mark, Scores, Settings, Tally } from './types';
import { isBoardSize } from './rules';

const SETTINGS_KEY = 'neon-tac.settings.v1';
const SCORES_KEY = 'neon-tac.scores.v1';

export const DEFAULT_SETTINGS: Settings = {
  sound: true,
  difficulty: 'easy',
  humanMark: 'X',
  first: 'player',
  size: 3,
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
    const settings: Settings = {
      // A stored mute must not open the next visit silent. Sound starts on;
      // the mute control can still turn it off for this visit.
      sound: true,
      difficulty: difficulty(parsed.difficulty),
      humanMark: mark(parsed.humanMark),
      first: first(parsed.first),
      size: boardSize(parsed.size),
    };
    if (parsed.sound !== true) write(SETTINGS_KEY, JSON.stringify(settings));
    return settings;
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

function difficulty(value: unknown): Difficulty {
  return value === 'easy' || value === 'medium' || value === 'hard' ? value : DEFAULT_SETTINGS.difficulty;
}

function mark(value: unknown): Mark {
  return value === 'O' ? 'O' : 'X';
}

function first(value: unknown): FirstChoice {
  return value === 'opponent' || value === 'random' || value === 'player' ? value : 'player';
}

function boardSize(value: unknown): BoardSize {
  return typeof value === 'number' && isBoardSize(value) ? value : DEFAULT_SETTINGS.size;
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
