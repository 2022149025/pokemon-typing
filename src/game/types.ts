export type Category = 'pokemon' | 'move' | 'ability' | 'item' | 'character' | 'place';

export type WordEffect = 'none' | 'heal' | 'freeze' | 'bomb';

export type GamePhase = 'idle' | 'countdown' | 'playing' | 'paused' | 'gameover';

export interface WordEntry {
  text: string;
  category: Category;
}

export interface FallingWord {
  id: number;
  /** 화면 표시용 (띄어쓰기 포함 정식 명칭) */
  text: string;
  /** 정답 비교용 (공백 제거·NFC) */
  answer: string;
  category: Category;
  effect: WordEffect;
  /** 왼쪽 위치, 0..1 (낙하 영역 너비 비율) */
  x: number;
  /** 세로 위치, 0(상단)..1(바닥) */
  y: number;
  /** 초당 y 증가량 */
  speed: number;
  /** 두벌식 타수 */
  keystrokes: number;
}

export interface GameStats {
  cleared: number;
  missed: number;
  correctSubmits: number;
  wrongSubmits: number;
  /** 제거한 단어들의 총 타수 */
  keystrokes: number;
  /** playing 상태로 흐른 시간 */
  elapsedMs: number;
}

export type GameEventBody =
  | { type: 'cleared'; wordId: number; text: string; points: number; effect: WordEffect; combo: number }
  | { type: 'bombed'; wordIds: number[]; points: number }
  | { type: 'missed'; wordId: number; text: string; hp: number }
  | { type: 'wrong'; input: string }
  | { type: 'levelUp'; level: number }
  | { type: 'started' }
  | { type: 'gameOver' };

/** UI 피드백(이펙트/사운드)용 이벤트. seq가 단조 증가하므로 UI는 마지막으로 본 seq 이후만 처리한다. */
export type GameEvent = GameEventBody & { seq: number };

export interface GameConfig {
  maxHp: number;
  damagePerMiss: number;
  countdownMs: number;
  /** 레벨업 필요 단어 수 = min(max, base + step × (레벨 − 1)) */
  levelUpBase: number;
  levelUpStep: number;
  levelUpMax: number;
  /** [표시 레벨, 난이도 레벨] 대응점 — 오름차순 */
  difficultyAnchors: [number, number][];
  /** 낙하 속도: base → max로 포화 (curveLevels가 클수록 완만) */
  baseSpeed: number;
  maxSpeed: number;
  speedCurveLevels: number;
  /** 단어별 속도 편차 (±비율) */
  speedJitter: number;
  /** 목표 요구 타수(타/분): base → max로 포화 */
  baseKpm: number;
  maxKpm: number;
  kpmCurveLevels: number;
  minSpawnIntervalMs: number;
  maxSpawnIntervalMs: number;
  /** 레벨 1 최대 글자 수, 레벨당 +1 */
  baseMaxLength: number;
  maxWordsOnScreen: number;
  freezeMs: number;
  effectChances: { heal: number; freeze: number; bomb: number };
  /** 이 레벨 이상에서만 얼음 단어 등장 */
  freezeMinLevel: number;
  /** 얼음 확률이 0 → 최대치로 오르는 데 걸리는 레벨 수 */
  freezeRampLevels: number;
  /** 같은 효과 단어 사이 최소 생성 간격(단어 수) */
  effectMinGapWords: number;
  /** 오버드라이브(후반 급상승) 시작 레벨 */
  overdriveStartLevel: number;
  /** 오버드라이브 진행도가 1이 되는 데 걸리는 레벨 수 */
  overdriveLevels: number;
  /** 진행도 1당 요구 타수 증가 비율 */
  overdriveKpmBoost: number;
  /** 진행도 1당 낙하 속도 증가 비율 */
  overdriveSpeedBoost: number;
  bombPointRatio: number;
  comboStep: number;
  comboCap: number;
  levelMultiplierStep: number;
  pointsPerKeystroke: number;
  /** 한 tick에 반영할 최대 dt (탭 끊김 보호) */
  maxTickMs: number;
  /** 보관할 최근 이벤트 수 */
  eventBufferSize: number;
}

export interface GameState {
  phase: GamePhase;
  playerName: string;
  config: GameConfig;
  words: FallingWord[];
  nextWordId: number;
  score: number;
  level: number;
  hp: number;
  combo: number;
  maxCombo: number;
  stats: GameStats;
  countdownMs: number;
  spawnCooldownMs: number;
  freezeMs: number;
  rngState: number;
  /** 효과별 마지막으로 붙은 단어 id (연속 등장 방지용) */
  lastEffectWordId: Record<Exclude<WordEffect, 'none'>, number>;
  events: GameEvent[];
  eventSeq: number;
}

export interface GameResult {
  name: string;
  score: number;
  level: number;
  cleared: number;
  maxCombo: number;
  /** 0..1 */
  accuracy: number;
  /** 분당 타수 */
  kpm: number;
  durationMs: number;
}
