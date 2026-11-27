import { beforeEach, describe, expect, it } from 'vitest';
import type { GameResult } from '../game/types';
import { useGameStore } from './gameStore';
import { LEADERBOARD_STORAGE_KEY, rankEntries, topEntries, useLeaderboardStore } from './leaderboardStore';

const result = (name: string, score: number): GameResult => ({
  name,
  score,
  level: 1,
  cleared: 0,
  maxCombo: 0,
  accuracy: 1,
  kpm: 0,
  durationMs: 0,
});

beforeEach(() => {
  useLeaderboardStore.getState().clear();
  useGameStore.getState().abort();
});

describe('leaderboardStore', () => {
  it('점수 내림차순, 동점이면 먼저 달성한 기록 우선', () => {
    const { addEntry } = useLeaderboardStore.getState();
    addEntry(result('A', 100), 1);
    addEntry(result('B', 300), 2);
    addEntry(result('C', 100), 0);
    expect(rankEntries(useLeaderboardStore.getState().entries, 'all').map((e) => e.name)).toEqual(['B', 'C', 'A']);
  });

  it('닉네임별 최고 기록 모드 + 순위 반환', () => {
    const { addEntry } = useLeaderboardStore.getState();
    addEntry(result('지우', 100), 1);
    addEntry(result('웅이', 200), 2);
    const r = addEntry(result(' 지우 ', 50), 3);
    expect(r.rankAll).toBe(3);
    expect(r.rankBest).toBeNull(); // 개인 최고 아님
    expect(r.entry.name).toBe('지우');
    expect(topEntries(useLeaderboardStore.getState().entries, 10, 'best').map((e) => e.score)).toEqual([200, 100]);

    const best = addEntry(result('지우', 999), 4);
    expect(best.rankAll).toBe(1);
    expect(best.rankBest).toBe(1);
  });

  it('localStorage에 저장되고 export/import 왕복', () => {
    useLeaderboardStore.getState().addEntry(result('이슬이', 77));
    expect(localStorage.getItem(LEADERBOARD_STORAGE_KEY)).toContain('이슬이');

    const json = useLeaderboardStore.getState().exportJson();
    useLeaderboardStore.getState().clear();
    expect(useLeaderboardStore.getState().importJson(json)).toBe(1);
    expect(useLeaderboardStore.getState().importJson(json)).toBe(0); // 중복 무시
  });
});

describe('gameStore', () => {
  it('게임오버 시 리더보드에 정확히 1회 기록', () => {
    const g = useGameStore.getState();
    g.start({ playerName: '로켓단', seed: 1 });
    expect(useGameStore.getState().game.phase).toBe('countdown');

    // 초고속 낙하로 빠르게 게임오버
    useGameStore.setState((s) => ({ game: { ...s.game, config: { ...s.game.config, baseSpeed: 50, maxSpeed: 50 } } }));
    for (let i = 0; i < 2000 && useGameStore.getState().game.phase !== 'gameover'; i++) g.tick(250);

    const { game, lastResult } = useGameStore.getState();
    expect(game.phase).toBe('gameover');
    expect(lastResult?.name).toBe('로켓단');
    expect(lastResult?.record?.rankAll).toBe(1);

    g.tick(250);
    g.tick(250);
    expect(useLeaderboardStore.getState().entries).toHaveLength(1);
  });

  it('abort는 기록하지 않는다', () => {
    const g = useGameStore.getState();
    g.start({ playerName: '홉' });
    g.tick(250);
    g.abort();
    expect(useGameStore.getState().game.phase).toBe('idle');
    expect(useLeaderboardStore.getState().entries).toHaveLength(0);
  });

  it('togglePause', () => {
    const g = useGameStore.getState();
    g.start({ playerName: '마리' });
    for (let i = 0; i < 13; i++) g.tick(250);
    expect(useGameStore.getState().game.phase).toBe('playing');
    g.togglePause();
    expect(useGameStore.getState().game.phase).toBe('paused');
    g.togglePause();
    expect(useGameStore.getState().game.phase).toBe('playing');
  });
});
