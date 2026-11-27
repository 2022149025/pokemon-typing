const COLORS = ['var(--blue)', 'var(--red)', 'var(--yellow)', 'var(--blue)', 'var(--green)', 'var(--red)'];

export function Wordmark({ text = '포켓몬 타자 대회', className = '' }: { text?: string; className?: string }) {
  let i = 0;
  return (
    <span className={`wordmark ${className}`} aria-label={text}>
      {[...text].map((ch, idx) =>
        ch === ' ' ? (
          <span key={idx}>&nbsp;</span>
        ) : (
          <span key={idx} style={{ color: COLORS[i++ % COLORS.length] }}>
            {ch}
          </span>
        ),
      )}
    </span>
  );
}
