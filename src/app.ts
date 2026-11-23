import { chooseMove } from './ai';
import { playButton, playLose, playPlace, playTie, playUndo, playWin, setMuted, unlockAudio } from './audio';
import { vibrate } from './haptics';
import { applyMove, canUndo, createMatch, markFor, undoMatch, type Match } from './match';
import { legalMoves, other } from './rules';
import { displayName, loadScores, loadSettings, saveScores, saveSettings } from './storage';
import type { Cell, Difficulty, FirstChoice, Mark, Mode, Result, Scores, Settings, Side } from './types';

const SVG = 'http://www.w3.org/2000/svg';

export function startApp(root: HTMLElement): void {
  const ui = build(root);
  const app = new Session(ui);
  app.mount();
}

interface Ui {
  root: HTMLElement;
  back: HTMLButtonElement;
  wordmark: HTMLElement;
  mute: HTMLButtonElement;
  settingsBtn: HTMLButtonElement;
  home: HTMLElement;
  friendScore: HTMLElement;
  robotScore: HTMLElement;
  robotBlurb: HTMLElement;
  game: HTMLElement;
  banner: HTMLElement;
  bannerKicker: HTMLElement;
  bannerText: HTMLElement;
  bannerMark: HTMLElement;
  youName: HTMLElement;
  oppName: HTMLElement;
  youMark: HTMLElement;
  oppMark: HTMLElement;
  youPlayer: HTMLElement;
  oppPlayer: HTMLElement;
  youAvatar: HTMLElement;
  oppAvatar: HTMLElement;
  tallyMain: HTMLElement;
  tallyTies: HTMLElement;
  board: HTMLElement;
  cells: HTMLButtonElement[];
  winLine: SVGLineElement;
  undo: HTMLButtonElement;
  rematch: HTMLButtonElement;
  backdrop: HTMLElement;
  sheet: HTMLElement;
  soundSwitch: HTMLButtonElement;
  hapticSwitch: HTMLButtonElement;
  markSeg: HTMLButtonElement[];
  firstSeg: HTMLButtonElement[];
  diffSeg: HTMLButtonElement[];
  friendYou: HTMLInputElement;
  friendOpp: HTMLInputElement;
  robotYou: HTMLInputElement;
  robotOpp: HTMLInputElement;
  newGame: HTMLButtonElement;
  resetScore: HTMLButtonElement;
  closeSheet: HTMLButtonElement;
  dialog: HTMLElement;
  dialogText: HTMLElement;
  dialogYes: HTMLButtonElement;
  dialogNo: HTMLButtonElement;
}

class Session {
  private settings: Settings;
  private scores: Scores;
  private match: Match | null = null;
  private scored = false;
  private thinking = false;
  private ticket = 0;
  private shown: Cell[] = Array.from({ length: 9 }, () => null);
  private lineKey = '';
  private confirmGen = 0;

  constructor(private ui: Ui) {
    this.settings = loadSettings();
    this.scores = loadScores();
    setMuted(!this.settings.sound);
  }

