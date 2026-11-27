import { useEffect, useRef } from 'react';
import { Leaderboard } from '../components/Leaderboard';
import { Wordmark } from '../components/Wordmark';
import { fmtDuration, fmtInt, fmtPct } from '../lib/format';
import { useGameStore } from '../store/gameStore';

export function GameOverScreen() {
  const result = useGameStore((s) => s.lastResult);
  const retryRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    // 게임 중 마지막으로 누른 Enter가 바로 "다시 하기"를 누르지 않도록 잠깐 뒤에 포커스
    const t = setTimeout(() => retryRef.current?.focus(), 600);
    return () => clearTimeout(t);
  }, []);

  if (!result) return null;
  const { record } = result;

  const nextPlayer = () => {
    const g = useGameStore.getState();
    g.abort();
    g.setPlayerName('');
  };

  return (
    <div className="result">
      <div className="result-inner">
        <Wordmark text="게임 종료" className="result-title" />
        <div className="result-name">{result.name} 트레이너의 기록</div>
        <div className="result-score">{fmtInt(result.score)}</div>
        {record &&
          (record.rankBest ? (
            <div className="result-rank">{record.rankBest === 1 ? '🏆 새로운 1위!' : `🎉 현재 ${record.rankBest}위`}</div>
          ) : (
            <div className="result-rank muted">전체 기록 중 {record.rankAll}위 · 개인 최고 기록은 아니에요</div>
          ))}

        <div className="stats">
          <Stat label="레벨" value={String(result.level)} />
          <Stat label="잡은 단어" value={fmtInt(result.cleared)} />
          <Stat label="최대 콤보" value={fmtInt(result.maxCombo)} />
          <Stat label="정확도" value={fmtPct(result.accuracy)} />
          <Stat label="평균 타수" value={`${fmtInt(result.kpm)}타`} />
        </div>

        <div className="result-actions">
          <button ref={retryRef} className="btn btn-primary" onClick={() => useGameStore.getState().start()}>
            다시 하기
          </button>
          <button className="btn" onClick={nextPlayer}>
            다음 사람
          </button>
        </div>
        <div className="play-help" style={{ marginTop: -28, marginBottom: 32 }}>
          플레이 시간 {fmtDuration(result.durationMs)}
        </div>

        <section style={{ width: '100%' }}>
          <h3 className="section-title">리더보드</h3>
          <Leaderboard limit={10} highlightId={record?.entry.id} compact />
        </section>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="stat">
      <div className="label">{label}</div>
      <div className="value">{value}</div>
    </div>
  );
}
