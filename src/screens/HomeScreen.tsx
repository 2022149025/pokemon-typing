import { useEffect, useRef, useState } from 'react';
import { Leaderboard } from '../components/Leaderboard';
import { CATEGORIES, CATEGORY_LABEL, WORDS } from '../data/words';
import { resetLeaderboardWithBackup } from '../lib/backup';
import { CATEGORY_COLOR, fmtInt } from '../lib/format';
import { useGameStore } from '../store/gameStore';
import { sanitizeName, useLeaderboardStore } from '../store/leaderboardStore';

const COUNTS = CATEGORIES.map((c) => ({ c, n: WORDS.filter((w) => w.category === c).length }));

export function HomeScreen({ onOpenLeaderboard }: { onOpenLeaderboard: () => void }) {
  const initial = useGameStore((s) => s.game.playerName);
  const plays = useLeaderboardStore((s) => s.entries.length);
  const [name, setName] = useState(initial);
  const inputRef = useRef<HTMLInputElement>(null);
  const clean = sanitizeName(name);

  const start = () => {
    if (!clean) {
      inputRef.current?.focus();
      return;
    }
    useGameStore.getState().start({ playerName: clean });
  };

  useEffect(() => {
    inputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey && e.key === 'Backspace') {
        e.preventDefault();
        resetLeaderboardWithBackup();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="home">
      <main className="home-main">
        <div className="home-rank">
          <div className="home-rank-head">
            <h1 className="page-title">🏆 랭킹</h1>
            <span className="chip">총 {fmtInt(plays)}판</span>
            <div className="home-links">
              <button className="btn-text btn" onClick={onOpenLeaderboard}>
                전체 기록·관리
              </button>
              <a className="btn-text btn link-btn" href="?view=board" target="_blank" rel="noreferrer">
                전광판 열기
              </a>
            </div>
          </div>

          <form
            className="home-start"
            onSubmit={(e) => {
              e.preventDefault();
              start();
            }}
          >
            <label className="pill-input">
              <svg className="icon" width="20" height="20" viewBox="0 0 24 24" aria-hidden>
                <path
                  fill="currentColor"
                  d="M12 12a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9Zm0 2c-3.3 0-9 1.7-9 5v2h18v-2c0-3.3-5.7-5-9-5Z"
                />
              </svg>
              <input
                ref={inputRef}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="닉네임을 입력하고 도전하세요"
                maxLength={20}
                aria-label="닉네임"
                autoComplete="off"
              />
              {name && (
                <button
                  type="button"
                  className="btn-text"
                  aria-label="지우기"
                  onClick={() => setName('')}
                  style={{ color: 'var(--text-3)' }}
                >
                  ✕
                </button>
              )}
            </label>
            <button type="submit" className="btn btn-primary home-start-btn" disabled={!clean}>
              게임 시작
            </button>
          </form>
          <div className="home-hint">
            {clean ? (
              <>
                <span className="kbd">Enter</span> 로 시작 · 게임 중 <span className="kbd">Esc</span> 일시정지
              </>
            ) : (
              '닉네임은 랭킹에 표시돼요 (최대 12자)'
            )}
          </div>

          <Leaderboard limit={10} />

          <div className="home-cats">
            {COUNTS.map(({ c, n }) => (
              <span key={c} className="chip">
                <span className="dot" style={{ background: CATEGORY_COLOR[c] }} />
                {CATEGORY_LABEL[c]} {fmtInt(n)}
              </span>
            ))}
          </div>
        </div>
      </main>

      <footer className="footer">
        <span>포센연 4차 정모 미니게임</span>
        <span>💚 회복 · ❄️ 얼음 · 💥 폭발 단어를 노려보세요</span>
      </footer>
    </div>
  );
}