  mount(): void {
    const { ui } = this;
    ui.root.addEventListener('pointerdown', () => unlockAudio(), { passive: true });
    ui.back.addEventListener('click', () => void this.onBack());
    ui.mute.addEventListener('click', () => this.toggleSound());
    ui.settingsBtn.addEventListener('click', () => this.openSheet());
    ui.closeSheet.addEventListener('click', () => this.closeSheet());
    ui.backdrop.addEventListener('click', () => {
      if (!ui.dialog.hidden) return;
      this.closeSheet();
    });
    ui.home.querySelector<HTMLButtonElement>('#play-friend')!.addEventListener('click', () => this.play('friend'));
    ui.home.querySelector<HTMLButtonElement>('#play-robot')!.addEventListener('click', () => this.play('robot'));
    ui.cells.forEach((cell, index) => cell.addEventListener('click', () => this.onCell(index)));
    ui.undo.addEventListener('click', () => this.onUndo());
    ui.rematch.addEventListener('click', () => this.onRematch());
    ui.soundSwitch.addEventListener('click', () => this.toggleSound());
    ui.hapticSwitch.addEventListener('click', () => this.toggleHaptics());
    ui.markSeg.forEach((button) => button.addEventListener('click', () => this.setMark(button.dataset.mark as Mark)));
    ui.firstSeg.forEach((button) => button.addEventListener('click', () => this.setFirst(button.dataset.first as FirstChoice)));
    ui.diffSeg.forEach((button) => button.addEventListener('click', () => this.setDifficulty(button.dataset.difficulty as Difficulty)));
    this.bindName(ui.friendYou, 'friendYou');
    this.bindName(ui.friendOpp, 'friendOpp');
    this.bindName(ui.robotYou, 'robotYou');
    this.bindName(ui.robotOpp, 'robotOpp');
    ui.newGame.addEventListener('click', () => void this.onNewGame());
    ui.resetScore.addEventListener('click', () => void this.onReset());
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        if (!ui.dialog.hidden) {
          ui.dialogNo.click();
          return;
        }
        if (ui.sheet.classList.contains('open')) this.closeSheet();
      }
    });
    this.showHome();
  }

  private showHome(): void {
    this.ticket += 1;
    this.thinking = false;
    this.match = null;
    this.ui.root.dataset.screen = 'home';
    this.ui.home.hidden = false;
    this.ui.game.hidden = true;
    this.setBackVisible(false);
    this.paintChrome();
    this.paintHome();
  }

  private play(mode: Mode): void {
    unlockAudio();
    playButton();
    this.begin(mode);
  }

  private begin(mode: Mode): void {
    this.ticket += 1;
    this.thinking = false;
    this.scored = false;
    this.lineKey = '';
    this.match = createMatch({
      mode,
      youMark: this.settings.humanMark,
      first: resolveFirst(this.settings.first),
    });
    this.ui.root.dataset.screen = 'game';
    this.ui.home.hidden = true;
    this.ui.game.hidden = false;
    this.setBackVisible(true);
    this.ui.board.classList.remove('glow-x', 'glow-o', 'glow-tie', 'celebrate');
    this.paint({ force: true, handoff: true });
    this.maybeRobot();
  }

  private onCell(index: number): void {
    if (!this.match || this.locked()) return;
    if (this.match.board[index]) return;
    unlockAudio();
    this.land(index);
    if (this.match && this.match.mode === 'robot' && !this.match.result && this.match.turn === 'opponent') {
      this.maybeRobot();
    }
  }

  private land(index: number): void {
    if (!this.match) return;
    const placed = markFor(this.match, this.match.turn);
    const step = this.match.history.length;
    const mode = this.match.mode;
    const applied = applyMove(this.match, index);
    if (!applied.ok) return;
    this.match = applied.match;
    const result = this.match.result;
    if (result) {
      this.commitScore(result);
      window.setTimeout(() => this.playOutcome(result, mode), 80);
      vibrate(result === 'tie' ? [10, 36, 12] : [16, 28, 20, 28, 36], this.settings.haptics);
      this.paint({ animateIndex: index, handoff: true, freshGlow: true });
    } else {
      playPlace(placed, step);
      vibrate(12, this.settings.haptics);
      this.paint({ animateIndex: index, handoff: true });
    }
  }

  private maybeRobot(): void {
    const ticket = ++this.ticket;
    if (!this.match || this.match.mode !== 'robot' || this.match.result || this.match.turn !== 'opponent') {
      this.thinking = false;
      return;
    }
    this.thinking = true;
    this.paint();
    const delay = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 40 : 240;
    window.setTimeout(() => {
      if (ticket !== this.ticket || !this.match || this.match.result || this.match.turn !== 'opponent') return;
      const mark = markFor(this.match, 'opponent');
      const moves = legalMoves(this.match.board);
      let index = moves[Math.floor(Math.random() * moves.length)];
      try {
        index = chooseMove(this.match.board, mark, this.settings.difficulty);
      } catch {
        /* A full board never reaches this timer. */
      }
      this.thinking = false;
      this.land(index);
    }, delay);
  }

  private onUndo(): void {
    if (!this.match || !canUndo(this.match)) return;
    this.ticket += 1;
    this.thinking = false;
    const previous = this.match.result;
    const next = undoMatch(this.match);
    if (!next) return;
    if (previous) this.rollbackScore(previous);
    this.match = next;
    this.lineKey = '';
    playUndo();
    vibrate(8, this.settings.haptics);
    this.ui.board.classList.remove('glow-x', 'glow-o', 'glow-tie', 'celebrate');
    this.paint({ force: true, handoff: true });
  }

  private onRematch(): void {
    if (!this.match) return;
    unlockAudio();
    playButton();
    this.begin(this.match.mode);
  }

  private async onBack(): Promise<void> {
    if (this.match && this.match.history.length > 0 && !this.match.result) {
      const leave = await this.ask('Leave this game? The score stays.', 'Leave', 'Stay');
      if (!leave) return;
    }
    playButton();
    this.showHome();
  }

  private async onNewGame(): Promise<void> {
    if (!this.match) return;
    if (this.match.history.length > 0 && !this.match.result) {
      const ok = await this.ask('Start a new game? The score stays.', 'New game', 'Cancel');
      if (!ok) return;
    }
    playButton();
    const mode = this.match.mode;
    this.closeSheet();
    this.begin(mode);
  }

  private async onReset(): Promise<void> {
    const ok = await this.ask('Reset the friend score and the robot score?', 'Reset', 'Cancel');
    if (!ok) return;
    playButton();
    this.scores = { friend: { you: 0, opp: 0, ties: 0 }, robot: { you: 0, opp: 0, ties: 0 } };
    saveScores(this.scores);
    this.paintHome();
    this.paint();
  }

  private toggleSound(): void {
    this.settings.sound = !this.settings.sound;
    saveSettings(this.settings);
    setMuted(!this.settings.sound);
    if (this.settings.sound) {
      unlockAudio();
      playButton();
    }
    this.paintMute();
  }

  private toggleHaptics(): void {
    this.settings.haptics = !this.settings.haptics;
    saveSettings(this.settings);
    playButton();
    if (this.settings.haptics) vibrate(12, true);
    this.paintSwitches();
  }

  private setMark(mark: Mark): void {
    this.settings.humanMark = mark;
    saveSettings(this.settings);
    playButton();
    this.paintSegs();
  }

  private setFirst(first: FirstChoice): void {
    this.settings.first = first;
    saveSettings(this.settings);
    playButton();
    this.paintSegs();
  }

  private setDifficulty(difficulty: Difficulty): void {
    this.settings.difficulty = difficulty;
    saveSettings(this.settings);
    playButton();
    this.paintSegs();
    this.paintHome();
    if (this.match?.mode === 'robot') this.paint();
  }

  private bindName(input: HTMLInputElement, key: 'friendYou' | 'friendOpp' | 'robotYou' | 'robotOpp'): void {
    input.addEventListener('input', () => {
      this.settings[key] = input.value.slice(0, 18);
      saveSettings(this.settings);
      this.paintHome();
      this.paint();
    });
    input.addEventListener('blur', () => {
      input.value = this.settings[key];
    });
  }

  private openSheet(): void {
    playButton();
    this.syncSheet();
    this.ui.backdrop.hidden = false;
    this.ui.sheet.classList.add('open');
    this.ui.newGame.hidden = !this.match;
    this.ui.closeSheet.focus();
  }

  private closeSheet(): void {
    this.ui.sheet.classList.remove('open');
    this.ui.backdrop.hidden = true;
  }

  private syncSheet(): void {
    const { ui, settings } = this;
    ui.friendYou.value = settings.friendYou;
    ui.friendOpp.value = settings.friendOpp;
    ui.robotYou.value = settings.robotYou;
    ui.robotOpp.value = settings.robotOpp;
    this.paintSwitches();
    this.paintSegs();
  }

  private locked(): boolean {
    if (!this.match || this.match.result) return true;
    if (this.thinking) return true;
    return this.match.mode === 'robot' && this.match.turn !== 'you';
  }

  private names(): { you: string; opp: string } {
    const mode = this.match?.mode ?? 'friend';
    if (mode === 'robot') {
      return {
        you: displayName(this.settings.robotYou, 'You'),
        opp: displayName(this.settings.robotOpp, 'Robot'),
      };
    }
    return {
      you: displayName(this.settings.friendYou, 'You'),
      opp: displayName(this.settings.friendOpp, 'Kid'),
    };
  }

  private commitScore(result: Result): void {
    if (!this.match || this.scored) return;
    const bucket = this.scores[this.match.mode];
    if (result === 'tie') bucket.ties += 1;
    else if (result === 'you') bucket.you += 1;
    else bucket.opp += 1;
    this.scored = true;
    saveScores(this.scores);
  }

  private rollbackScore(result: Result): void {
    if (!this.match || !this.scored) return;
    const bucket = this.scores[this.match.mode];
    if (result === 'tie') bucket.ties = Math.max(0, bucket.ties - 1);
    else if (result === 'you') bucket.you = Math.max(0, bucket.you - 1);
    else bucket.opp = Math.max(0, bucket.opp - 1);
    this.scored = false;
    saveScores(this.scores);
  }

  private playOutcome(result: Result, mode: Mode): void {
    if (result === 'tie') playTie();
    else if (mode === 'friend' || result === 'you') playWin();
    else playLose();
  }

  private paintHome(): void {
    this.ui.friendScore.textContent = tallyLine('friend', this.settings, this.scores);
    this.ui.robotScore.textContent = tallyLine('robot', this.settings, this.scores);
    this.ui.robotBlurb.textContent = difficultyBlurb(this.settings.difficulty);
  }

  private paintChrome(): void {
    this.paintMute();
  }

  private paintMute(): void {
    const on = this.settings.sound;
    this.ui.mute.setAttribute('aria-pressed', on ? 'true' : 'false');
    this.ui.mute.setAttribute('aria-label', on ? 'Mute sound' : 'Unmute sound');
    this.ui.mute.dataset.sound = on ? 'on' : 'off';
    this.ui.mute.replaceChildren(on ? iconSpeaker() : iconSpeakerOff());
    this.paintSwitches();
  }

  private paintSwitches(): void {
    setSwitch(this.ui.soundSwitch, this.settings.sound);
    setSwitch(this.ui.hapticSwitch, this.settings.haptics);
  }

  private paintSegs(): void {
    for (const button of this.ui.markSeg) {
      button.setAttribute('aria-pressed', button.dataset.mark === this.settings.humanMark ? 'true' : 'false');
    }
    for (const button of this.ui.firstSeg) {
      button.setAttribute('aria-pressed', button.dataset.first === this.settings.first ? 'true' : 'false');
    }
    for (const button of this.ui.diffSeg) {
      button.setAttribute('aria-pressed', button.dataset.difficulty === this.settings.difficulty ? 'true' : 'false');
    }
  }

  private paint(opts: { force?: boolean; animateIndex?: number; handoff?: boolean; freshGlow?: boolean } = {}): void {
    if (!this.match) return;
    const match = this.match;
    const names = this.names();
    const youMark = match.youMark;
    const oppMark = other(youMark);
    this.ui.youName.textContent = names.you;
    this.ui.oppName.textContent = names.opp;
    this.ui.youMark.replaceChildren(miniMark(youMark));
    this.ui.oppMark.replaceChildren(miniMark(oppMark));
    this.ui.youPlayer.setAttribute('aria-label', `${names.you} plays ${youMark}`);
    this.ui.oppPlayer.setAttribute('aria-label', `${names.opp} plays ${oppMark}`);
    this.ui.youAvatar.replaceChildren(iconPerson());
    this.ui.oppAvatar.replaceChildren(match.mode === 'robot' ? iconRobot() : iconPerson());

    const bucket = this.scores[match.mode];
    this.ui.tallyMain.textContent = `${bucket.you} : ${bucket.opp}`;
    this.ui.tallyTies.textContent = bucket.ties === 1 ? '1 tie' : `${bucket.ties} ties`;

    const status = this.status();
    this.ui.banner.dataset.status = status.code;
    this.ui.banner.classList.remove('tone-x', 'tone-o', 'tone-tie');
    this.ui.banner.classList.add(status.tone === 'x' ? 'tone-x' : status.tone === 'o' ? 'tone-o' : 'tone-tie');
    this.ui.bannerKicker.textContent = match.mode === 'friend' ? 'Pass and play' : `Robot · ${cap(this.settings.difficulty)}`;
    this.ui.bannerText.textContent = status.text;
    this.ui.bannerMark.replaceChildren(status.mark ? glyph(status.mark, false) : text(''));
    if (opts.handoff) restart(this.ui.banner, 'handoff');

    const youActive = status.active === 'you';
    const oppActive = status.active === 'opponent';
    this.ui.youPlayer.classList.toggle('active', youActive);
    this.ui.oppPlayer.classList.toggle('active', oppActive);
    this.ui.youPlayer.classList.toggle('tone-o', youMark === 'O');
    this.ui.oppPlayer.classList.toggle('tone-o', oppMark === 'O');

    const locked = this.locked();
    for (let i = 0; i < 9; i++) {
      const mark = match.board[i];
      const cell = this.ui.cells[i];
      if (opts.force || mark !== this.shown[i]) {
        cell.replaceChildren(mark ? glyph(mark, opts.animateIndex === i) : '');
        if (opts.animateIndex === i) restart(cell, 'pulse');
        this.shown[i] = mark;
      }
      cell.disabled = locked || Boolean(mark);
      cell.dataset.mark = mark ?? '';
      const row = Math.floor(i / 3) + 1;
      const col = (i % 3) + 1;
      cell.setAttribute('aria-label', mark ? `Row ${row}, column ${col}, ${mark}` : `Row ${row}, column ${col}, empty`);
    }

    this.paintWinLine(opts.freshGlow === true);
    this.ui.undo.disabled = !canUndo(match);
    this.ui.rematch.hidden = !match.result;
    this.ui.game.dataset.mode = match.mode;
    this.ui.game.dataset.difficulty = this.settings.difficulty;
    this.paintMute();
  }

  private paintWinLine(fresh: boolean): void {
    const line = this.ui.winLine;
    const match = this.match;
    if (!match?.result) {
      line.classList.remove('show', 'tone-x', 'tone-o');
      this.lineKey = '';
      this.ui.board.classList.remove('glow-x', 'glow-o', 'glow-tie', 'celebrate');
      return;
    }
    if (match.result === 'tie') {
      line.classList.remove('show', 'tone-x', 'tone-o');
      this.lineKey = '';
      if (fresh) {
        this.ui.board.classList.remove('glow-x', 'glow-o', 'glow-tie', 'celebrate');
        void this.ui.board.offsetWidth;
        this.ui.board.classList.add('glow-tie');
      }
      return;
    }
    const winLine = match.line;
    if (!winLine) return;
    const mark = match.result === 'you' ? match.youMark : other(match.youMark);
    const key = winLine.join('');
    const points = lineEnds(winLine);
    if (key !== this.lineKey) {
      line.setAttribute('x1', String(points.x1));
      line.setAttribute('y1', String(points.y1));
      line.setAttribute('x2', String(points.x2));
      line.setAttribute('y2', String(points.y2));
      this.lineKey = key;
      fresh = true;
    }
    line.classList.remove('tone-x', 'tone-o');
    line.classList.add(mark === 'X' ? 'tone-x' : 'tone-o');
    if (fresh) {
      line.classList.remove('show');
      void line.getBoundingClientRect();
      line.classList.add('show');
      const glow = mark === 'X' ? 'glow-x' : 'glow-o';
      this.ui.board.classList.remove('glow-x', 'glow-o', 'glow-tie', 'celebrate');
      void this.ui.board.offsetWidth;
      this.ui.board.classList.add(glow, 'celebrate');
    }
  }

  private status(): { text: string; mark: Mark | null; tone: 'x' | 'o' | 'tie'; active: Side | 'none'; code: string } {
    const match = this.match!;
    const names = this.names();
    if (match.result === 'tie') {
      return { text: "It's a tie", mark: null, tone: 'tie', active: 'none', code: 'tie' };
    }
    if (match.result === 'you') {
      const mark = match.youMark;
      return { text: winPhrase(names.you), mark, tone: mark === 'X' ? 'x' : 'o', active: 'you', code: 'win-you' };
    }
    if (match.result === 'opponent') {
      const mark = other(match.youMark);
      return { text: winPhrase(names.opp), mark, tone: mark === 'X' ? 'x' : 'o', active: 'opponent', code: 'win-opponent' };
    }
    const side = match.turn;
    const mark = markFor(match, side);
    const name = side === 'you' ? names.you : names.opp;
    return {
      text: turnPhrase(name),
      mark,
      tone: mark === 'X' ? 'x' : 'o',
      active: side,
      code: side === 'you' ? 'turn-you' : 'turn-opponent',
    };
  }

  private setBackVisible(on: boolean): void {
    this.ui.back.classList.toggle('is-gone', !on);
    this.ui.back.disabled = !on;
    this.ui.back.setAttribute('aria-hidden', on ? 'false' : 'true');
  }

  private ask(message: string, yes: string, no: string): Promise<boolean> {
    const gen = ++this.confirmGen;
    this.ui.dialogText.textContent = message;
    this.ui.dialogYes.textContent = yes;
    this.ui.dialogNo.textContent = no;
    this.ui.dialog.hidden = false;
    this.ui.dialogNo.focus();
    return new Promise((resolve) => {
      const finish = (value: boolean) => {
        if (gen !== this.confirmGen) return;
        this.confirmGen += 1;
        this.ui.dialog.hidden = true;
        resolve(value);
      };
      this.ui.dialogYes.onclick = () => finish(true);
      this.ui.dialogNo.onclick = () => finish(false);
    });
  }
}

