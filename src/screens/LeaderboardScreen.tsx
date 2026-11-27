import { useRef } from 'react';
import { Leaderboard } from '../components/Leaderboard';
import { downloadLeaderboardBackup, resetLeaderboardWithBackup } from '../lib/backup';
import { useLeaderboardStore } from '../store/leaderboardStore';

export function LeaderboardScreen({ onBack }: { onBack: () => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const count = useLeaderboardStore((s) => s.entries.length);

  return (
    <div className="lb-page">
      <div className="lb-page-inner">
        <div className="lb-page-head">
          <button className="btn-text btn" onClick={onBack} aria-label="뒤로">
            ← 홈
          </button>
          <h1 className="page-title">전체 기록</h1>
          <span className="chip" style={{ marginLeft: 'auto' }}>
            총 {count}판
          </span>
        </div>

        <Leaderboard limit={50} />

        <div style={{ display: 'flex', gap: 8, marginTop: 32, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
          <button className="btn" onClick={downloadLeaderboardBackup} disabled={count === 0}>
            백업 내보내기
          </button>
          <button className="btn" onClick={() => fileRef.current?.click()}>
            백업 불러오기
          </button>
          <button className="btn" style={{ color: 'var(--red)' }} onClick={resetLeaderboardWithBackup} disabled={count === 0}>
            초기화
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (!file) return;
              try {
                const n = useLeaderboardStore.getState().importJson(await file.text());
                window.alert(`${n}개의 기록을 불러왔어요.`);
              } catch (err) {
                window.alert(err instanceof Error ? err.message : '불러오기에 실패했어요.');
              }
            }}
          />
        </div>
      </div>
    </div>
  );
}
