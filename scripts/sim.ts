import { chooseMove, hardMove, rootScores, terminalScore } from '../src/ai';
import { applyMove, canUndo, createMatch, undoMatch } from '../src/match';
import { emptyBoard, legalMoves, other, winLength, winnerOf, winningMoves } from '../src/rules';
import type { Board, BoardSize, Difficulty, Mark } from '../src/types';

type Seat = { aiMark: Mark; aiFirst: boolean };

const seats: Seat[] = [
  { aiMark: 'X', aiFirst: true },
  { aiMark: 'O', aiFirst: false },
  { aiMark: 'O', aiFirst: true },
  { aiMark: 'X', aiFirst: false },
];

let failures = 0;

function check(name: string, ok: boolean, detail = ''): void {
  if (ok) {
    console.log(`ok  ${name}`);
    return;
  }
  failures += 1;
  console.error(`FAIL ${name}${detail ? ` — ${detail}` : ''}`);
}

function playGame(
  xKind: Difficulty | 'perfect' | 'random' | 'kid',
  oKind: Difficulty | 'perfect' | 'random' | 'kid',
  first: Mark,
): 'X' | 'O' | 'tie' {
  const board = emptyBoard();
  let turn: Mark = first;
  while (!winnerOf(board) && legalMoves(board).length > 0) {
    const kind = turn === 'X' ? xKind : oKind;
    const move = moveFor(board, turn, kind);
    board[move] = turn;
    turn = other(turn);
  }
  return winnerOf(board)?.mark ?? 'tie';
}

function moveFor(board: Board, mark: Mark, kind: Difficulty | 'perfect' | 'random' | 'kid'): number {
  if (kind === 'perfect') return hardMove(board, mark);
  if (kind === 'random') return pick(legalMoves(board));
  if (kind === 'kid') return kidMove(board, mark);
  return chooseMove(board, mark, kind);
}

/** A kid who usually spots a win, sometimes spots a block, otherwise grabs center or anything. */
function kidMove(board: Board, mark: Mark): number {
  const wins = winningMoves(board, mark);
  if (wins.length > 0 && Math.random() < 0.92) return pick(wins);
  const blocks = winningMoves(board, other(mark));
  if (blocks.length > 0 && Math.random() < 0.62) return pick(blocks);
  const moves = legalMoves(board);
  if (moves.includes(4) && Math.random() < 0.7) return 4;
  return pick(moves);
}

function pick<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

function tally(
  games: number,
  ai: Difficulty,
  foe: Difficulty | 'perfect' | 'random' | 'kid',
): { win: number; loss: number; tie: number } {
  const totals = { win: 0, loss: 0, tie: 0 };
  for (let i = 0; i < games; i++) {
    const seat = seats[i % seats.length];
    const foeKind = foe;
    const xKind = seat.aiMark === 'X' ? ai : foeKind;
    const oKind = seat.aiMark === 'O' ? ai : foeKind;
    const first: Mark = seat.aiFirst ? seat.aiMark : other(seat.aiMark);
    const result = playGame(xKind, oKind, first);
    if (result === 'tie') totals.tie += 1;
    else if (result === seat.aiMark) totals.win += 1;
    else totals.loss += 1;
  }
  return totals;
}

function pct(part: number, total: number): string {
  return `${Math.round((100 * part) / total)}%`;
}

function report(label: string, games: number, row: { win: number; loss: number; tie: number }): void {
  console.log(
    `    ${label}: win ${row.win} (${pct(row.win, games)})  loss ${row.loss} (${pct(row.loss, games)})  tie ${row.tie} (${pct(row.tie, games)})`,
  );
}

console.log('terminal scores');
{
  const winNow = emptyBoard();
  winNow[0] = 'X';
  winNow[1] = 'X';
  winNow[2] = 'X';
  const fast = terminalScore(winNow, 'X', 1);
  const slow = terminalScore(winNow, 'X', 4);
  check('faster win scores higher', fast !== null && slow !== null && fast > slow, `${fast} vs ${slow}`);
  const lossFast = terminalScore(winNow, 'O', 2);
  const lossSlow = terminalScore(winNow, 'O', 5);
  check('slower loss scores higher', lossFast !== null && lossSlow !== null && lossSlow > lossFast, `${lossSlow} vs ${lossFast}`);
  const drawn: Board = ['X', 'O', 'X', 'X', 'O', 'O', 'O', 'X', 'X'];
  check('full board without three in a row is a tie', winnerOf(drawn) === null && terminalScore(drawn, 'X', 9) === 0);
}