function resolveFirst(choice: FirstChoice): Side {
  if (choice === 'player') return 'you';
  if (choice === 'opponent') return 'opponent';
  return Math.random() < 0.5 ? 'you' : 'opponent';
}

function turnPhrase(name: string): string {
  if (name.trim().toLowerCase() === 'you') return 'Your turn';
  return `${name}'s turn`;
}

function winPhrase(name: string): string {
  if (name.trim().toLowerCase() === 'you') return 'You win';
  return `${name} wins`;
}

function cap(value: string): string {
  return value.slice(0, 1).toUpperCase() + value.slice(1);
}

function difficultyBlurb(difficulty: Difficulty): string {
  if (difficulty === 'easy') return 'Easy · a kid can win';
  if (difficulty === 'medium') return 'Medium · either way';
  return 'Hard · plays perfect';
}

function tallyLine(mode: Mode, settings: Settings, scores: Scores): string {
  const tally = scores[mode];
  const you = displayName(mode === 'friend' ? settings.friendYou : settings.robotYou, 'You');
  const opp = displayName(mode === 'friend' ? settings.friendOpp : settings.robotOpp, mode === 'friend' ? 'Kid' : 'Robot');
  const ties = tally.ties ? ` · ${tally.ties} ${tally.ties === 1 ? 'tie' : 'ties'}` : '';
  return `${you} ${tally.you} · ${opp} ${tally.opp}${ties}`;
}

