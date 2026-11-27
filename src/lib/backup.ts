import { useLeaderboardStore } from '../store/leaderboardStore';

/** 리더보드를 JSON 파일로 내려받기 */
export function downloadLeaderboardBackup() {
  const json = useLeaderboardStore.getState().exportJson();
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const d = new Date();
  const stamp = `${d.getMonth() + 1}${String(d.getDate()).padStart(2, '0')}-${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}`;
  a.href = url;
  a.download = `leaderboard-${stamp}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** 백업 후 초기화 (확인창) */
export function resetLeaderboardWithBackup() {
  const n = useLeaderboardStore.getState().entries.length;
  if (!window.confirm(`리더보드 기록 ${n}개를 초기화할까요?\n초기화 전에 백업 파일이 자동으로 저장됩니다.`)) return;
  if (n > 0) downloadLeaderboardBackup();
  useLeaderboardStore.getState().clear();
}
