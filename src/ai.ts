import { isFull, legalMoves, other, winnerOf, winningMoves } from './rules';
import type { Board, Difficulty, Mark } from './types';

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
  if (difficulty === 'medium') return mediumMove(board, mark, moves);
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

/** Perfect minimax. Equal outcomes pick at random; scores prefer fast wins and slow losses. */
export function hardMove(board: Board, mark: Mark): number {
  const ranked = rootScores(board, mark);
  const best = ranked[0]?.score ?? 0;
  return pick(ranked.filter((entry) => entry.score === best).map((entry) => entry.move));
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
