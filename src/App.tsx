import { useEffect, useState } from 'react';
import { BoardScreen } from './screens/BoardScreen';
import { GameOverScreen } from './screens/GameOverScreen';
import { HomeScreen } from './screens/HomeScreen';
import { LeaderboardScreen } from './screens/LeaderboardScreen';
import { PlayScreen } from './screens/PlayScreen';
import { selectPhase, useGameStore } from './store/gameStore';
import { subscribeLeaderboardCrossTab } from './store/leaderboardStore';

const isBoardView = new URLSearchParams(window.location.search).get('view') === 'board';

export default function App() {
  useEffect(() => subscribeLeaderboardCrossTab(), []);
  return isBoardView ? <BoardScreen /> : <GameApp />;
}

function GameApp() {
  const phase = useGameStore(selectPhase);
  const [showBoard, setShowBoard] = useState(false);

  switch (phase) {
    case 'countdown':
    case 'playing':
    case 'paused':
      return <PlayScreen />;
    case 'gameover':
      return <GameOverScreen />;
    case 'idle':
      return showBoard ? (
        <LeaderboardScreen onBack={() => setShowBoard(false)} />
      ) : (
        <HomeScreen onOpenLeaderboard={() => setShowBoard(true)} />
      );
  }
}
