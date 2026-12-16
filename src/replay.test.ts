import { describe, expect, it } from 'vitest';
import { parseReplay } from './replay';

describe('validated recent game replay', () => {
  const moves = [{ row: 7, col: 7, player: 1 }, { row: 7, col: 8, player: 2 }];
  it.each(['ai', 'local'])('round trips %s moves without sharing state', mode => {
    const replay = parseReplay(JSON.stringify({ mode, moves }));
    expect(replay).toEqual({ mode, moves });
    replay!.moves.pop();
    expect(moves).toHaveLength(2);
  });
  it.each([null, '{}', 'null', '{', JSON.stringify({ mode: 'ai', moves: [] }), JSON.stringify({ mode: 'ai', moves: [moves[1]] }), JSON.stringify({ mode: 'local', moves: [moves[0], { ...moves[0], player: 2 }] }), JSON.stringify({ mode: 'local', moves: [{ row: 15, col: 0, player: 1 }] })])('rejects corrupt or illegal moves: %s', raw => {
    expect(parseReplay(raw)).toBeNull();
  });
  it('rejects moves after a win but accepts the winning position', () => {
    const winning = Array.from({ length: 9 }, (_, index) => ({ row: index % 2, col: Math.floor(index / 2), player: index % 2 === 0 ? 1 : 2 }));
    expect(parseReplay(JSON.stringify({ mode: 'local', moves: winning }))).not.toBeNull();
    expect(parseReplay(JSON.stringify({ mode: 'local', moves: [...winning, { row: 8, col: 8, player: 2 }] }))).toBeNull();
  });
});
