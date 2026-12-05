const RADIUS = 36
const CIRCUMFERENCE = 2 * Math.PI * RADIUS

function Ring({ score, color }) {
  const filled = score != null ? Math.min(100, Math.max(0, score)) : 0
  const offset = CIRCUMFERENCE - (filled / 100) * CIRCUMFERENCE

  return (
    <svg width="96" height="96" viewBox="0 0 96 96" className="rotate-[-90deg]">
      {/* track */}
      <circle
        cx="48"
        cy="48"
        r={RADIUS}
        fill="none"
        stroke="#212121"
        strokeWidth="8"
      />
      {/* progress */}
      <circle
        cx="48"
        cy="48"
        r={RADIUS}
        fill="none"
        stroke={color}
        strokeWidth="8"
        strokeLinecap="round"
        strokeDasharray={CIRCUMFERENCE}
        strokeDashoffset={offset}
        style={{ transition: 'stroke-dashoffset 0.6s ease' }}
      />
    </svg>
  )
}

export default function ScoreCard({ label, score, source, note, color = '#3b82f6' }) {
  const unavailable = score == null

  return (
    <div className="flex flex-col items-center gap-3 p-5 bg-surface-800 border border-surface-600 rounded-2xl">
      {/* ring + number */}
      <div className="relative">
        <Ring score={score} color={color} />
        <div className="absolute inset-0 flex items-center justify-center">
          {unavailable ? (
            <span className="text-xl font-bold text-gray-500">—</span>
          ) : (
            <span className="text-2xl font-bold text-white">{Math.round(score)}</span>
          )}
        </div>
      </div>

      {/* label */}
      <p className="text-sm font-medium text-gray-300 text-center">{label}</p>

      {/* badges */}
      <div className="flex flex-wrap gap-1.5 justify-center">
        {source && (
          <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-surface-600 text-gray-400">
            {source}
          </span>
        )}
        {unavailable && (
          <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-surface-600 text-gray-500">
            unavailable
          </span>
        )}
      </div>

      {/* note */}
      {note && <p className="text-xs text-gray-500 text-center leading-snug">{note}</p>}
    </div>
  )
}