function setSwitch(button: HTMLButtonElement, on: boolean): void {
  button.setAttribute('aria-checked', on ? 'true' : 'false');
}

function restart(node: HTMLElement, className: string): void {
  node.classList.remove(className);
  void node.offsetWidth;
  node.classList.add(className);
}

function lineEnds(line: number[]): { x1: number; y1: number; x2: number; y2: number } {
  const center = (index: number) => ({ x: 50 + (index % 3) * 100, y: 50 + Math.floor(index / 3) * 100 });
  const a = center(line[0]);
  const b = center(line[2]);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const pad = 16;
  return {
    x1: a.x - (dx / len) * pad,
    y1: a.y - (dy / len) * pad,
    x2: b.x + (dx / len) * pad,
    y2: b.y + (dy / len) * pad,
  };
}

function text(value: string): Text {
  return document.createTextNode(value);
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, string> = {},
  ...kids: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (key === 'class') node.className = value;
    else node.setAttribute(key, value);
  }
  for (const kid of kids) node.append(kid);
  return node;
}

function svg(name: string, attrs: Record<string, string> = {}): SVGElement {
  const node = document.createElementNS(SVG, name);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  return node;
}

function glyph(mark: Mark, animate: boolean): SVGElement {
  const root = svg('svg', { viewBox: '0 0 100 100', class: `glyph mark-${mark === 'X' ? 'x' : 'o'}${animate ? ' draw' : ''}` });
  if (mark === 'X') {
    root.append(svg('path', { d: 'M26 26 L74 74' }), svg('path', { d: 'M74 26 L26 74' }));
  } else {
    root.append(svg('path', { d: 'M50 22 A28 28 0 1 1 49.9 22' }));
  }
  return root;
}

