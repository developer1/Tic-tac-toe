import { isFull, legalMoves, other, winLength, winnerOf, winningMoves } from './rules';
import type { Board, BoardSize, Difficulty, Mark } from './types';

/**
 * Easy: almost all random. About 1 in 8 threats gets an intentional block.
 * It does not look for its own wins, so a kid who notices them usually wins.
 */
const EASY_BLOCK_CHANCE = 0.12;

/**
 * Medium: always takes a win and always blocks a one-move loss.
 * Everything else is a soft preference for center, then corners —
 * with a chunk of plain random moves so a real game can go either way.
 */
const MEDIUM_WANDER_CHANCE = 0.34;

export function chooseMove(board: Board, mark: Mark, difficulty: Difficulty): number {
  const moves = legalMoves(board);
  if (moves.length === 0) {
    throw new Error('chooseMove called on a full board');
  }
  if (difficulty === 'easy') return easyMove(board, mark, moves);
  if (difficulty === 'medium') {
    return board.length === 9 ? mediumMove(board, mark, moves) : mediumLarge(board, mark, moves);
  }
  return hardMove(board, mark);
}

function easyMove(board: Board, mark: Mark, moves: number[]): number {
  if (Math.random() < EASY_BLOCK_CHANCE) {
    const blocks = winningMoves(board, other(mark));
    if (blocks.length > 0) return pick(blocks);
  }
  return pick(moves);
}

function mediumMove(board: Board, mark: Mark, moves: number[]): number {
  const wins = winningMoves(board, mark);
  if (wins.length > 0) return pick(wins);
  const blocks = winningMoves(board, other(mark));
  if (blocks.length > 0) return pick(blocks);
  if (Math.random() < MEDIUM_WANDER_CHANCE) return pick(moves);
  return weightedPick(moves, (index) => {
    if (index === 4) return 6;
    if (index % 2 === 0) return 3;
    return 1;
  });
}

/**
 * 3×3 is solved with minimax. Larger boards use a threat heuristic:
 * take a win, block a loss, then build and answer open lines. Full search
 * past 3×3 is too wide for a phone turn.
 */
export function hardMove(board: Board, mark: Mark): number {
  if (board.length !== 9) return hardLarge(board, mark, legalMoves(board));
  const ranked = rootScores(board, mark);
  const best = ranked[0]?.score ?? 0;
  return pick(ranked.filter((entry) => entry.score === best).map((entry) => entry.move));
}

function mediumLarge(board: Board, mark: Mark, moves: number[]): number {
  const wins = winningMoves(board, mark);
  if (wins.length > 0) return pick(wins);
  const blocks = winningMoves(board, other(mark));
  if (blocks.length > 0) return pick(blocks);
  if (Math.random() < MEDIUM_WANDER_CHANCE) return pick(moves);
  return weightedPick(moves, (index) => 1 + centerBias(board, index) + neighborBias(board, index, mark));
}

function hardLarge(board: Board, mark: Mark, moves: number[]): number {
  const wins = winningMoves(board, mark);
  if (wins.length > 0) return pick(wins);
  const blocks = winningMoves(board, other(mark));
  const pool = blocks.length > 0 ? blocks : moves;
  return bestBy(pool, (index) => placementScore(board, index, mark));
}

function placementScore(board: Board, index: number, mark: Mark): number {
  board[index] = mark;
  const mine = lineScore(board, mark);
  const theirs = lineScore(board, other(mark));
  const threats = threatsThrough(board, index, mark);
  board[index] = null;
  return mine + threats * 30_000 + centerBias(board, index) * 6 - theirs * 1.15;
}

/** Empty cells that would finish a line on the next turn, looking only through `index`. */
function threatsThrough(board: Board, index: number, mark: Mark): number {
  const size = Math.sqrt(board.length);
  const need = winLength(size as BoardSize);
  const row = Math.floor(index / size);
  const col = index % size;
  const found = new Set<number>();
  const directions: readonly (readonly [number, number])[] = [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1],
  ];
  for (const [dr, dc] of directions) {
    for (let offset = 0; offset < need; offset++) {
      const startRow = row - dr * offset;
      const startCol = col - dc * offset;
      const endRow = startRow + dr * (need - 1);
      const endCol = startCol + dc * (need - 1);
      if (startRow < 0 || startCol < 0 || endRow < 0 || endCol < 0) continue;
      if (startRow >= size || startCol >= size || endRow >= size || endCol >= size) continue;
      let own = 0;
      let empty = -1;
      let blocked = false;
      for (let step = 0; step < need; step++) {
        const at = (startRow + dr * step) * size + (startCol + dc * step);
        const cell = board[at];
        if (cell === mark) own += 1;
        else if (cell) blocked = true;
        else if (empty === -1) empty = at;
        else blocked = true;
      }
      if (!blocked && own === need - 1 && empty >= 0) found.add(empty);
    }
  }
  return found.size;
}

