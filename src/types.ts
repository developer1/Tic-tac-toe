export type Mark = 'X' | 'O';
export type Cell = Mark | null;
export type Board = Cell[];
export type BoardSize = 3 | 4 | 5 | 6 | 7 | 8;
export type Difficulty = 'easy' | 'medium' | 'hard';
export type FirstChoice = 'player' | 'opponent' | 'random';
export type Mode = 'friend' | 'robot';
export type Side = 'you' | 'opponent';
export type Result = Side | 'tie';

export interface Settings {
  sound: boolean;
  difficulty: Difficulty;
  humanMark: Mark;
  first: FirstChoice;
  size: BoardSize;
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
