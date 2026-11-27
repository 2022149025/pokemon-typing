import type { Category, WordEffect } from '../game/types';

export const fmtInt = (n: number) => n.toLocaleString('ko-KR');
export const fmtPct = (r: number) => `${Math.round(r * 100)}%`;

export function fmtDuration(ms: number) {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function fmtTime(epoch: number) {
  const d = new Date(epoch);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export const CATEGORY_COLOR: Record<Category, string> = {
  pokemon: 'var(--cat-pokemon)',
  move: 'var(--cat-move)',
  ability: 'var(--cat-ability)',
  item: 'var(--cat-item)',
  character: 'var(--cat-character)',
  place: 'var(--cat-place)',
};

export const EFFECT_ICON: Record<WordEffect, string> = { none: '', heal: '💚', freeze: '❄️', bomb: '💥' };