console.log('tactics');
{
  let mediumWins = 0;
  let hardWins = 0;
  let easyBlocks = 0;
  const trials = 200;
  for (let i = 0; i < trials; i++) {
    const board = emptyBoard();
    board[0] = 'X';
    board[1] = 'X';
    board[3] = 'O';
    board[4] = 'O';
    if (chooseMove(board, 'X', 'medium') === 2) mediumWins += 1;
    if (chooseMove(board, 'X', 'hard') === 2) hardWins += 1;
    const threat = emptyBoard();
    threat[0] = 'X';
    threat[1] = 'X';
    threat[3] = 'O';
    if (chooseMove(threat, 'O', 'easy') === 2) easyBlocks += 1;
  }
  check('medium always takes the immediate win', mediumWins === trials, `${mediumWins}/${trials}`);
  check('hard always takes the immediate win', hardWins === trials, `${hardWins}/${trials}`);
  check('easy blocks an obvious threat only rarely', easyBlocks < trials * 0.4, `${easyBlocks}/${trials}`);

  let mediumBlocks = 0;
  let hardBlocks = 0;
  for (let i = 0; i < trials; i++) {
    const board = emptyBoard();
    board[0] = 'X';
    board[1] = 'X';
    board[4] = 'O';
    if (chooseMove(board, 'O', 'medium') === 2) mediumBlocks += 1;
    if (chooseMove(board, 'O', 'hard') === 2) hardBlocks += 1;
  }
  check('medium always blocks', mediumBlocks === trials, `${mediumBlocks}/${trials}`);
  check('hard always blocks', hardBlocks === trials, `${hardBlocks}/${trials}`);
}

console.log('hard optimality');
{
  const ranked = rootScores(emptyBoard(), 'X');
  check('opening has 9 scored moves', ranked.length === 9);
  const best = ranked[0].score;
  check('perfect opening value is a draw', ranked.every((entry) => entry.score === best) && best === 0, `best ${best}`);

  let hardMisses = 0;
  const samples = 40;
  for (let n = 0; n < samples; n++) {
    const board = emptyBoard();
    let turn: Mark = n % 2 === 0 ? 'X' : 'O';
    let guard = 0;
    while (!winnerOf(board) && legalMoves(board).length > 0 && guard < 6) {
      const scores = rootScores(board, turn);
      const chosen = hardMove(board, turn);
      if (scores.find((entry) => entry.move === chosen)?.score !== scores[0].score) hardMisses += 1;
      board[chosen] = turn;
      turn = other(turn);
      guard += 1;
    }
  }
  check('hard only plays a maximum-score move', hardMisses === 0, `${hardMisses} misses`);
}

console.log('matches');
{
  const games = 24;
  let ties = 0;
  for (let i = 0; i < games; i++) {
    const seat = seats[i % seats.length];
    const result = playGame('perfect', 'perfect', seat.aiFirst ? 'X' : 'O');
    if (result === 'tie') ties += 1;
  }
  check('two perfect players always tie', ties === games, `${ties}/${games}`);

  const hardRandom = tally(240, 'hard', 'random');
  report('hard vs random', 240, hardRandom);
  check('hard never loses to random play', hardRandom.loss === 0, `${hardRandom.loss} losses`);

  const hardEasy = tally(80, 'hard', 'easy');
  report('hard vs easy', 80, hardEasy);
  check('hard never loses to easy', hardEasy.loss === 0, `${hardEasy.loss} losses`);

  const perfectEasy = tally(120, 'easy', 'perfect');
  const perfectWins = perfectEasy.loss;
  const easyWins = perfectEasy.win;
  report('easy vs perfect (easy is "ai")', 120, perfectEasy);
  check('perfect play usually beats easy', perfectWins >= 90, `perfect wins ${perfectWins}/120`);
  check('easy rarely beats perfect play', easyWins <= 12, `easy wins ${easyWins}/120`);

  const kidEasy = tally(160, 'easy', 'kid');
  report('easy vs kid', 160, kidEasy);
  check('a kid usually beats easy', kidEasy.loss > kidEasy.win && kidEasy.loss >= 80, `kid wins ${kidEasy.loss}/160, easy wins ${kidEasy.win}`);

  const mediumPerfect = tally(80, 'medium', 'perfect');
  report('medium vs perfect', 80, mediumPerfect);
  check('medium cannot beat perfect play', mediumPerfect.win === 0, `${mediumPerfect.win} wins`);
  check('medium is imperfect against perfect play', mediumPerfect.loss >= 12, `${mediumPerfect.loss} losses`);

  const mediumKid = tally(160, 'medium', 'kid');
  report('medium vs kid', 160, mediumKid);
  check('medium sometimes beats a kid', mediumKid.win >= 24, `${mediumKid.win} wins`);
  check('a kid can still beat or tie medium', mediumKid.loss + mediumKid.tie >= 24, `losses ${mediumKid.loss} ties ${mediumKid.tie}`);
}

