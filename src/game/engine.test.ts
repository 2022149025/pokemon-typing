import { describe, expect, it } from 'vitest';
import { ABILITIES } from '../data/abilities';
import { CHARACTERS } from '../data/characters';
import { ITEMS } from '../data/items';
import { PLACES } from '../data/places';
import { MOVES } from '../data/moves';
import { POKEMON } from '../data/pokemon';
import { WORDS } from '../data/words';
import { countKeystrokes, normalizeInput } from '../lib/hangul';
import {
  DEFAULT_CONFIG,
  difficultyLevel,
  effectChancesForLevel,
  levelForCleared,
  speedForLevel,
  maxLengthForLevel,
  spawnIntervalForLevel,
  wordsToNextLevel,
} from './config';
import { averageKeystrokes, createGame, getResult, pauseGame, resumeGame, startGame, submitWord, tick } from './engine';
import type { FallingWord, GameState } from './types';

const NO_EFFECTS = { effectChances: { heal: 0, freeze: 0, bomb: 0 } };

function playing(overrides: Partial<GameState> = {}): GameState {
  let s = startGame(createGame({ playerName: '테스트', seed: 42, config: NO_EFFECTS }));
  s = tick(s, 250);
  while (s.phase === 'countdown') s = tick(s, 250);
  return { ...s, words: [], spawnCooldownMs: 1e9, ...overrides };
}

const word = (p: Partial<FallingWord>): FallingWord => {
  const text = p.text ?? '피카츄';
  const answer = normalizeInput(text);
  return {
    id: 999,
    text,
    answer,
    category: 'pokemon',
    effect: 'none',
    x: 0.5,
    y: 0.5,
    speed: 0.1,
    keystrokes: countKeystrokes(answer),
    ...p,
  };
};

describe('키워드 데이터', () => {
  it('수집 목록 규모와 리전폼 정식 명칭', () => {
    expect(POKEMON.length).toBeGreaterThan(1050);
    expect(POKEMON).toContain('대검귀(히스이의 모습)');
    expect(POKEMON).toContain('나시(알로라의 모습)');
    expect(POKEMON).toContain('니드런');
    expect(POKEMON).toContain('도롱충이'); // 기본 모습 표기 제거
    expect(POKEMON.some((n) => /[♀♂]/.test(n))).toBe(false);
    expect(MOVES.length).toBeGreaterThan(880);
    expect(new Set(MOVES).size).toBe(MOVES.length);
    expect(ABILITIES.length).toBeGreaterThan(300);
    expect(ITEMS.length).toBeGreaterThan(350);
    expect(ITEMS).toContain('생명의구슬');
    expect(ITEMS).toContain('불꽃의돌');
    expect(ITEMS).not.toContain('진화의돌');
    expect(CHARACTERS.length).toBeGreaterThan(300);
    expect(CHARACTERS).toEqual(expect.arrayContaining(['오박사', '난천', '단델', '네모', '로사', '로이']));
    expect(CHARACTERS).not.toContain('지우'); // 애니메이션 전용 이름은 제외
    expect(PLACES.length).toBeGreaterThan(400);
    expect(PLACES).toEqual(expect.arrayContaining(['태초마을', '흑요 들판', '테이블시티', '1번도로', '230번수로']));
    expect(PLACES.some((p) => /[·?]/.test(p))).toBe(false);
    expect(WORDS.every((w) => w.text.trim() === w.text && w.text.length > 0)).toBe(true);
  });
});

describe('countKeystrokes', () => {
  it('두벌식 타수', () => {
    expect(countKeystrokes('피카츄')).toBe(6);
    expect(countKeystrokes('꽃')).toBe(3); // ㄲ ㅗ ㅊ
    expect(countKeystrokes('괴력몬')).toBe(9); // ㄱㅗㅣ ㄹㅕㄱ ㅁㅗㄴ
    expect(countKeystrokes('닭')).toBe(4); // ㄷ ㅏ ㄹ ㄱ
    expect(countKeystrokes('10만볼트')).toBe(2 + 3 + 3 + 2);
  });
});

