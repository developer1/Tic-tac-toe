export type Mark = 'X' | 'O';
export type Cell = Mark | null;
export type Board = Cell[];
export type Difficulty = 'easy' | 'medium' | 'hard';
export type FirstChoice = 'player' | 'opponent' | 'random';
export type Mode = 'friend' | 'robot';
export type Side = 'you' | 'opponent';
export type Result = Side | 'tie';

export interface Settings {
  sound: boolean;
  haptics: boolean;
  difficulty: Difficulty;
  humanMark: Mark;
  first: FirstChoice;
  friendYou: string;
  friendOpp: string;
  robotYou: string;
  robotOpp: string;
}

export interface Tally {
  you: number;
  opp: number;
  ties: number;
}

export interface Scores {
  friend: Tally;
  robot: Tally;
}
