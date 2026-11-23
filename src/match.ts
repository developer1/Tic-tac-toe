import { emptyBoard, isFull, other, winnerOf } from './rules';
import type { Board, BoardSize, Mark, Mode, Result, Side } from './types';

export interface MoveRecord {
  index: number;
  side: Side;
}

export interface Match {
  mode: Mode;
  youMark: Mark;
  size: BoardSize;
  board: Board;
  turn: Side;
  history: MoveRecord[];
  result: Result | null;
  line: number[] | null;
}

export function createMatch(opts: { mode: Mode; youMark: Mark; first: Side; size?: BoardSize }): Match {
  const size = opts.size ?? 3;
  return {
    mode: opts.mode,
    youMark: opts.youMark,
    size,
    board: emptyBoard(size),
    turn: opts.first,
    history: [],
    result: null,
    line: null,
  };
}

export function markFor(match: Match, side: Side): Mark {
  return side === 'you' ? match.youMark : other(match.youMark);
}

export function canUndo(match: Match): boolean {
  if (match.mode === 'friend') return match.history.length > 0;
  return match.history.some((move) => move.side === 'you');
}

export function applyMove(match: Match, index: number): { ok: true; match: Match } | { ok: false } {
  if (match.result) return { ok: false };
  if (index < 0 || index >= match.board.length || match.board[index]) return { ok: false };

  const next = cloneMatch(match);
  const side = next.turn;
  next.board[index] = markFor(next, side);
  next.history = next.history.concat({ index, side });

  const win = winnerOf(next.board);
  if (win) {
    next.result = win.mark === next.youMark ? 'you' : 'opponent';
    next.line = win.line;
    return { ok: true, match: next };
  }
  if (isFull(next.board)) {
    next.result = 'tie';
    next.line = null;
    return { ok: true, match: next };
  }
  next.turn = side === 'you' ? 'opponent' : 'you';
  return { ok: true, match: next };
}

/**
 * Friend games take back one mark.
 * Robot games rewind to the previous human decision: the robot's reply
 * (if it already played) and the human mark under it.
 */
export function undoMatch(match: Match): Match | null {
  if (!canUndo(match)) return null;
  const next = cloneMatch(match);
  next.result = null;
  next.line = null;

  if (next.mode === 'robot' && next.history[next.history.length - 1]?.side === 'opponent') {
    const reply = next.history.pop();
    if (reply) next.board[reply.index] = null;
  }

  const last = next.history.pop();
  if (!last) return null;
  next.board[last.index] = null;
  next.turn = last.side;
  return next;
}

function cloneMatch(match: Match): Match {
  return {
    mode: match.mode,
    youMark: match.youMark,
    size: match.size,
    board: match.board.slice(),
    turn: match.turn,
    history: match.history.slice(),
    result: match.result,
    line: match.line ? match.line.slice() : null,
  };
}
