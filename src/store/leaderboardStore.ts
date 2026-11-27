import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { GameResult } from '../game/types';

export const LEADERBOARD_STORAGE_KEY = 'posenyeon-typing:leaderboard';
const MAX_ENTRIES = 500;

export interface LeaderboardEntry extends GameResult {
  id: string;
  /** epoch ms */
  playedAt: number;
}

export type RankMode = 'all' | 'best';

export interface AddEntryResult {
  entry: LeaderboardEntry;
  /** 전체 기록 기준 순위 (1부터) */
  rankAll: number;
  /** 닉네임별 최고 기록 기준 순위 — 이번 기록이 개인 최고가 아니면 null */
  rankBest: number | null;
}

interface LeaderboardState {
  entries: LeaderboardEntry[];
  addEntry: (result: GameResult, playedAt?: number) => AddEntryResult;
  removeEntry: (id: string) => void;
  clear: () => void;
  exportJson: () => string;
  importJson: (json: string) => number;
}

// ───────── 순수 셀렉터 (컴포넌트에서 useMemo와 함께 사용) ─────────

export const compareEntries = (a: LeaderboardEntry, b: LeaderboardEntry) =>
  b.score - a.score || a.playedAt - b.playedAt;

export const nameKey = (name: string) => name.trim().toLowerCase();

export function rankEntries(entries: readonly LeaderboardEntry[], mode: RankMode): LeaderboardEntry[] {
  const sorted = [...entries].sort(compareEntries);
  if (mode === 'all') return sorted;
  const seen = new Set<string>();
  return sorted.filter((e) => {
    const k = nameKey(e.name);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

export function topEntries(entries: readonly LeaderboardEntry[], n: number, mode: RankMode = 'best') {
  return rankEntries(entries, mode).slice(0, n);
}

/** 1부터 시작하는 순위, 없으면 null */
export function rankOf(entries: readonly LeaderboardEntry[], id: string, mode: RankMode): number | null {
  const i = rankEntries(entries, mode).findIndex((e) => e.id === id);
  return i < 0 ? null : i + 1;
}

export function sanitizeName(name: string): string {
  return name.normalize('NFC').trim().replace(/\s+/g, ' ').slice(0, 12);
}

const newId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

function isEntry(v: unknown): v is LeaderboardEntry {
  if (!v || typeof v !== 'object') return false;
  const e = v as Record<string, unknown>;
  return typeof e.id === 'string' && typeof e.name === 'string' && typeof e.score === 'number' && typeof e.playedAt === 'number';
}

function trim(entries: LeaderboardEntry[]): LeaderboardEntry[] {
  return entries.length <= MAX_ENTRIES ? entries : [...entries].sort(compareEntries).slice(0, MAX_ENTRIES);
}

// ───────── 스토어 ─────────

export const useLeaderboardStore = create<LeaderboardState>()(
  persist(
    (set, get) => ({
      entries: [],

      addEntry: (result, playedAt = Date.now()) => {
        const entry: LeaderboardEntry = { ...result, name: sanitizeName(result.name) || '익명', id: newId(), playedAt };
        const entries = trim([...get().entries, entry]);
        set({ entries });
        return {
          entry,
          rankAll: rankOf(entries, entry.id, 'all') ?? entries.length,
          rankBest: rankOf(entries, entry.id, 'best'),
        };
      },

      removeEntry: (id) => set({ entries: get().entries.filter((e) => e.id !== id) }),

      clear: () => set({ entries: [] }),

      exportJson: () => JSON.stringify({ version: 1, exportedAt: Date.now(), entries: get().entries }, null, 2),

      /** 기존 기록과 id 기준으로 병합. 추가된 개수 반환. */
      importJson: (json) => {
        const parsed: unknown = JSON.parse(json);
        const list = Array.isArray(parsed) ? parsed : (parsed as { entries?: unknown })?.entries;
        if (!Array.isArray(list)) throw new Error('올바른 리더보드 JSON이 아닙니다.');
        const existing = new Set(get().entries.map((e) => e.id));
        const added = list.filter(isEntry).filter((e) => !existing.has(e.id));
        set({ entries: trim([...get().entries, ...added]) });
        return added.length;
      },
    }),
    {
      name: LEADERBOARD_STORAGE_KEY,
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ entries: s.entries }),
    },
  ),
);

/**
 * 같은 PC의 다른 탭(리더보드 전광판 탭)에서 기록이 추가되면 자동 반영.
 * 반환값은 구독 해제 함수.
 */
export function subscribeLeaderboardCrossTab(): () => void {
  if (typeof window === 'undefined') return () => {};
  const onStorage = (e: StorageEvent) => {
    if (e.key === LEADERBOARD_STORAGE_KEY) void useLeaderboardStore.persist.rehydrate();
  };
  window.addEventListener('storage', onStorage);
  return () => window.removeEventListener('storage', onStorage);
}
