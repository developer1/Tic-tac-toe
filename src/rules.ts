import type { Board, Mark } from './types';

export const LINES: readonly (readonly number[])[] = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

export function other(mark: Mark): Mark {
  return mark === 'X' ? 'O' : 'X';
}

export function emptyBoard(): Board {
  return [null, null, null, null, null, null, null, null, null];
}

export function winnerOf(board: Board): { mark: Mark; line: number[] } | null {
  for (const line of LINES) {
    const mark = board[line[0]];
    if (mark && mark === board[line[1]] && mark === board[line[2]]) {
      return { mark, line: [line[0], line[1], line[2]] };
    }
  }
  return null;
}

export function isFull(board: Board): boolean {
  for (const cell of board) {
    if (!cell) return false;
  }
  return true;
}

export function legalMoves(board: Board): number[] {
  const moves: number[] = [];
  for (let i = 0; i < 9; i++) {
    if (!board[i]) moves.push(i);
  }
  return moves;
}

/** Moves that complete three-in-a-row for `mark` on this turn. */
export function winningMoves(board: Board, mark: Mark): number[] {
  const found: number[] = [];
  for (const index of legalMoves(board)) {
    board[index] = mark;
    const win = winnerOf(board)?.mark === mark;
    board[index] = null;
    if (win) found.push(index);
  }
  return found;
}
