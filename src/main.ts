import { aiMove, boardFull, createBoard, place, winnerAt, SIZE, type Move } from './engine';
import { parseReplay, type GameMode } from './replay';
import './style.css';
import { awardGamePoints, mountPointsPanel } from './points';

type Status = 'playing' | 'playerWin' | 'aiWin' | 'draw';
type Difficulty = 'easy' | 'normal' | 'hard';

const app = document.querySelector<HTMLDivElement>('#app')!;
const RECORD_KEY = 'gomoku-record-v1';
let board = createBoard();
let history: Move[] = [];
let status: Status = 'playing';
let thinking = false;
let difficulty: Difficulty = 'normal';
let cursor = { row: 7, col: 7 };
let record = loadRecord();
let message = '';
let mode: GameMode = 'ai';
let aiTimer: ReturnType<typeof setTimeout> | undefined;
let recent = parseReplay(localStorage.getItem('gomoku-replay-v1'));
let replayStep: number | null = null;
let localRecord = loadLocalRecord();
let pointsRunId = crypto.randomUUID();

function loadLocalRecord() {
  try {
    const saved = JSON.parse(localStorage.getItem('gomoku-local-record-v1') || '{}');
    const count = (value: unknown) => Number.isSafeInteger(value) && Number(value) >= 0 ? Number(value) : 0;
    return { win: count(saved.win), lose: count(saved.lose), draw: count(saved.draw) };
  } catch { return { win: 0, lose: 0, draw: 0 }; }
}

function loadRecord() {
  try {
    const data = JSON.parse(localStorage.getItem(RECORD_KEY) || '{}');
    return { win: data.win || 0, lose: data.lose || 0, draw: data.draw || 0 };
  } catch { return { win: 0, lose: 0, draw: 0 }; }
}
function saveRecord() { localStorage.setItem(RECORD_KEY, JSON.stringify(record)); }

function cellSize(): number {
  const w = Math.max(300, Math.min(innerWidth - 40, 560));
  return Math.max(14, Math.floor((w - 32) / (SIZE - 1)));
}

function renderBoard(): string {
  const shown = replayStep === null ? history : recent!.moves.slice(0, replayStep);
  const cell = cellSize();
  const width = cell * (SIZE - 1) + 32;
  const pad = 16;
  const lines: string[] = [];
  for (let i = 0; i < SIZE; i++) {
    const p = pad + i * cell;
    lines.push(`<line x1="${pad}" y1="${p}" x2="${width - pad}" y2="${p}" class="grid"/>`);
    lines.push(`<line x1="${p}" y1="${pad}" x2="${p}" y2="${width - pad}" class="grid"/>`);
  }
  for (const [r, c] of [[3, 3], [3, 11], [7, 7], [11, 3], [11, 11]]) {
    lines.push(`<circle cx="${pad + c * cell}" cy="${pad + r * cell}" r="3.5" class="star"/>`);
  }
  const stones: string[] = [];
  for (const move of shown) {
    const x = pad + move.col * cell;
    const y = pad + move.row * cell;
    stones.push(`<circle cx="${x}" cy="${y}" r="${cell * 0.42}" class="stone s${move.player}${move === shown[shown.length - 1] ? ' last' : ''}"/>`);
  }
  const cx = pad + cursor.col * cell;
  const cy = pad + cursor.row * cell;
  return `<svg class="board" width="${width}" height="${width}" role="grid" aria-label="五子棋棋盘">
    <rect width="${width}" height="${width}" rx="10" class="board-bg"/>
    ${lines.join('')}
    ${stones.join('')}
    ${replayStep === null && status === 'playing' && board[cursor.row]?.[cursor.col] === 0 ? `<circle cx="${cx}" cy="${cy}" r="${cell * 0.42}" class="cursor"/>` : ''}
    ${shown.length === 0 ? `<text x="${width / 2}" y="${width / 2 - 24}" class="empty-hint" text-anchor="middle">黑棋先手</text><text x="${width / 2}" y="${width / 2 + 2}" class="empty-hint small" text-anchor="middle">点击落子或方向键移动后按回车</text>` : ''}
  </svg>`;
}

function statusText(): string {
  if (replayStep !== null) return `${recent!.mode === 'local' ? '双人' : '人机'}棋谱回看 · 第 ${replayStep} / ${recent!.moves.length} 手`;
  if (message) return message;
  if (mode === 'local') return status === 'playerWin' ? '黑棋连成五子，获胜！' : status === 'aiWin' ? '白棋连成五子，获胜！' : status === 'draw' ? '棋盘下满，握手言和。' : `轮到${history.length % 2 === 0 ? '黑' : '白'}棋落子。`;
  if (thinking) return '小熊正在思考…';
  if (status === 'playerWin') return '你连成五子，赢了小熊！';
  if (status === 'aiWin') return '小熊连成五子，这局让它领先。';
  if (status === 'draw') return '棋盘下满了，握手言和。';
  return '轮到你落子，黑棋先行。';
}

