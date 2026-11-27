import type { GameConfig } from './types';

/**
 * 밸런스 값 — PRD §3.4. 플레이테스트로 조정.
 *
 * 난이도는 "요구 타수(타/분)"로 설계한다: 생성 간격 = 평균 타수 ÷ 목표 타수.
 * 목표 타수·낙하 속도는 지수 포화 곡선이라 초반엔 빠르게 오르고 후반엔 완만해진다
 * (생성 간격을 선형으로 줄이면 요구 타수가 1/간격으로 폭증해 L10 부근에서 급격히 어려워짐).
 */
export const DEFAULT_CONFIG: GameConfig = {
  maxHp: 10,
  damagePerMiss: 1,
  countdownMs: 3000,

  // 레벨업에 필요한 단어 수: 3, 4, 5, … 최대 10 (30레벨 도달 약 6분)
  levelUpBase: 3,
  levelUpStep: 1,
  levelUpMax: 10,

  // 표시 레벨 → 난이도 레벨 대응점 (15레벨 = 기존 25, 20 = 30, 30 = 기존 40레벨(난이도 50))
  // 점 사이는 선형 보간, 마지막 점 이후는 기울기 1로 연장
  difficultyAnchors: [
    [1, 1],
    [15, 25],
    [20, 30],
    [30, 50],
  ],

  // 낙하 속도(초당 y): 12.5초 → 점근 5.3초
  baseSpeed: 0.08,
  maxSpeed: 0.19,
  speedCurveLevels: 8,
  speedJitter: 0.1,

  // 목표 요구 타수(타/분): 200 → 점근 460
  baseKpm: 200,
  maxKpm: 460,
  kpmCurveLevels: 8,
  minSpawnIntervalMs: 400,
  maxSpawnIntervalMs: 2600,

  // 오버드라이브: 위 곡선은 30레벨 무렵 평평해지므로, 30레벨부터 다시 가파르게 올려
  // 35레벨에서 사실상 불가능하게 만든다. 진행도 p = (레벨 − 30) / 5 (35레벨에서 1)
  // 요구 타수 × (1 + 0.6p), 낙하 속도 × (1 + 0.75p) → 35레벨: 약 735타/분, 낙하 3.0초
  overdriveStartLevel: 30,
  overdriveLevels: 5,
  overdriveKpmBoost: 0.6,
  overdriveSpeedBoost: 0.75,

  baseMaxLength: 4,
  maxWordsOnScreen: 30,
  freezeMs: 3000,
  effectChances: { heal: 0.05, freeze: 0.02, bomb: 0.015 },
  // 얼음: 15레벨부터 확률 0에서 시작해 5레벨에 걸쳐 최대치(20레벨)로 상승
  freezeMinLevel: 15,
  freezeRampLevels: 5,
  // 같은 효과 단어 사이 최소 간격(생성 단어 수) — 연속 등장 방지
  effectMinGapWords: 12,
  bombPointRatio: 0.5,
  comboStep: 0.05,
  comboCap: 20,
  levelMultiplierStep: 0.2,
  pointsPerKeystroke: 10,
  maxTickMs: 250,
  eventBufferSize: 30,
};

/** 0(레벨1) → 1(무한대)로 포화하는 곡선 */
const saturate = (level: number, curveLevels: number) => 1 - Math.exp(-(level - 1) / curveLevels);

/** 레벨 L에서 L+1로 가는 데 필요한 단어 수 */
export const wordsToNextLevel = (c: GameConfig, level: number) =>
  Math.min(c.levelUpMax, c.levelUpBase + c.levelUpStep * (level - 1));

/** 누적 제거 단어 수 → 레벨 */
export function levelForCleared(c: GameConfig, cleared: number): number {
  let level = 1;
  let remaining = cleared;
  while (remaining >= wordsToNextLevel(c, level)) {
    remaining -= wordsToNextLevel(c, level);
    level += 1;
  }
  return level;
}

/** 현재 레벨에서의 진행도 { done, need } (HUD 표시용) */
export function levelProgress(c: GameConfig, cleared: number) {
  let level = 1;
  let remaining = cleared;
  while (remaining >= wordsToNextLevel(c, level)) {
    remaining -= wordsToNextLevel(c, level);
    level += 1;
  }
  return { level, done: remaining, need: wordsToNextLevel(c, level) };
}

/** 표시 레벨 → 난이도 레벨 (속도·생성 간격·단어 길이에 사용). 점수 배율은 표시 레벨 기준. */
export function difficultyLevel(c: GameConfig, level: number): number {
  const pts = c.difficultyAnchors;
  if (pts.length === 0) return level;
  const first = pts[0]!;
  if (level <= first[0]) return first[1];
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1]!;
    const [x1, y1] = pts[i]!;
    if (level <= x1) return y0 + ((y1 - y0) * (level - x0)) / (x1 - x0);
  }
  const last = pts[pts.length - 1]!;
  return last[1] + (level - last[0]);
}

/** 오버드라이브 진행도: 시작 레벨 전 0, 이후 overdriveLevels마다 +1 */
export const overdrive = (c: GameConfig, level: number) =>
  Math.max(0, (level - c.overdriveStartLevel) / c.overdriveLevels);

export const speedForLevel = (c: GameConfig, level: number) =>
  (c.baseSpeed + (c.maxSpeed - c.baseSpeed) * saturate(difficultyLevel(c, level), c.speedCurveLevels)) *
  (1 + c.overdriveSpeedBoost * overdrive(c, level));

export const targetKpmForLevel = (c: GameConfig, level: number) =>
  (c.baseKpm + (c.maxKpm - c.baseKpm) * saturate(difficultyLevel(c, level), c.kpmCurveLevels)) *
  (1 + c.overdriveKpmBoost * overdrive(c, level));

/** 레벨별 효과 확률 (얼음은 freezeMinLevel부터 램프) */
export function effectChancesForLevel(c: GameConfig, level: number) {
  const ramp =
    level < c.freezeMinLevel ? 0 : Math.min(1, (level - c.freezeMinLevel + 1) / c.freezeRampLevels);
  return { ...c.effectChances, freeze: c.effectChances.freeze * ramp };
}

/** 생성 간격 = 그 레벨에 나올 단어의 평균 타수를 목표 타수로 처리하는 데 걸리는 시간 */
export const spawnIntervalForLevel = (c: GameConfig, level: number, avgKeystrokes: number) =>
  Math.min(
    c.maxSpawnIntervalMs,
    Math.max(c.minSpawnIntervalMs, (avgKeystrokes / targetKpmForLevel(c, level)) * 60000),
  );

export const maxLengthForLevel = (c: GameConfig, level: number) =>
  c.baseMaxLength + Math.floor(difficultyLevel(c, level) - 1);

export const levelMultiplier = (c: GameConfig, level: number) => 1 + (level - 1) * c.levelMultiplierStep;

export const comboMultiplier = (c: GameConfig, combo: number) => 1 + Math.min(combo, c.comboCap) * c.comboStep;