describe('phase 전이', () => {
  it('idle → countdown → playing', () => {
    let s = startGame(createGame({ seed: 1 }));
    expect(s.phase).toBe('countdown');
    for (let i = 0; i < 11; i++) s = tick(s, 250);
    expect(s.phase).toBe('countdown');
    s = tick(s, 250);
    expect(s.phase).toBe('playing');
    expect(s.events.at(-1)?.type).toBe('started');
  });

  it('pause 중 tick은 상태를 바꾸지 않는다', () => {
    const p = pauseGame(playing());
    expect(p.phase).toBe('paused');
    expect(tick(p, 100)).toBe(p);
    expect(resumeGame(p).phase).toBe('playing');
  });

  it('idle에서는 submit 무시', () => {
    const s = createGame();
    expect(submitWord(s, '피카츄').state).toBe(s);
  });
});

describe('낙하 & 생성', () => {
  it('playing 진입 직후 단어가 생성되고, 같은 단어는 중복 생성되지 않는다', () => {
    let s = startGame(createGame({ seed: 7 }));
    while (s.phase === 'countdown') s = tick(s, 250);
    expect(s.words.length).toBeGreaterThan(0);
    for (let i = 0; i < 200 && s.phase === 'playing'; i++) {
      s = tick(s, 100);
      const texts = s.words.map((w) => w.text);
      expect(new Set(texts).size).toBe(texts.length);
    }
  });

  it('레벨 1 단어는 4글자 이하', () => {
    let s = startGame(createGame({ seed: 3, config: { maxSpawnIntervalMs: 10, minSpawnIntervalMs: 10, maxHp: 999 } }));
    while (s.phase === 'countdown') s = tick(s, 250);
    for (let i = 0; i < 50; i++) s = tick(s, 50);
    expect(s.words.length).toBeGreaterThan(5);
    for (const w of s.words) expect([...w.text].length).toBeLessThanOrEqual(4);
  });

  it('바닥에 닿으면 HP 감소 + 콤보 리셋', () => {
    const s = tick(playing({ combo: 5, words: [word({ y: 0.99, speed: 1 })] }), 100);
    expect(s.hp).toBe(9);
    expect(s.combo).toBe(0);
    expect(s.words).toHaveLength(0);
    expect(s.stats.missed).toBe(1);
  });

  it('HP 0이면 gameover', () => {
    const s = tick(playing({ hp: 1, words: [word({ y: 0.99, speed: 1 })] }), 100);
    expect(s.phase).toBe('gameover');
    expect(s.events.at(-1)?.type).toBe('gameOver');
  });

  it('같은 seed면 같은 결과 (결정적)', () => {
    const run = () => {
      let s = startGame(createGame({ seed: 123 }));
      for (let i = 0; i < 100; i++) s = tick(s, 100);
      return s.words.map((w) => `${w.text}@${w.x.toFixed(4)}`);
    };
    expect(run()).toEqual(run());
  });
});

describe('submit', () => {
  it('맞는 단어 제거 + 점수 = 타수×10×레벨배율×콤보배율', () => {
    const { state, matched } = submitWord(playing({ words: [word({})] }), ' 피카츄 ');
    expect(matched).toBe(true);
    expect(state.words).toHaveLength(0);
    expect(state.score).toBe(60);
    expect(state.combo).toBe(1);

    const second = submitWord({ ...state, words: [word({ id: 2, text: '파이리' })] }, '파이리').state;
    // 파이리 = ㅍㅏㅇㅣㄹㅣ = 6타, 콤보1 → ×1.05
    expect(second.score).toBe(60 + 63);
  });

  it('리전폼은 띄어쓰기 유무와 관계없이 정답', () => {
    const s = playing({ words: [word({ text: '대검귀(히스이의 모습)' })] });
    expect(submitWord(s, '대검귀(히스이의모습)').matched).toBe(true);
    expect(submitWord(s, '대검귀(히스이의 모습)').matched).toBe(true);
    expect(submitWord(s, '대검귀').matched).toBe(false);
  });

  it('같은 단어가 여럿이면 가장 아래 것을 제거', () => {
    const s = playing({ words: [word({ id: 1, y: 0.2 }), word({ id: 2, y: 0.8 })] });
    expect(submitWord(s, '피카츄').state.words.map((w) => w.id)).toEqual([1]);
  });

  it('오타는 콤보 리셋, HP 유지', () => {
    const { state, matched } = submitWord(playing({ combo: 3, words: [word({})] }), '라이츄');
    expect(matched).toBe(false);
    expect(state.combo).toBe(0);
    expect(state.hp).toBe(10);
    expect(state.stats.wrongSubmits).toBe(1);
  });

  it('레벨1은 3개 제거 시 레벨업', () => {
    let s = playing({ stats: { ...playing().stats, cleared: 2 }, words: [word({})] });
    s = submitWord(s, '피카츄').state;
    expect(s.level).toBe(2);
    expect(s.events.some((e) => e.type === 'levelUp')).toBe(true);
  });
});