function bearMood(): string {
  if (thinking) return '盯紧棋盘中';
  if (status === 'playerWin') return '有点小佩服';
  if (status === 'aiWin') return '悄悄松口气';
  return '陪你慢慢下';
}

function render() {
  const scores = mode === 'ai' ? record : localRecord;
  app.innerHTML = `
    <main class="wrap">
      <header class="head">
        <div class="brand"><span class="brand-mark" aria-hidden="true">${chessIcon}</span><div><h1>五子棋</h1><small>小熊的棋局 · GOMOKU</small></div></div>
        <div class="score" aria-live="polite"><span>${mode === 'ai' ? '胜' : '黑胜'} ${scores.win}</span><span>${mode === 'ai' ? '负' : '白胜'} ${scores.lose}</span><span>和 ${scores.draw}</span></div>
      </header>
      <div class="points-anchor"></div>
      <section class="game" aria-labelledby="game-title">
        <div class="board-wrap">${renderBoard()}</div>
        <aside class="side">
          <div class="bear-card">
            <img src="./characters/classic.webp" alt="Joke Bear 陪你下棋" width="180" height="180"/>
            <p>${bearMood()}</p>
          </div>
          <div class="panel">
            <p class="status" role="status" aria-live="polite">${statusText()}</p>
            <div class="difficulty" role="group" aria-label="玩法"><button type="button" data-mode="ai" aria-pressed="${mode === 'ai'}">挑战小熊</button><button type="button" data-mode="local" aria-pressed="${mode === 'local'}">本地双人</button></div>
            <div class="difficulty" role="group" aria-label="难度" ${mode === 'local' || replayStep !== null ? 'hidden' : ''}>
              ${(['easy', 'normal', 'hard'] as Difficulty[]).map(d => `<button type="button" data-difficulty="${d}" aria-pressed="${d === difficulty}" class="${d === difficulty ? 'on' : ''}">${d === 'easy' ? '轻松' : d === 'normal' ? '均衡' : '认真'}</button>`).join('')}
            </div>
            <div class="actions">
              <button type="button" class="btn" data-action="undo" ${history.length < (mode === 'ai' ? 2 : 1) || thinking || status !== 'playing' || replayStep !== null ? 'disabled' : ''}>悔棋</button>
              <button type="button" class="btn primary" data-action="restart">重开一局</button>
            </div>
            <div class="actions">${replayStep === null ? `<button class="btn" data-action="replay" ${!recent || thinking ? 'disabled' : ''}>回看最近棋谱</button>` : `<button class="btn" data-step="0">开局</button><button class="btn" data-step="${Math.max(0, replayStep - 1)}" ${replayStep === 0 ? 'disabled' : ''}>上一手</button><button class="btn" data-step="${Math.min(recent!.moves.length, replayStep + 1)}" ${replayStep === recent!.moves.length ? 'disabled' : ''}>下一手</button><button class="btn" data-step="${recent!.moves.length}">末手</button><button class="btn" data-action="back">返回对局</button>`}</div>
            <p class="hint">方向键移动棋子预览，回车落子；点击交叉点也可以直接落子。</p>
          </div>
        </aside>
      </section>
    </main>`;
  mountPointsPanel('gomoku');
  bind();
}

function bind() {
  document.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach(button => {
    button.onclick = () => { if (button.dataset.mode !== mode && (history.length === 0 || confirm('切换玩法将重开当前棋局，是否继续？'))) { mode = button.dataset.mode as GameMode; restart(); } };
  });
  document.querySelectorAll<HTMLButtonElement>('[data-step]').forEach(button => { button.onclick = () => { replayStep = Number(button.dataset.step); render(); }; });
  const replay = document.querySelector<HTMLButtonElement>('[data-action="replay"]');
  if (replay) replay.onclick = () => { if (recent && !thinking) { replayStep = 0; render(); } };
  const back = document.querySelector<HTMLButtonElement>('[data-action="back"]');
  if (back) back.onclick = () => { replayStep = null; render(); };
  document.querySelectorAll<HTMLButtonElement>('[data-difficulty]').forEach(button => {
    button.onclick = () => { if (!thinking) { difficulty = button.dataset.difficulty as Difficulty; render(); } };
  });
  document.querySelector<HTMLButtonElement>('[data-action="restart"]')!.onclick = restart;
  const undo = document.querySelector<HTMLButtonElement>('[data-action="undo"]');
  if (undo) undo.onclick = undoMove;
}