function lineScore(board: Board, mark: Mark): number {
  const size = Math.sqrt(board.length) as BoardSize;
  const need = winLength(size);
  let score = 0;
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      score += windowScore(board, size, need, row, col, 0, 1, mark);
      score += windowScore(board, size, need, row, col, 1, 0, mark);
      score += windowScore(board, size, need, row, col, 1, 1, mark);
      score += windowScore(board, size, need, row, col, 1, -1, mark);
    }
  }
  return score;
}

function windowScore(
  board: Board,
  size: number,
  need: number,
  row: number,
  col: number,
  dr: number,
  dc: number,
  mark: Mark,
): number {
  const endRow = row + dr * (need - 1);
  const endCol = col + dc * (need - 1);
  if (endRow < 0 || endCol < 0 || endRow >= size || endCol >= size) return 0;
  let own = 0;
  let opp = 0;
  for (let step = 0; step < need; step++) {
    const cell = board[(row + dr * step) * size + (col + dc * step)];
    if (cell === mark) own += 1;
    else if (cell) opp += 1;
  }
  if (opp > 0 || own === 0) return 0;
  if (own >= need) return 400_000;
  if (own === need - 1) return 5_000;
  if (own === need - 2) return 400;
  return 30 * own;
}

function centerBias(board: Board, index: number): number {
  const size = Math.sqrt(board.length);
  const row = Math.floor(index / size);
  const col = index % size;
  const mid = (size - 1) / 2;
  return size - Math.abs(row - mid) - Math.abs(col - mid);
}

function neighborBias(board: Board, index: number, mark: Mark): number {
  const size = Math.sqrt(board.length);
  const row = Math.floor(index / size);
  const col = index % size;
  let weight = 0;
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const nextRow = row + dr;
      const nextCol = col + dc;
      if (nextRow < 0 || nextCol < 0 || nextRow >= size || nextCol >= size) continue;
      const cell = board[nextRow * size + nextCol];
      if (cell === mark) weight += 2;
      else if (cell) weight += 1;
    }
  }
  return weight;
}

function bestBy(moves: number[], score: (index: number) => number): number {
  let best = -Infinity;
  const tied: number[] = [];
  for (const move of moves) {
    const value = score(move);
    if (value > best) {
      best = value;
      tied.length = 0;
      tied.push(move);
    } else if (value === best) {
      tied.push(move);
    }
  }
  return pick(tied);
}

export function rootScores(board: Board, mark: Mark): { move: number; score: number }[] {
  const copy = board.slice();
  const scores = legalMoves(copy).map((move) => {
    copy[move] = mark;
    const score = minimax(copy, mark, other(mark), 1, -Infinity, Infinity);
    copy[move] = null;
    return { move, score };
  });
  scores.sort((a, b) => b.score - a.score);
  return scores;
}

function minimax(
  board: Board,
  ai: Mark,
  turn: Mark,
  depth: number,
  alpha: number,
  beta: number,
): number {
  const done = terminalScore(board, ai, depth);
  if (done !== null) return done;

  if (turn === ai) {
    let best = -Infinity;
    for (const move of legalMoves(board)) {
      board[move] = turn;
      const score = minimax(board, ai, other(turn), depth + 1, alpha, beta);
      board[move] = null;
      if (score > best) best = score;
      if (best > alpha) alpha = best;
      if (alpha >= beta) break;
    }
    return best;
  }

  let best = Infinity;
  for (const move of legalMoves(board)) {
    board[move] = turn;
    const score = minimax(board, ai, other(turn), depth + 1, alpha, beta);
    board[move] = null;
    if (score < best) best = score;
    if (best < beta) beta = best;
    if (alpha >= beta) break;
  }
  return best;
}

function weightedPick(moves: number[], weight: (index: number) => number): number {
  let total = 0;
  const weights = moves.map((move) => {
    const value = weight(move);
    total += value;
    return value;
  });
  let roll = Math.random() * total;
  for (let i = 0; i < moves.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return moves[i];
  }
  return moves[moves.length - 1];
}

function pick<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

export function terminalScore(board: Board, ai: Mark, depth: number): number | null {
  const win = winnerOf(board);
  if (win?.mark === ai) return 10 - depth;
  if (win) return depth - 10;
  if (isFull(board)) return 0;
  return null;
}