function miniMark(mark: Mark): SVGElement {
  const node = glyph(mark, false);
  node.setAttribute('class', `${node.getAttribute('class')} mini-mark`);
  return node;
}

function iconPerson(): SVGElement {
  const root = svg('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.8' });
  root.append(svg('circle', { cx: '12', cy: '8', r: '3' }), svg('path', { d: 'M5 19c1.4-3 3.8-4.5 7-4.5S17.6 16 19 19' }));
  return root;
}

function iconRobot(): SVGElement {
  const root = svg('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.8', 'stroke-linecap': 'round' });
  root.append(
    svg('rect', { x: '5', y: '8', width: '14', height: '10', rx: '3' }),
    svg('path', { d: 'M12 8 V4' }),
    svg('circle', { cx: '12', cy: '3.2', r: '1' }),
    svg('circle', { cx: '9', cy: '13', r: '1', fill: 'currentColor', stroke: 'none' }),
    svg('circle', { cx: '15', cy: '13', r: '1', fill: 'currentColor', stroke: 'none' }),
  );
  return root;
}

function iconClose(): SVGElement {
  const root = svg('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round' });
  root.append(svg('path', { d: 'M6 6 L18 18' }), svg('path', { d: 'M18 6 L6 18' }));
  return root;
}

function iconBack(): SVGElement {
  const root = svg('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
  root.append(svg('path', { d: 'M15 5 L8 12 L15 19' }));
  return root;
}

function iconGear(): SVGElement {
  const root = svg('svg', { viewBox: '0 0 24 24' });
  root.append(
    svg('path', {
      fill: 'currentColor',
      'fill-rule': 'evenodd',
      d: 'M10.1 2.4h3.8l.5 2.3c.6.2 1.2.5 1.7.9l2.1-1.1 2.7 2.7-1.1 2.1c.4.5.7 1.1.9 1.7l2.3.5v3.8l-2.3.5c-.2.6-.5 1.2-.9 1.7l1.1 2.1-2.7 2.7-2.1-1.1c-.5.4-1.1.7-1.7.9l-.5 2.3h-3.8l-.5-2.3a6.6 6.6 0 0 1-1.7-.9l-2.1 1.1-2.7-2.7 1.1-2.1a6.6 6.6 0 0 1-.9-1.7l-2.3-.5v-3.8l2.3-.5c.2-.6.5-1.2.9-1.7L3.1 6.2 5.8 3.5l2.1 1.1c.5-.4 1.1-.7 1.7-.9l.5-2.3zM12 15.4a3.4 3.4 0 1 0 0-6.8 3.4 3.4 0 0 0 0 6.8z',
    }),
  );
  return root;
}

function iconSpeaker(): SVGElement {
  const root = svg('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.8', 'stroke-linecap': 'round' });
  root.append(
    svg('path', { d: 'M4 10h3l4-3v10l-4-3H4z' }),
    svg('path', { d: 'M16 9.5a3.5 3.5 0 0 1 0 5' }),
    svg('path', { d: 'M18.2 7.2a6.5 6.5 0 0 1 0 9.6' }),
  );
  return root;
}