describe('난이도 곡선', () => {
  const c = DEFAULT_CONFIG;

  it('레벨업 필요 단어: 3, 4, 5, … 최대 10', () => {
    expect([1, 2, 3, 8, 9, 15].map((L) => wordsToNextLevel(c, L))).toEqual([3, 4, 5, 10, 10, 10]);
    expect(levelForCleared(c, 0)).toBe(1);
    expect(levelForCleared(c, 3)).toBe(2);
    expect(levelForCleared(c, 6)).toBe(2);
    expect(levelForCleared(c, 7)).toBe(3);
    expect(levelForCleared(c, 62)).toBe(10);
  });

  it('놓치지 않고 따라가면 30레벨까지 약 6분', () => {
    let ms = 0;
    for (let L = 1; L < 30; L++) {
      const k = averageKeystrokes(maxLengthForLevel(c, L));
      ms += wordsToNextLevel(c, L) * spawnIntervalForLevel(c, L, k);
    }
    expect(ms / 60000).toBeGreaterThan(5.5);
    expect(ms / 60000).toBeLessThan(6.2);
  });

  it('요구 타수는 증가하되 증가폭은 줄어든다 (L10 급증 없음)', () => {
    const kpm = (L: number) => {
      const k = averageKeystrokes(maxLengthForLevel(c, L));
      return (k / spawnIntervalForLevel(c, L, k)) * 60000;
    };
    const values = Array.from({ length: 20 }, (_, i) => kpm(i + 1));
    for (let i = 1; i < values.length; i++) expect(values[i]!).toBeGreaterThan(values[i - 1]!);
    const deltas = values.slice(1).map((v, i) => v - values[i]!);
    for (let i = 1; i < deltas.length; i++) expect(deltas[i]!).toBeLessThanOrEqual(deltas[i - 1]! + 1);
  });

  it('얼음 단어는 15레벨부터만 등장', () => {
    const spawnMany = (level: number) => {
      let s = playing({ level, spawnCooldownMs: 0 });
      s = { ...s, config: { ...s.config, effectChances: { heal: 0, freeze: 1, bomb: 0 }, maxWordsOnScreen: 999 } };
      const effects = new Set<string>();
      for (let i = 0; i < 40; i++) {
        s = tick({ ...s, words: [], spawnCooldownMs: 0, hp: 10 }, 10);
        for (const w of s.words) effects.add(w.effect);
      }
      return effects;
    };
    expect(spawnMany(14).has('freeze')).toBe(false);
    expect(spawnMany(15).has('freeze')).toBe(true);
  });

  it('얼음 확률은 15레벨에서 서서히 올라 20레벨에 최대', () => {
    const f = (L: number) => effectChancesForLevel(c, L).freeze;
    expect(f(14)).toBe(0);
    expect(f(15)).toBeCloseTo(c.effectChances.freeze / 5);
    expect(f(17)).toBeCloseTo((c.effectChances.freeze * 3) / 5);
    expect(f(19)).toBeCloseTo(c.effectChances.freeze);
    expect(f(30)).toBeCloseTo(c.effectChances.freeze);
    expect(c.effectChances).toEqual({ heal: 0.05, freeze: 0.02, bomb: 0.015 });
  });

  it('같은 효과 단어는 연달아 나오지 않고, 얼음은 한 번에 하나만', () => {
    let s = playing({ level: 25, spawnCooldownMs: 0 });
    s = { ...s, config: { ...s.config, effectChances: { heal: 0, freeze: 1, bomb: 0 }, maxWordsOnScreen: 999 } };
    const freezeIds: number[] = [];
    let maxOnScreen = 0;
    for (let i = 0; i < 300; i++) {
      s = tick({ ...s, spawnCooldownMs: 0, hp: 10, freezeMs: 0 }, 10);
      maxOnScreen = Math.max(maxOnScreen, s.words.filter((w) => w.effect === 'freeze').length);
      for (const w of s.words) if (w.effect === 'freeze' && !freezeIds.includes(w.id)) freezeIds.push(w.id);
      // 얼음 단어를 즉시 치워 다음 얼음이 가능한 상태로
      s = { ...s, words: s.words.filter((w) => w.effect !== 'freeze') };
    }
    expect(maxOnScreen).toBe(1);
    expect(freezeIds.length).toBeGreaterThan(5);
    for (let i = 1; i < freezeIds.length; i++) expect(freezeIds[i]! - freezeIds[i - 1]!).toBeGreaterThanOrEqual(c.effectMinGapWords);
  });

  it('표시 레벨 → 난이도 레벨: 15→25, 20→30, 30→50(기존 40레벨)', () => {
    expect(difficultyLevel(c, 1)).toBe(1);
    expect(difficultyLevel(c, 15)).toBe(25);
    expect(difficultyLevel(c, 20)).toBe(30);
    expect(difficultyLevel(c, 30)).toBe(50);
    expect(difficultyLevel(c, 35)).toBe(55);
    expect(difficultyLevel(c, 8)).toBeCloseTo(13); // 1~15 구간 선형 보간
    // 난이도 매핑 없는 설정과 비교: 레벨 15 속도 = 기존 레벨 25 속도
    const plain = { ...c, difficultyAnchors: [] as [number, number][] };
    expect(speedForLevel(c, 15)).toBeCloseTo(speedForLevel(plain, 25));
  });

  it('30레벨부터 급상승, 35레벨은 사실상 불가능', () => {
    const kpm = (L: number) => {
      const k = averageKeystrokes(maxLengthForLevel(c, L));
      return (k / spawnIntervalForLevel(c, L, k)) * 60000;
    };
    expect(kpm(30)).toBeLessThan(470);
    expect(kpm(35)).toBeGreaterThan(700);
    expect(1 / speedForLevel(c, 35)).toBeLessThanOrEqual(3.05); // 낙하 3초
    for (let L = 30; L < 40; L++) expect(kpm(L + 1)).toBeGreaterThan(kpm(L));
  });

  it('효과: heal / freeze / bomb', () => {
    const healed = submitWord(playing({ hp: 5, words: [word({ effect: 'heal' })] }), '피카츄').state;
    expect(healed.hp).toBe(6);

    const frozen = submitWord(playing({ words: [word({ effect: 'freeze' }), word({ id: 2, text: '뮤', y: 0.1 })] }), '피카츄').state;
    expect(frozen.freezeMs).toBe(3000);
    const after = tick(frozen, 200);
    expect(after.words[0]!.y).toBe(0.1); // 정지

    const bombed = submitWord(
      playing({ words: [word({ effect: 'bomb' }), word({ id: 2, text: '뮤', keystrokes: 2 })] }),
      '피카츄',
    ).state;
    expect(bombed.words).toHaveLength(0);
    expect(bombed.score).toBe(60 + 10); // 뮤 2타×10×0.5
    expect(bombed.stats.cleared).toBe(2);
  });
});

describe('getResult', () => {
  it('정확도와 분당 타수', () => {
    const s = playing({
      score: 500,
      stats: { cleared: 10, missed: 2, correctSubmits: 9, wrongSubmits: 1, keystrokes: 120, elapsedMs: 60000 },
    });
    const r = getResult(s);
    expect(r.accuracy).toBeCloseTo(0.9);
    expect(r.kpm).toBe(120);
    expect(r.name).toBe('테스트');
  });
});
