const LINES = [
  'M0 130H210L270 190H420', 'M0 420H120L180 480V700L240 760H560', 'M0 800H330L390 860H720',
  'M1440 90H1180L1110 160H900', 'M1440 330H1330L1270 390V560L1330 620H1440', 'M1440 760H1200L1140 820H860',
  'M560 0V60L620 120H860', 'M980 900V850L1040 790H1120',
]

/** Supply lines behind the sign-in card. Purely decorative. */
export const Circuit = () => (
  <svg className="circuit" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" fill="none" aria-hidden="true">
    {LINES.map((d, i) => (
      <g key={d}>
        <path d={d} stroke="#7fd7ff" strokeOpacity=".16" strokeWidth="1.5" />
        <path d={d} pathLength="100" className="circuit-pulse" style={{ animationDelay: `${-i * 1.35}s`, animationDuration: `${5 + i % 3}s` }} />
      </g>
    ))}
  </svg>
)
