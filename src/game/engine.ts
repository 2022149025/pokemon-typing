/**
 * 순수 게임 엔진. 모든 함수는 (state, ...) => newState 형태이며 입력 state를 변경하지 않는다.
 * 타이머/렌더링/저장은 스토어와 UI 레이어 책임.
 */
import { WORDS } from '../data/words';
import { countKeystrokes, normalizeInput } from '../lib/hangul';
import {
  DEFAULT_CONFIG,
  comboMultiplier,
  effectChancesForLevel,
  levelForCleared,
  levelMultiplier,
  maxLengthForLevel,
  spawnIntervalForLevel,
  speedForLevel,
} from './config';
import { Rng } from './rng';
import type {
  Category,
  FallingWord,
  GameConfig,
  GameEventBody,
  GameResult,
  GameState,
  WordEffect,
  WordEntry,
} from './types';

export interface CreateGameOptions {
  playerName?: string;
  seed?: number;
  config?: Partial<GameConfig>;
}

export function createGame(opts: CreateGameOptions = {}): GameState {
  const config: GameConfig = { ...DEFAULT_CONFIG, ...opts.config };
  return {
    phase: 'idle',
    playerName: opts.playerName ?? '',
    config,
    words: [],
    nextWordId: 1,
    score: 0,
    level: 1,
    hp: config.maxHp,
    combo: 0,
    maxCombo: 0,
    stats: { cleared: 0, missed: 0, correctSubmits: 0, wrongSubmits: 0, keystrokes: 0, elapsedMs: 0 },
    countdownMs: config.countdownMs,
    spawnCooldownMs: 0,
    freezeMs: 0,
    rngState: (opts.seed ?? Date.now()) | 0,
    events: [],
    lastEffectWordId: { heal: -1e9, freeze: -1e9, bomb: -1e9 },
    eventSeq: 0,
  };
}

/** idle/gameover → countdown. 진행 상황은 초기화된다. */
export function startGame(state: GameState, opts: { playerName?: string; seed?: number } = {}): GameState {
  const fresh = createGame({
    playerName: opts.playerName ?? state.playerName,
    seed: opts.seed ?? state.rngState,
    config: state.config,
  });
  return { ...fresh, phase: 'countdown', eventSeq: state.eventSeq };
}

export function pauseGame(state: GameState): GameState {
  return state.phase === 'playing' ? { ...state, phase: 'paused' } : state;
}

export function resumeGame(state: GameState): GameState {
  return state.phase === 'paused' ? { ...state, phase: 'playing' } : state;
}

/** 기록 없이 홈으로 */
export function abortGame(state: GameState): GameState {
  return { ...createGame({ playerName: state.playerName, seed: state.rngState, config: state.config }), eventSeq: state.eventSeq };
}

export function tick(state: GameState, dtMs: number): GameState {
  if (state.phase !== 'countdown' && state.phase !== 'playing') return state;
  const dt = Math.max(0, Math.min(dtMs, state.config.maxTickMs));
  if (dt === 0) return state;

  const draft = cloneForUpdate(state);
  const emit = emitter(draft);

  if (draft.phase === 'countdown') {
    draft.countdownMs -= dt;
    if (draft.countdownMs <= 0) {
      draft.countdownMs = 0;
      draft.phase = 'playing';
      emit({ type: 'started' });
      // 시작과 동시에 첫 단어
      const rng = new Rng(draft.rngState);
      const first = spawnWord(draft, rng);
      if (first) draft.words.push(first);
      draft.rngState = rng.state;
      draft.spawnCooldownMs = spawnInterval(draft.config, draft.level);
    }
    return draft;
  }

  // playing
  draft.stats.elapsedMs += dt;
  const rng = new Rng(draft.rngState);
  const c = draft.config;

  if (draft.freezeMs > 0) {
    draft.freezeMs = Math.max(0, draft.freezeMs - dt);
  } else {
    // 이동 + 바닥 충돌
    const remaining: FallingWord[] = [];
    for (const w of draft.words) {
      const y = w.y + (w.speed * dt) / 1000;
      if (y >= 1) {
        draft.hp = Math.max(0, draft.hp - c.damagePerMiss);
        draft.combo = 0;
        draft.stats.missed += 1;
        emit({ type: 'missed', wordId: w.id, text: w.text, hp: draft.hp });
      } else {
        remaining.push({ ...w, y });
      }
    }
    draft.words = remaining;

    // 생성
    draft.spawnCooldownMs -= dt;
    while (draft.spawnCooldownMs <= 0) {
      if (draft.words.length < c.maxWordsOnScreen) {
        const w = spawnWord(draft, rng);
        if (w) draft.words.push(w);
      }
      draft.spawnCooldownMs += spawnInterval(c, draft.level);
    }
  }

  draft.rngState = rng.state;

  if (draft.hp <= 0) {
    draft.phase = 'gameover';
    emit({ type: 'gameOver' });
  }
  return draft;
}

