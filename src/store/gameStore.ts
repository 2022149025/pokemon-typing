import { create } from 'zustand';
import { useShallow } from 'zustand/react/shallow';
import {
  abortGame,
  createGame,
  getResult,
  pauseGame,
  resumeGame,
  startGame,
  submitWord,
  tick,
} from '../game/engine';
import type { GameConfig, GameResult, GameState } from '../game/types';
import { sanitizeName, useLeaderboardStore, type AddEntryResult } from './leaderboardStore';

export interface GameStore {
  game: GameState;
  /** 게임오버 시 계산된 결과 + 리더보드 등록 결과 */
  lastResult: (GameResult & { record: AddEntryResult | null }) | null;

  setPlayerName: (name: string) => void;
  /** 카운트다운부터 새 게임 시작 */
  start: (opts?: { playerName?: string; seed?: number }) => void;
  /** 게임 루프에서 매 프레임 호출 */
  tick: (dtMs: number) => void;
  /** Enter 제출. 일치 단어가 있으면 true */
  submit: (text: string) => boolean;
  pause: () => void;
  resume: () => void;
  togglePause: () => void;
  /** 기록 없이 홈으로 */
  abort: () => void;
  /** 테스트/운영용: 밸런스 값 교체 (다음 게임부터) */
  configure: (config: Partial<GameConfig>) => void;
}

/** 게임오버 전이를 감지해 결과를 계산하고 리더보드에 1회 등록 */
function finalizeIfOver(prev: GameState, next: GameState): Pick<GameStore, 'lastResult'> | null {
  if (prev.phase === 'gameover' || next.phase !== 'gameover') return null;
  const result = getResult(next);
  const record = result.name ? useLeaderboardStore.getState().addEntry(result) : null;
  return { lastResult: { ...result, record } };
}

export const useGameStore = create<GameStore>()((set, get) => ({
  game: createGame(),
  lastResult: null,

  setPlayerName: (name) => set((s) => ({ game: { ...s.game, playerName: sanitizeName(name) } })),

  start: (opts = {}) => {
    const { game } = get();
    const playerName = sanitizeName(opts.playerName ?? game.playerName);
    set({ game: startGame(game, { playerName, seed: opts.seed ?? Date.now() }), lastResult: null });
  },

  tick: (dtMs) => {
    const prev = get().game;
    const next = tick(prev, dtMs);
    if (next === prev) return;
    set({ game: next, ...finalizeIfOver(prev, next) });
  },

  submit: (text) => {
    const prev = get().game;
    const { state, matched } = submitWord(prev, text);
    if (state !== prev) set({ game: state });
    return matched;
  },

  pause: () => set((s) => ({ game: pauseGame(s.game) })),
  resume: () => set((s) => ({ game: resumeGame(s.game) })),
  togglePause: () =>
    set((s) => ({ game: s.game.phase === 'paused' ? resumeGame(s.game) : pauseGame(s.game) })),

  abort: () => set((s) => ({ game: abortGame(s.game), lastResult: null })),

  configure: (config) =>
    set((s) => ({ game: { ...s.game, config: { ...s.game.config, ...config } } })),
}));

// ───────── 셀렉터 (리렌더 최소화를 위해 필요한 조각만 구독) ─────────

export const selectPhase = (s: GameStore) => s.game.phase;
export const selectWords = (s: GameStore) => s.game.words;
/** 객체를 반환하므로 반드시 useHud()(shallow 비교)로 구독할 것 */
export const selectHud = (s: GameStore) => ({
  score: s.game.score,
  level: s.game.level,
  hp: s.game.hp,
  maxHp: s.game.config.maxHp,
  combo: s.game.combo,
  frozen: s.game.freezeMs > 0,
});
export const selectCountdown = (s: GameStore) => Math.ceil(s.game.countdownMs / 1000);
export const selectEvents = (s: GameStore) => s.game.events;

export const useHud = () => useGameStore(useShallow(selectHud));
