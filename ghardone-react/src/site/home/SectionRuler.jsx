// 16 ticks every 7px, plus a tall midpoint tick.
const ticks = [
  ...Array.from({ length: 16 }, (_, i) => ({ x: i * 7, y: i === 0 || i === 15 ? 12 : 8, delay: i * 28 })),
  { x: 52.5, y: 12, delay: 210 },
]

export default function SectionRuler() {
  return (
    <div className="band-ruler" aria-hidden="true">
      <svg viewBox="0 0 105 28" width="105" height="28">
        <rect width="105" height="12" fill="#ffffff" />
        <line x1="0" y1="0.5" x2="105" y2="0.5" stroke="#dddddd" />
        {ticks.map((t) => (
          <line key={t.x} className="ruler-tick" x1={t.x} y1="0" x2={t.x} y2={t.y} stroke="#dddddd"
            style={{ '--tick-delay': `${t.delay}ms` }} />
        ))}
        <g fill="#777777" fontFamily="Arimo, sans-serif" fontSize="9">
          <text x="0" y="24" textAnchor="start">0</text>
          <text x="52.5" y="24" textAnchor="middle">250</text>
          <text x="105" y="24" textAnchor="end">500</text>
        </g>
      </svg>
    </div>
  )
}