export interface SubmitOutcome {
  state: GameState;
  matched: boolean;
}

export function submitWord(state: GameState, raw: string): SubmitOutcome {
  if (state.phase !== 'playing') return { state, matched: false };
  const input = normalizeInput(raw);
  if (!input) return { state, matched: false };

  const draft = cloneForUpdate(state);
  const emit = emitter(draft);
  const c = draft.config;

  // 같은 단어가 여럿이면 가장 아래(y 최대)
  let found: FallingWord | undefined;
  for (const w of draft.words) if (w.answer === input && (!found || w.y > found.y)) found = w;

  if (!found) {
    draft.combo = 0;
    draft.stats.wrongSubmits += 1;
    emit({ type: 'wrong', input });
    return { state: draft, matched: false };
  }
  const target = found;

  const lvMul = levelMultiplier(c, draft.level);
  const points = Math.round(target.keystrokes * c.pointsPerKeystroke * lvMul * comboMultiplier(c, draft.combo));
  draft.words = draft.words.filter((w) => w.id !== target.id);
  draft.combo += 1;
  draft.maxCombo = Math.max(draft.maxCombo, draft.combo);
  draft.score += points;
  draft.stats.cleared += 1;
  draft.stats.correctSubmits += 1;
  draft.stats.keystrokes += target.keystrokes;
  emit({ type: 'cleared', wordId: target.id, text: target.text, points, effect: target.effect, combo: draft.combo });

  switch (target.effect) {
    case 'heal':
      draft.hp = Math.min(c.maxHp, draft.hp + 1);
      break;
    case 'freeze':
      draft.freezeMs = c.freezeMs;
      break;
    case 'bomb': {
      const bombed = draft.words;
      const bombPoints = bombed.reduce(
        (sum, w) => sum + Math.round(w.keystrokes * c.pointsPerKeystroke * lvMul * c.bombPointRatio),
        0,
      );
      draft.words = [];
      draft.score += bombPoints;
      draft.stats.cleared += bombed.length;
      if (bombed.length) emit({ type: 'bombed', wordIds: bombed.map((w) => w.id), points: bombPoints });
      break;
    }
    case 'none':
      break;
  }

  const newLevel = levelForCleared(c, draft.stats.cleared);
  if (newLevel > draft.level) {
    draft.level = newLevel;
    emit({ type: 'levelUp', level: newLevel });
  }

  return { state: draft, matched: true };
}

export function getResult(state: GameState): GameResult {
  const { stats } = state;
  const attempts = stats.correctSubmits + stats.wrongSubmits;
  const minutes = stats.elapsedMs / 60000;
  return {
    name: state.playerName,
    score: state.score,
    level: state.level,
    cleared: stats.cleared,
    maxCombo: state.maxCombo,
    accuracy: attempts === 0 ? 1 : stats.correctSubmits / attempts,
    kpm: minutes > 0 ? Math.round(stats.keystrokes / minutes) : 0,
    durationMs: stats.elapsedMs,
  };
}

/** 입력 중인 문자열로 시작하는 화면 단어 id (UI 하이라이트용) */
export function matchingPrefixIds(state: GameState, partial: string): number[] {
  const p = normalizeInput(partial);
  if (!p) return [];
  return state.words.filter((w) => w.answer.startsWith(p)).map((w) => w.id);
}

// ───────────────────────── internals ─────────────────────────

interface PoolEntry extends WordEntry {
  answer: string;
  /** 정답 글자 수 (레벨별 길이 제한용) */
  length: number;
  keystrokes: number;
}