function iconSpeakerOff(): SVGElement {
  const root = iconSpeaker();
  root.append(svg('path', { d: 'M4 4 L20 20' }));
  return root;
}

function iconUndo(): SVGElement {
  const root = svg('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.8', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
  root.append(svg('path', { d: 'M8 8 H5 V5' }), svg('path', { d: 'M5.5 8.2A7 7 0 1 1 6 17' }));
  return root;
}

function field(label: string, input: HTMLInputElement): HTMLElement {
  return el('label', { class: 'field' }, el('span', {}, label), input);
}

function input(placeholder: string, id: string): HTMLInputElement {
  const node = el('input', {
    id,
    type: 'text',
    maxlength: '18',
    placeholder,
    autocomplete: 'off',
    autocapitalize: 'words',
  }) as HTMLInputElement;
  return node;
}

function segButton(label: string, attrs: Record<string, string>): HTMLButtonElement {
  return el('button', { type: 'button', ...attrs }, label);
}

function build(root: HTMLElement): Ui {
  root.className = 'app';
  root.replaceChildren();

  const sky = el('div', { class: 'sky' });
  const stars = el('div', { class: 'stars' });
  const floor = el('div', { class: 'floor' });
  const vignette = el('div', { class: 'vignette' });

  const back = el('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Back to home' }, iconBack());
  const wordmark = el('div', { class: 'wordmark' }, 'NEON TAC');
  const mute = el('button', { class: 'icon-btn cyan', id: 'mute', type: 'button', 'aria-label': 'Mute sound', 'aria-pressed': 'true' });
  const settingsBtn = el('button', { class: 'icon-btn gold', type: 'button', 'aria-label': 'Settings' }, iconGear());
  const topbar = el('header', { class: 'topbar' }, back, wordmark, el('div', { class: 'top-actions' }, mute, settingsBtn));

  const friendScore = el('div', { class: 'mode-meta', id: 'home-friend-score' });
  const robotScore = el('div', { class: 'mode-meta', id: 'home-robot-score' });
  const robotBlurb = el('div', { class: 'kicker', id: 'robot-blurb' });
  const playFriend = el(
    'button',
    { class: 'mode-card', type: 'button', id: 'play-friend' },
    el('div', { class: 'mode-icon' }, iconPerson()),
    el('div', { class: 'kicker' }, 'Two people, one phone'),
    el('div', { class: 'mode-title' }, 'Play vs friend'),
    friendScore,
  );
  const playRobot = el(
    'button',
    { class: 'mode-card robot', type: 'button', id: 'play-robot' },
    el('div', { class: 'mode-icon' }, iconRobot()),
    robotBlurb,
    el('div', { class: 'mode-title' }, 'Play vs robot'),
    robotScore,
  );
  const home = el(
    'section',
    { class: 'home', id: 'home' },
    el('div', { class: 'hero' }, el('h1', {}, 'NEON TAC'), el('p', {}, 'Pass the phone. Take a turn.')),
    playFriend,
    playRobot,
  );

  const bannerKicker = el('div', { class: 'banner-kicker' });
  const bannerText = el('div', { class: 'banner-text', id: 'banner-text' });
  const bannerMark = el('div', { class: 'banner-mark', 'aria-hidden': 'true' });
  const banner = el('div', { class: 'banner', id: 'banner', 'aria-live': 'polite' }, el('div', { class: 'banner-copy' }, bannerKicker, bannerText), bannerMark);

  const youName = el('div', { class: 'player-name', id: 'you-name' });
  const oppName = el('div', { class: 'player-name', id: 'opp-name' });
  const youMark = el('div', { class: 'player-markline', id: 'you-mark' });
  const oppMark = el('div', { class: 'player-markline', id: 'opp-mark' });
  const youAvatar = el('div', { class: 'avatar', 'aria-hidden': 'true' });
  const oppAvatar = el('div', { class: 'avatar', 'aria-hidden': 'true' });
  const youPlayer = el('div', { class: 'player', id: 'player-you' }, youAvatar, el('div', {}, youName, youMark));
  const oppPlayer = el('div', { class: 'player right', id: 'player-opp' }, oppAvatar, el('div', {}, oppName, oppMark));
  const tallyMain = el('div', { class: 'tally-main', id: 'tally' });
  const tallyTies = el('div', { class: 'tally-ties', id: 'ties' });
  const scoreboard = el('div', { class: 'scoreboard' }, youPlayer, el('div', { class: 'tally' }, tallyMain, tallyTies), oppPlayer);

  const cells: HTMLButtonElement[] = [];
  const cellsWrap = el('div', { class: 'cells' });
  for (let i = 0; i < 9; i++) {
    const cell = el('button', { class: 'cell', type: 'button', 'data-i': String(i) });
    cells.push(cell);
    cellsWrap.append(cell);
  }
  const wires = svg('svg', { class: 'wires', viewBox: '0 0 300 300', 'aria-hidden': 'true' });
  for (const attrs of [
    { x1: '100', y1: '14', x2: '100', y2: '286' },
    { x1: '200', y1: '14', x2: '200', y2: '286' },
    { x1: '14', y1: '100', x2: '286', y2: '100' },
    { x1: '14', y1: '200', x2: '286', y2: '200' },
  ]) {
    const line = svg('line', { ...attrs, class: 'grid-line' });
    wires.append(line);
  }
  const winLine = svg('line', { id: 'win-line', x1: '0', y1: '0', x2: '0', y2: '0' }) as SVGLineElement;
  wires.append(winLine);
  const mountains = svg('svg', { class: 'mountains', viewBox: '0 0 300 140', preserveAspectRatio: 'xMidYMax slice', 'aria-hidden': 'true' });
  mountains.append(
    svg('polygon', { points: '0,90 36,62 78,88 118,48 168,86 214,40 268,78 300,58 300,140 0,140', fill: '#2a1060' }),
    svg('polygon', { points: '0,112 70,78 128,104 186,70 248,100 300,76 300,140 0,140', fill: '#140828' }),
  );
  const sparks = el('div', { class: 'sparks', 'aria-hidden': 'true' });
  for (let i = 0; i < 8; i++) sparks.append(el('span', { class: 'spark' }));
  const board = el('div', { class: 'board', id: 'board' }, mountains, cellsWrap, wires, sparks);

  const undo = el(
    'button',
    { class: 'dock-btn', type: 'button', id: 'undo' },
    el('div', { class: 'undo-face' }, iconUndo()),
    el('span', {}, 'Undo'),
  );
  const rematch = el('button', { class: 'rematch', type: 'button', id: 'rematch' }, 'Rematch');
  const game = el('section', { class: 'game', id: 'game' }, banner, scoreboard, el('div', { class: 'board-wrap' }, board), el('div', { class: 'dock' }, rematch, undo));

  const shell = el('main', { class: 'shell' }, topbar, home, game);

  const soundSwitch = el('button', { class: 'switch', type: 'button', role: 'switch', 'aria-checked': 'true', 'aria-label': 'Sound' }, el('span', { class: 'knob' }));
  const hapticSwitch = el('button', { class: 'switch', type: 'button', role: 'switch', 'aria-checked': 'true', 'aria-label': 'Vibration' }, el('span', { class: 'knob' }));
  const markSeg = [segButton('X', { 'data-mark': 'X' }), segButton('O', { 'data-mark': 'O' })];
  const firstSeg = [
    segButton('You', { 'data-first': 'player' }),
    segButton('Opponent', { 'data-first': 'opponent' }),
    segButton('Random', { 'data-first': 'random' }),
  ];
  const diffSeg = [
    segButton('Easy', { 'data-difficulty': 'easy' }),
    segButton('Medium', { 'data-difficulty': 'medium' }),
    segButton('Hard', { 'data-difficulty': 'hard' }),
  ];
  const friendYou = input('You', 'name-friend-you');
  const friendOpp = input('Kid', 'name-friend-opp');
  const robotYou = input('You', 'name-robot-you');
  const robotOpp = input('Robot', 'name-robot-opp');
  const newGame = el('button', { class: 'text-btn', type: 'button', id: 'new-game' }, 'New game');
  const resetScore = el('button', { class: 'text-btn danger', type: 'button', id: 'reset-score' }, 'Reset score');
  const closeSheet = el('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Close settings' }, iconClose());
  const sheet = el(
    'aside',
    { class: 'sheet', id: 'sheet', 'aria-label': 'Settings' },
    el('div', { class: 'sheet-handle' }),
    el('div', { class: 'sheet-head' }, el('h2', {}, 'Settings'), closeSheet),
    el('div', { class: 'row' }, el('div', { class: 'row-label' }, 'Sound'), soundSwitch),
    el('div', { class: 'row' }, el('div', { class: 'row-label' }, 'Vibration'), hapticSwitch),
    el('h3', {}, 'Your mark'),
    el('div', { class: 'seg', id: 'mark-seg' }, ...markSeg),
    el('h3', {}, 'Who starts'),
    el('p', { class: 'hint' }, 'Applies the next time a game starts.'),
    el('div', { class: 'seg', id: 'first-seg' }, ...firstSeg),
    el('h3', {}, 'Robot'),
    el('p', { class: 'hint' }, 'Easy wanders. Medium fights fair. Hard does not lose.'),
    el('div', { class: 'seg', id: 'diff-seg' }, ...diffSeg),
    el('h3', {}, 'Pass and play'),
    field('Your name', friendYou),
    field('Friend’s name', friendOpp),
    el('h3', {}, 'Versus robot'),
    field('Your name', robotYou),
    field('Robot’s name', robotOpp),
    el('div', { class: 'sheet-actions' }, newGame, resetScore),
  );
  const backdrop = el('div', { class: 'backdrop', id: 'backdrop' });

  const dialogText = el('p', { id: 'dialog-text' });
  const dialogYes = el('button', { class: 'yes', type: 'button', id: 'dialog-yes' }, 'OK');
  const dialogNo = el('button', { type: 'button', id: 'dialog-no' }, 'Cancel');
  const dialog = el('div', { class: 'dialog', id: 'dialog', role: 'dialog' }, el('div', { class: 'dialog-card' }, dialogText, el('div', { class: 'dialog-actions' }, dialogNo, dialogYes)));

  root.append(sky, stars, floor, vignette, shell, backdrop, sheet, dialog);
  backdrop.hidden = true;
  dialog.hidden = true;
  game.hidden = true;

  return {
    root,
    back,
    wordmark,
    mute,
    settingsBtn,
    home,
    friendScore,
    robotScore,
    robotBlurb,
    game,
    banner,
    bannerKicker,
    bannerText,
    bannerMark,
    youName,
    oppName,
    youMark,
    oppMark,
    youPlayer,
    oppPlayer,
    youAvatar,
    oppAvatar,
    tallyMain,
    tallyTies,
    board,
    cells,
    winLine,
    undo,
    rematch,
    backdrop,
    sheet,
    soundSwitch,
    hapticSwitch,
    markSeg,
    firstSeg,
    diffSeg,
    friendYou,
    friendOpp,
    robotYou,
    robotOpp,
    newGame,
    resetScore,
    closeSheet,
    dialog,
    dialogText,
    dialogYes,
    dialogNo,
  };
}
