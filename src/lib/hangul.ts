const HANGUL_BASE = 0xac00;
const HANGUL_END = 0xd7a3;

// 두벌식에서 키 2번이 필요한 중성: ㅘ ㅙ ㅚ ㅝ ㅞ ㅟ ㅢ
const DOUBLE_JUNG = new Set([9, 10, 11, 14, 15, 16, 19]);
// 키 2번이 필요한 겹받침: ㄳ ㄵ ㄶ ㄺ ㄻ ㄼ ㄽ ㄾ ㄿ ㅀ ㅄ (ㄲ ㅆ은 Shift 1타)
const DOUBLE_JONG = new Set([3, 5, 6, 9, 10, 11, 12, 13, 14, 15, 18]);

/** 두벌식 기준 타수. 한글 음절 외 문자는 1타. */
export function countKeystrokes(text: string): number {
  let n = 0;
  for (const ch of text) {
    const code = ch.codePointAt(0)!;
    if (code < HANGUL_BASE || code > HANGUL_END) {
      n += 1;
      continue;
    }
    const idx = code - HANGUL_BASE;
    const jung = Math.floor((idx % (21 * 28)) / 28);
    const jong = idx % 28;
    n += 1; // 초성
    n += DOUBLE_JUNG.has(jung) ? 2 : 1;
    if (jong !== 0) n += DOUBLE_JONG.has(jong) ? 2 : 1;
  }
  return n;
}

/** 공백 제거 + NFC 정규화 (IME/복붙 입력 비교용) */
export function normalizeInput(text: string): string {
  return text.normalize('NFC').replace(/\s+/g, '');
}
