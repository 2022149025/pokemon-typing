import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css';
import './styles.css';
import App from './App';
import { useGameStore } from './store/gameStore';
import { useLeaderboardStore } from './store/leaderboardStore';

// 개발 모드 디버그용 (콘솔에서 __stores.game.getState() 등)
if (import.meta.env.DEV) Object.assign(window, { __stores: { game: useGameStore, leaderboard: useLeaderboardStore } });

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