console.log('board sizes');
{
  const lengths: Record<BoardSize, number> = { 3: 3, 4: 4, 5: 4, 6: 4, 7: 5, 8: 5 };
  (Object.keys(lengths) as unknown as BoardSize[]).forEach((size) => {
    const numeric = Number(size) as BoardSize;
    check(`${numeric}×${numeric} needs ${lengths[numeric]}`, winLength(numeric) === lengths[numeric]);
    const board = emptyBoard(numeric);
    check(`${numeric}×${numeric} starts empty`, board.length === numeric * numeric && winnerOf(board) === null);
    for (let i = 0; i < lengths[numeric] - 1; i++) board[i] = 'X';
    check(`${numeric}×${numeric} ignores a short row`, winnerOf(board) === null);
    board[lengths[numeric] - 1] = 'X';
    const win = winnerOf(board);
    check(
      `${numeric}×${numeric} counts the required row`,
      win?.mark === 'X' && win.line.length === lengths[numeric],
      win?.line.join(',') ?? 'none',
    );
  });

  const five = emptyBoard(5);
  five[0] = 'X';
  five[1] = 'X';
  five[2] = 'X';
  five[10] = 'O';
  check('5×5 medium takes the fourth mark', chooseMove(five.slice(), 'X', 'medium') === 3);
  check('5×5 medium blocks the fourth mark', chooseMove(five.slice(), 'O', 'medium') === 3);
  check('5×5 hard takes the fourth mark', chooseMove(five.slice(), 'X', 'hard') === 3);
  check('5×5 hard blocks the fourth mark', chooseMove(five.slice(), 'O', 'hard') === 3);
  let easyBlocks = 0;
  for (let i = 0; i < 80; i++) if (chooseMove(five.slice(), 'O', 'easy') === 3) easyBlocks += 1;
  check('5×5 easy rarely blocks', easyBlocks < 32, `${easyBlocks}/80`);

  const eight = emptyBoard(8);
  const started = Date.now();
  const opening = chooseMove(eight, 'X', 'hard');
  const elapsed = Date.now() - started;
  check('8×8 hard answers without a full search', elapsed < 250 && eight[opening] === null, `${elapsed}ms move ${opening}`);

  let wide = createMatch({ mode: 'friend', youMark: 'O', first: 'you', size: 4 });
  wide = must(applyMove(wide, 15));
  check('4×4 accepts the last cell', wide.board[15] === 'O' && wide.turn === 'opponent');
  check('4×4 rejects a cell past the board', applyMove(wide, 16).ok === false);
}

console.log('undo');
{
  let friend = createMatch({ mode: 'friend', youMark: 'X', first: 'you' });
  friend = must(applyMove(friend, 0));
  friend = must(applyMove(friend, 4));
  const undone = undoMatch(friend);
  check('friend undo removes one mark', undone?.board[4] === null && undone.board[0] === 'X' && undone.turn === 'opponent');

  let robot = createMatch({ mode: 'robot', youMark: 'X', first: 'opponent' });
  check('cannot undo before the human has played', canUndo(robot) === false);
  robot = must(applyMove(robot, 4));
  robot = must(applyMove(robot, 0));
  robot = must(applyMove(robot, 8));
  const back = undoMatch(robot);
  check(
    'robot undo returns to the human decision',
    back?.board[0] === null && back.board[8] === null && back.board[4] === 'O' && back.turn === 'you',
  );

  let won = createMatch({ mode: 'friend', youMark: 'X', first: 'you' });
  for (const index of [0, 3, 1, 4, 2]) won = must(applyMove(won, index));
  check('three across ends the match', won.result === 'you' && won.line?.join('') === '012');
  const taken = undoMatch(won);
  check('undo clears a finished game', taken?.result === null && taken.board[2] === null && taken.turn === 'you');
}

function must<T extends { ok: true; match: import('../src/match').Match } | { ok: false }>(
  result: T,
): import('../src/match').Match {
  if (!result.ok) throw new Error('move rejected');
  return result.match;
}

if (failures > 0) throw new Error(`${failures} simulation checks failed.`);
console.log('\nAll simulations passed.');
