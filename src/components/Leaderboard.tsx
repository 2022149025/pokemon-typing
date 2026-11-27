import { useMemo, useState } from 'react';
import { fmtInt, fmtPct, fmtTime } from '../lib/format';
import { rankEntries, useLeaderboardStore, type RankMode } from '../store/leaderboardStore';

interface Props {
  limit?: number;
  highlightId?: string | null;
  /** 탭 숨기고 고정 모드로 표시 */
  fixedMode?: RankMode;
  compact?: boolean;
  freshId?: string | null;
}

export function Leaderboard({ limit = 10, highlightId, fixedMode, compact, freshId }: Props) {
  const entries = useLeaderboardStore((s) => s.entries);
  const [modeState, setMode] = useState<RankMode>('best');
  const mode = fixedMode ?? modeState;
  const rows = useMemo(() => rankEntries(entries, mode).slice(0, limit), [entries, mode, limit]);

  return (
    <div className="lb">
      {!fixedMode && (
        <div className="tabs" role="tablist">
          <button role="tab" className={`tab ${mode === 'best' ? 'active' : ''}`} onClick={() => setMode('best')}>
            닉네임별 최고
          </button>
          <button role="tab" className={`tab ${mode === 'all' ? 'active' : ''}`} onClick={() => setMode('all')}>
            전체 기록
          </button>
        </div>
      )}
      {rows.length === 0 ? (
        <div className="lb-empty">아직 기록이 없어요. 첫 번째 트레이너가 되어보세요!</div>
      ) : (
        <table className="lb-table">
          <thead>
            <tr>
              <th style={{ width: 56 }}>순위</th>
              <th>닉네임</th>
              <th className="num">점수</th>
              <th className="num">레벨</th>
              {!compact && <th className="num">최대 콤보</th>}
              {!compact && <th className="num">정확도</th>}
              {!compact && <th className="num">타수</th>}
              {!compact && <th className="num">시각</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((e, i) => (
              <tr key={e.id} className={`${e.id === highlightId ? 'me' : ''} ${e.id === freshId ? 'fresh' : ''}`}>
                <td>
                  <span className={`rank rank-${i + 1}`}>{i + 1}</span>
                </td>
                <td className="lb-name">{e.name}</td>
                <td className="num lb-score">{fmtInt(e.score)}</td>
                <td className="num">{e.level}</td>
                {!compact && <td className="num">{e.maxCombo}</td>}
                {!compact && <td className="num">{fmtPct(e.accuracy)}</td>}
                {!compact && <td className="num">{e.kpm}</td>}
                {!compact && <td className="num">{fmtTime(e.playedAt)}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
