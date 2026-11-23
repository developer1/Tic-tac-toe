import type { Board, BoardSize, Mark } from './types';

const DIRECTIONS: readonly (readonly [number, number])[] = [
  [0, 1],
  [1, 0],
  [1, 1],
  [1, -1],
];

export function winLength(size: BoardSize): number {
  if (size === 3) return 3;
  if (size <= 6) return 4;
  return 5;
}

export function isBoardSize(value: number): value is BoardSize {
  return value === 3 || value === 4 || value === 5 || value === 6 || value === 7 || value === 8;
}

export function emptyBoard(size: BoardSize = 3): Board {
  return Array.from({ length: size * size }, () => null);
}

export function boardSizeOf(board: Board): BoardSize {
  const size = Math.sqrt(board.length);
  if (isBoardSize(size)) return size;
  throw new Error(`unsupported board length ${board.length}`);
}

export function other(mark: Mark): Mark {
  return mark === 'X' ? 'O' : 'X';
}

export function winnerOf(board: Board): { mark: Mark; line: number[] } | null {
  const size = boardSizeOf(board);
  const need = winLength(size);
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      const start = row * size + col;
      const mark = board[start];
      if (!mark) continue;
      for (const [dr, dc] of DIRECTIONS) {
        const endRow = row + dr * (need - 1);
        const endCol = col + dc * (need - 1);
        if (endRow < 0 || endCol < 0 || endRow >= size || endCol >= size) continue;
        const line = [start];
        let same = true;
        for (let step = 1; step < need; step++) {
          const index = (row + dr * step) * size + (col + dc * step);
          if (board[index] !== mark) {
            same = false;
            break;
          }
          line.push(index);
        }
        if (same) return { mark, line };
      }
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
  for (let i = 0; i < board.length; i++) {
    if (!board[i]) moves.push(i);
  }
  return moves;
}

/** Moves that complete the required line for `mark` on this turn. */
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
