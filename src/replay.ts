import { boardFull, createBoard, place, winnerAt, type Move } from './engine';

export type GameMode = 'ai' | 'local';
export interface Replay { mode: GameMode; moves: Move[] }

export function parseReplay(raw: string | null): Replay | null {
  try {
    const data = JSON.parse(raw || 'null');
    if (!data || !['ai', 'local'].includes(data.mode) || !Array.isArray(data.moves) || data.moves.length === 0 || data.moves.length > 225) return null;
    const board = createBoard();
    let ended = false;
    for (const [index, move] of data.moves.entries()) {
      if (ended || !move || !Number.isInteger(move.row) || !Number.isInteger(move.col) || move.player !== (index % 2 === 0 ? 1 : 2)) return null;
      if (!place(board, move.row, move.col, move.player)) return null;
      ended = winnerAt(board, move.row, move.col) !== 0 || boardFull(board);
    }
    return { mode: data.mode, moves: data.moves.map((move: Move) => ({ row: move.row, col: move.col, player: move.player })) };
  } catch { return null; }
}