const POOL_BY_CATEGORY: Map<Category, PoolEntry[]> = (() => {
  const m = new Map<Category, PoolEntry[]>();
  for (const w of WORDS) {
    const answer = normalizeInput(w.text);
    const arr = m.get(w.category) ?? [];
    arr.push({ ...w, answer, length: [...answer].length, keystrokes: countKeystrokes(answer) });
    m.set(w.category, arr);
  }
  return m;
})();

/** 최대 글자 수 제한에서 나올 단어의 평균 타수 (카테고리 균등 추첨 기준) */
const AVG_KEYSTROKES_CACHE = new Map<number, number>();
export function averageKeystrokes(maxLen: number): number {
  let v = AVG_KEYSTROKES_CACHE.get(maxLen);
  if (v === undefined) {
    const means: number[] = [];
    for (const pool of POOL_BY_CATEGORY.values()) {
      const eligible = pool.filter((w) => w.length <= maxLen);
      if (eligible.length) means.push(eligible.reduce((s, w) => s + w.keystrokes, 0) / eligible.length);
    }
    v = means.length ? means.reduce((a, b) => a + b, 0) / means.length : 8;
    AVG_KEYSTROKES_CACHE.set(maxLen, v);
  }
  return v;
}

function spawnInterval(c: GameConfig, level: number) {
  return spawnIntervalForLevel(c, level, averageKeystrokes(maxLengthForLevel(c, level)));
}

function spawnWord(draft: GameState, rng: Rng): FallingWord | null {
  const c = draft.config;
  const maxLen = maxLengthForLevel(c, draft.level);
  const onScreen = new Set(draft.words.map((w) => w.answer));
  const eligible = (cat: Category) =>
    (POOL_BY_CATEGORY.get(cat) ?? []).filter((w) => w.length <= maxLen && !onScreen.has(w.answer));

  // 카테고리를 먼저 균등 추첨 → 카테고리별 노출 균형
  const cats = [...POOL_BY_CATEGORY.keys()];
  let entry: PoolEntry | undefined;
  while (cats.length && !entry) {
    const i = Math.floor(rng.next() * cats.length);
    const pool = eligible(cats[i]!);
    if (pool.length) entry = rng.pick(pool);
    else cats.splice(i, 1);
  }
  if (!entry) return null;

  const base = speedForLevel(c, draft.level);
  const speed = base * rng.range(1 - c.speedJitter, 1 + c.speedJitter);

  const id = draft.nextWordId++;
  const effect = rollEffect(draft, id, rng);
  if (effect !== 'none') draft.lastEffectWordId = { ...draft.lastEffectWordId, [effect]: id };

  return {
    id,
    text: entry.text,
    answer: entry.answer,
    category: entry.category,
    effect,
    x: rng.range(0.03, 0.85),
    y: 0,
    speed,
    keystrokes: entry.keystrokes,
  };
}

function rollEffect(draft: GameState, id: number, rng: Rng): WordEffect {
  const c = draft.config;
  const r = rng.next();
  const chances = effectChancesForLevel(c, draft.level);
  // 같은 효과는 최소 간격을 두고, 얼음은 화면에 얼음 단어가 있거나 얼어 있는 동안 새로 붙지 않음
  const allowed = (e: Exclude<WordEffect, 'none'>) => id - draft.lastEffectWordId[e] >= c.effectMinGapWords;
  const freezeBlocked = draft.freezeMs > 0 || draft.words.some((w) => w.effect === 'freeze');
  const heal = allowed('heal') ? chances.heal : 0;
  const freeze = allowed('freeze') && !freezeBlocked ? chances.freeze : 0;
  const bomb = allowed('bomb') ? chances.bomb : 0;
  if (r < heal) return 'heal';
  if (r < heal + freeze) return 'freeze';
  if (r < heal + freeze + bomb) return 'bomb';
  return 'none';
}

function cloneForUpdate(s: GameState): GameState {
  return { ...s, words: s.words.slice(), stats: { ...s.stats }, events: s.events.slice() };
}

function emitter(draft: GameState) {
  return (body: GameEventBody) => {
    draft.eventSeq += 1;
    draft.events.push({ ...body, seq: draft.eventSeq });
    const overflow = draft.events.length - draft.config.eventBufferSize;
    if (overflow > 0) draft.events.splice(0, overflow);
  };
}
