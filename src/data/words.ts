import type { Category, WordEntry } from '../game/types';
import { ABILITIES } from './abilities';
import { CHARACTERS } from './characters';
import { ITEMS } from './items';
import { MOVES } from './moves';
import { PLACES } from './places';
import { POKEMON } from './pokemon';

/**
 * 키워드 데이터 (한국어 공식 명칭). 모든 카테고리를 위키 목록에서 수집 — 출처는 각 파일 주석 참고.
 * 여러 카테고리에 겹치는 단어는 앞 카테고리(포켓몬 → 기술 → 특성 → 도구 → 인물 → 지역)에만 남긴다.
 * 띄어쓰기는 입력 비교 시 무시된다 (예: "대검귀(히스이의 모습)" ← "대검귀(히스이의모습)").
 */
const RAW: Record<Category, string[]> = {
  pokemon: POKEMON,
  move: MOVES,
  ability: ABILITIES,
  item: ITEMS,
  character: CHARACTERS,
  place: PLACES,
};

export const CATEGORY_LABEL: Record<Category, string> = {
  pokemon: '포켓몬',
  move: '기술',
  ability: '특성',
  item: '도구',
  character: '인물',
  place: '지역',
};

export const CATEGORIES = Object.keys(RAW) as Category[];

/** 중복 제거된 전체 단어 목록 */
export const WORDS: WordEntry[] = (() => {
  const seen = new Set<string>();
  const out: WordEntry[] = [];
  for (const category of CATEGORIES) {
    for (const text of RAW[category]) {
      if (seen.has(text)) continue;
      seen.add(text);
      out.push({ text, category });
    }
  }
  return out;
})();
