import { useEffect, useRef, useState } from 'react';
import { Leaderboard } from '../components/Leaderboard';
import { useLeaderboardStore } from '../store/leaderboardStore';

/** 외부 모니터용 전광판 (?view=board). 같은 PC 다른 탭의 기록을 실시간 반영. */
export function BoardScreen() {
  const entries = useLeaderboardStore((s) => s.entries);
  const [freshId, setFreshId] = useState<string | null>(null);
  const seen = useRef<Set<string> | null>(null);

  // storage 이벤트가 누락될 때를 대비한 주기적 재수화
  useEffect(() => {
    const t = setInterval(() => void useLeaderboardStore.persist.rehydrate(), 5000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (!seen.current) {
      seen.current = new Set(entries.map((e) => e.id));
      return;
    }
    const known = seen.current;
    const added = entries.filter((e) => !known.has(e.id));
    for (const e of added) known.add(e.id);
    if (added.length) setFreshId(added[added.length - 1]!.id);
  }, [entries]);

  return (
    <div className="board">
      <div className="board-head">
        <h1 className="page-title board-title">🏆 랭킹</h1>
        <span className="live">
          <span className="live-dot" /> 실시간 · {entries.length}판
        </span>
      </div>
      <Leaderboard limit={10} fixedMode="best" freshId={freshId} highlightId={freshId} />
    </div>
  );
}
