import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { CATEGORY_LABEL } from '../data/words';
import { matchingPrefixIds } from '../game/engine';
import type { FallingWord, GameEvent } from '../game/types';
import { useGameLoop } from '../game/useGameLoop';
import { normalizeInput } from '../lib/hangul';
import { CATEGORY_COLOR, EFFECT_ICON, fmtInt } from '../lib/format';
import { selectCountdown, selectPhase, selectWords, useGameStore, useHud } from '../store/gameStore';

interface Pop {
  key: number;
  x: number;
  y: number;
  text: string;
  color: string;
}

export function PlayScreen() {
  useGameLoop();
  const phase = useGameStore(selectPhase);
  const words = useGameStore(selectWords);
  const countdown = useGameStore(selectCountdown);
  const hud = useHud();
  const playerName = useGameStore((s) => s.game.playerName);

  const [input, setInput] = useState('');
  const [pops, setPops] = useState<Pop[]>([]);
  const [toast, setToast] = useState<{ key: number; text: string } | null>(null);
  const [shaking, setShaking] = useState(false);
  const [hitKey, setHitKey] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const pendingEnter = useRef(false);
  const popSeq = useRef(0);

  // ── 이벤트 → 시각 피드백 ──
  useEffect(() => {
    const addPop = (w: FallingWord | undefined, text: string, color: string) => {
      if (!w) return;
      const key = ++popSeq.current;
      setPops((p) => [...p, { key, x: w.x, y: w.y, text, color }]);
      setTimeout(() => setPops((p) => p.filter((q) => q.key !== key)), 800);
    };
    return useGameStore.subscribe((s, prev) => {
      if (s.game.eventSeq === prev.game.eventSeq) return;
      const fresh: GameEvent[] = s.game.events.filter((e) => e.seq > prev.game.eventSeq);
      const prevWords = new Map(prev.game.words.map((w) => [w.id, w]));
      for (const e of fresh) {
        switch (e.type) {
          case 'cleared':
            addPop(prevWords.get(e.wordId), `+${fmtInt(e.points)}${EFFECT_ICON[e.effect]}`, 'var(--blue-dark)');
            if (e.combo > 0 && e.combo % 10 === 0) setToast({ key: e.seq, text: `🔥 ${e.combo} 콤보!` });
            break;
          case 'bombed':
            for (const id of e.wordIds) addPop(prevWords.get(id), '💥', 'var(--red)');
            break;
          case 'missed':
            setHitKey(e.seq);
            break;
          case 'wrong':
            setShaking(true);
            break;
          case 'levelUp':
            setToast({ key: e.seq, text: `레벨 ${e.level}! 속도가 빨라집니다` });
            break;
          default:
            break;
        }
      }
    });
  }, []);

  // ── 입력 포커스 유지 & Esc ──
  useEffect(() => {
    if (phase === 'playing') inputRef.current?.focus();
  }, [phase]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        useGameStore.getState().togglePause();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const submit = (value: string) => {
    if (!normalizeInput(value)) return;
    useGameStore.getState().submit(value);
    setInput('');
  };

  const matched = useMemo(
    () => new Set(matchingPrefixIds(useGameStore.getState().game, input)),
    // words가 바뀌면(이동/생성/제거) 다시 계산
    [input, words], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const typedLen = normalizeInput(input).length;

  const paused = phase === 'paused';

  return (
    <div className="play">
      <header className="play-header">
        <span className="play-player">👤 {playerName}</span>
        {/* 알림은 낙하 영역이 아닌 헤더에 표시 — 단어를 가리지 않도록 */}
        <div className="notice-slot" aria-live="polite">
          {toast && (
            <span key={toast.key} className="notice" onAnimationEnd={() => setToast(null)}>
              {toast.text}
            </span>
          )}
        </div>
        <div className="hud">
          <span className="chip">
            점수 <strong>{fmtInt(hud.score)}</strong>
          </span>
          <span className="chip">
            레벨 <strong>{hud.level}</strong>
          </span>
          <span className="chip" style={hud.combo >= 10 ? { borderColor: 'var(--yellow)' } : undefined}>
            콤보 <strong>{hud.combo}</strong>
          </span>
          {hud.frozen && <span className="chip" style={{ borderColor: '#8ab4f8', color: 'var(--blue-dark)' }}>❄️ 얼음</span>}
          <span className="chip" aria-label={`HP ${hud.hp}/${hud.maxHp}`}>
            HP
            <span className={`hp ${hud.hp <= 3 ? 'low' : ''}`}>
              {Array.from({ length: hud.maxHp }, (_, i) => (
                <span key={i} className={i < hud.hp ? '' : 'empty'} />
              ))}
            </span>
          </span>
        </div>
      </header>

      <div className={`field ${hud.frozen ? 'frozen' : ''}`}>
        {hitKey > 0 && <div key={hitKey} className="hit-flash" />}
        {!paused && words.map((w) => <Word key={w.id} w={w} match={matched.has(w.id)} typedLen={typedLen} />)}
        {pops.map((p) => (
          <span
            key={p.key}
            className="pop"
            style={{ left: `calc(${p.x * 100}% + 40px)`, top: `${p.y * 100}%`, color: p.color }}
          >
            {p.text}
          </span>
        ))}
        <div className="ground" />

        {phase === 'countdown' && (
          <div className="overlay">
            <div key={countdown} className="countdown-num" style={{ color: ['var(--green)', 'var(--yellow)', 'var(--red)'][countdown - 1] ?? 'var(--blue)' }}>
              {countdown}
            </div>
            <div className="play-help">입력창에 단어를 치고 Enter</div>
          </div>
        )}
        {paused && (
          <div className="overlay">
            <h2>일시정지</h2>
            <div style={{ display: 'flex', gap: 12 }}>
              <button className="btn btn-primary" onClick={() => useGameStore.getState().resume()} autoFocus>
                계속하기
              </button>
              <button
                className="btn"
                onClick={() => {
                  if (window.confirm('그만두면 이번 기록은 저장되지 않아요. 홈으로 갈까요?')) useGameStore.getState().abort();
                }}
              >
                그만두기
              </button>
            </div>
            <div className="play-help">
              <span className="kbd">Esc</span> 로 계속하기
            </div>
          </div>
        )}
      </div>

      <footer className="play-footer">
        {/* key로 리마운트하면 IME 조합이 끊기므로 클래스 토글로 애니메이션 재시작 */}
        <label className={`pill-input ${shaking ? 'shake' : ''}`} onAnimationEnd={() => setShaking(false)}>
          <svg className="icon" width="22" height="22" viewBox="0 0 24 24" aria-hidden>
            <path
              fill="currentColor"
              d="M20 5H4c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V7c0-1.1-.9-2-2-2Zm-9 3h2v2h-2V8Zm0 3h2v2h-2v-2ZM8 8h2v2H8V8Zm0 3h2v2H8v-2Zm-1 2H5v-2h2v2Zm0-3H5V8h2v2Zm9 7H8v-2h8v2Zm0-4h-2v-2h2v2Zm0-3h-2V8h2v2Zm3 3h-2v-2h2v2Zm0-3h-2V8h2v2Z"
            />
          </svg>
          <input
            ref={inputRef}
            value={input}
            disabled={phase !== 'playing'}
            onChange={(e) => setInput(e.target.value)}
            onBlur={() => {
              // 플레이 중에는 포커스를 놓치지 않도록
              setTimeout(() => {
                if (useGameStore.getState().game.phase === 'playing') inputRef.current?.focus();
              }, 0);
            }}
            onKeyDown={(e) => {
              if (e.key !== 'Enter') return;
              e.preventDefault();
              // 한글 조합 중 Enter: 조합이 끝난 뒤 제출
              if (e.nativeEvent.isComposing) {
                pendingEnter.current = true;
                return;
              }
              pendingEnter.current = false;
              submit(e.currentTarget.value);
            }}
            onCompositionEnd={(e) => {
              if (!pendingEnter.current) return;
              pendingEnter.current = false;
              const el = e.currentTarget;
              setTimeout(() => submit(el.value), 0);
            }}
            placeholder={phase === 'playing' ? '떨어지는 단어를 입력하고 Enter' : ''}
            aria-label="단어 입력"
            autoComplete="off"
            spellCheck={false}
          />
        </label>
        <div className="play-help">
          띄어쓰기는 무시돼요 · <span className="kbd">Esc</span> 일시정지
        </div>
      </footer>
    </div>
  );
}

/** 표시 텍스트(공백 포함)에서 정답 기준 typedLen 글자까지를 하이라이트 */
function splitTyped(text: string, typedLen: number): [string, string] {
  let count = 0;
  let i = 0;
  const chars = [...text];
  for (; i < chars.length && count < typedLen; i++) if (!/\s/.test(chars[i]!)) count++;
  return [chars.slice(0, i).join(''), chars.slice(i).join('')];
}

const Word = memo(function Word({ w, match, typedLen }: { w: FallingWord; match: boolean; typedLen: number }) {
  const [typed, rest] = match ? splitTyped(w.text, typedLen) : ['', w.text];
  const cls = ['word', match && 'match', w.y > 0.8 && 'danger', w.effect !== 'none' && `fx-${w.effect}`]
    .filter(Boolean)
    .join(' ');
  return (
    <div
      className={cls}
      style={{
        left: `${w.x * 100}%`,
        top: `${w.y * 100}%`,
        transform: `translate(${-w.x * 100}%, ${-w.y * 100}%)`,
      }}
    >
      <span className="cat" style={{ background: CATEGORY_COLOR[w.category] }}>
        {CATEGORY_LABEL[w.category]}
      </span>
      <span>
        <span className="typed">{typed}</span>
        {rest}
      </span>
      {w.effect !== 'none' && <span aria-hidden>{EFFECT_ICON[w.effect]}</span>}
    </div>
  );
});
