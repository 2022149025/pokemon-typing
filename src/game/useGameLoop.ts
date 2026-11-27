import { useEffect } from 'react';
import { useGameStore } from '../store/gameStore';

/**
 * requestAnimationFrame 루프. countdown/playing 상태에서만 tick을 보낸다.
 * 탭이 숨겨지면 자동 일시정지 (PRD §7).
 */
export function useGameLoop() {
  const phase = useGameStore((s) => s.game.phase);
  const running = phase === 'countdown' || phase === 'playing';

  useEffect(() => {
    if (!running) return;
    let raf = 0;
    let last = performance.now();
    const frame = (now: number) => {
      useGameStore.getState().tick(now - last);
      last = now;
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [running]);

  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) useGameStore.getState().pause();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);
}