function restart() {
  clearTimeout(aiTimer);
  replayStep = null;
  board = createBoard();
  history = [];
  status = 'playing';
  thinking = false;
  message = '';
  cursor = { row: 7, col: 7 };
  pointsRunId = crypto.randomUUID();
  render();
}

function undoMove() {
  const count = mode === 'ai' ? 2 : 1;
  if (thinking || history.length < count || status !== 'playing' || replayStep !== null) return;
  for (let i = 0; i < count; i++) {
    const move = history.pop();
    if (move) board[move.row][move.col] = 0;
  }
  status = 'playing';
  message = '';
  saveReplay();
  render();
}

function play(row: number, col: number): boolean {
  if (status !== 'playing' || thinking || replayStep !== null) return false;
  if (row < 0 || row >= SIZE || col < 0 || col >= SIZE) return false;
  if (board[row][col] !== 0) {
    message = '这里已经有棋子了，换个空位再落。';
    render();
    return false;
  }
  const player = mode === 'local' && history.length % 2 === 1 ? 2 : 1;
  place(board, row, col, player);
  history.push({ row, col, player });
  message = '';
  finishTurn();
  if (status === 'playing' && mode === 'ai') aiTurn();
  else render();
  return true;
}

function boardPointAt(clientX: number, clientY: number): { row: number; col: number } | null {
  const svg = document.querySelector<SVGSVGElement>('.board');
  if (!svg) return null;
  const rect = svg.getBoundingClientRect();
  const pad = 16;
  const col = Math.round((clientX - rect.left - pad) / cellSize());
  const row = Math.round((clientY - rect.top - pad) / cellSize());
  return { row, col };
}

// pointerdown 在 document 上委派：即使 render() 重建了 SVG（比如 AI 刚落子），
// 落子点击也不会因为 SVG 被销毁而丢失。
document.addEventListener('pointerdown', event => {
  const svg = document.querySelector<SVGSVGElement>('.board');
  if (!svg || !(event.target instanceof Element)) return;
  if (!svg.contains(event.target) && event.target !== svg) return;
  if (thinking || status !== 'playing') return;
  event.preventDefault();
  const point = boardPointAt(event.clientX, event.clientY);
  if (point) play(point.row, point.col);
});

function finishTurn() {
  saveReplay();
  const last = history[history.length - 1];
  if (!last) return;
  const win = winnerAt(board, last.row, last.col);
  const scores = mode === 'ai' ? record : localRecord;
  if (win === 1) { status = 'playerWin'; scores.win++; awardGamePoints('gomoku', pointsRunId); }
  else if (win === 2) { status = 'aiWin'; scores.lose++; }
  else if (boardFull(board)) { status = 'draw'; scores.draw++; }
  if (status !== 'playing') {
    if (mode === 'ai') saveRecord();
    else localStorage.setItem('gomoku-local-record-v1', JSON.stringify(localRecord));
  }
}

function saveReplay() {
  if (history.length === 0) return;
  recent = { mode, moves: history.map(move => ({ ...move })) };
  localStorage.setItem('gomoku-replay-v1', JSON.stringify(recent));
}

function aiTurn() {
  thinking = true;
  render();
  const delay = difficulty === 'easy' ? 420 : difficulty === 'normal' ? 320 : 240;
  aiTimer = setTimeout(() => {
    const randomness = difficulty === 'easy' ? 0.9 : difficulty === 'normal' ? 0.28 : 0.05;
    const move = aiMove(board, 2, randomness);
    if (move && place(board, move.row, move.col, 2)) {
      history.push({ row: move.row, col: move.col, player: 2 });
      cursor = { row: move.row, col: move.col };
    }
    thinking = false;
    finishTurn();
    render();
  }, delay);
}

addEventListener('keydown', event => {
  if (thinking || status !== 'playing' || replayStep !== null || event.target instanceof HTMLElement && event.target.closest('button, input, select, textarea, a')) return;
  const key = event.key;
  if (key === 'ArrowUp') { cursor.row = Math.max(0, cursor.row - 1); event.preventDefault(); }
  else if (key === 'ArrowDown') { cursor.row = Math.min(SIZE - 1, cursor.row + 1); event.preventDefault(); }
  else if (key === 'ArrowLeft') { cursor.col = Math.max(0, cursor.col - 1); event.preventDefault(); }
  else if (key === 'ArrowRight') { cursor.col = Math.min(SIZE - 1, cursor.col + 1); event.preventDefault(); }
  else if (key === 'Enter' || key === ' ') { play(cursor.row, cursor.col); event.preventDefault(); }
  else return;
  render();
});

addEventListener('resize', () => render());
const chessIcon = '<svg viewBox="0 0 1024 1024" fill="currentColor" aria-hidden="true"><circle cx="512" cy="512" r="400" fill="none" stroke="currentColor" stroke-width="90"/><circle cx="512" cy="512" r="150"/></svg>';
render();
