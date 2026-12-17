/** Decorative court seen from above, drawn to scale: padel on green, tennis on clay. */
export function CourtCover({ category }: { category: string }) {
  const tennis = category === 'tennis';
  const y1 = tennis ? 4 : 6;
  const y2 = tennis ? 116 : 114;
  return (
    <svg
      viewBox="0 0 360 120"
      preserveAspectRatio="xMidYMid meet"
      aria-hidden="true"
      focusable="false"
      className={`block h-[120px] w-full ${tennis ? 'bg-clay' : 'bg-accent'}`}
      data-court={tennis ? 'tennis' : 'padel'}
    >
      {tennis ? (
        <g fill="none" stroke="#fff" strokeWidth="1.5">
          <rect x="70" y="9" width="220" height="102" />
          <line x1="70" y1="22" x2="290" y2="22" />
          <line x1="70" y1="98" x2="290" y2="98" />
          <line x1="121" y1="22" x2="121" y2="98" />
          <line x1="239" y1="22" x2="239" y2="98" />
          <line x1="121" y1="60" x2="239" y2="60" />
        </g>
      ) : (
        <g fill="none" stroke="#fff" strokeWidth="1.5">
          <rect
            x="80"
            y="10"
            width="200"
            height="100"
            rx="2"
            fill="rgba(255,255,255,0.14)"
            stroke="rgba(255,255,255,0.55)"
          />
          <line x1="111" y1="10" x2="111" y2="110" />
          <line x1="249" y1="10" x2="249" y2="110" />
          <line x1="111" y1="60" x2="249" y2="60" />
        </g>
      )}
      <line x1="180" y1={y1} x2="180" y2={y2} stroke="#fff" strokeWidth="3" strokeDasharray="2 3" />
      <circle cx="180" cy={y1} r="2.5" fill="#fff" />
      <circle cx="180" cy={y2} r="2.5" fill="#fff" />
    </svg>
  );
}
