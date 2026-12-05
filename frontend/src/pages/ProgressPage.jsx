import { useState, useEffect } from 'react'
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts'
import { motion } from 'framer-motion'
import {
  Flame, Clock, MessageSquare, TrendingUp, TrendingDown,
  Minus, Info, AlertCircle, Star, Target, BookOpen, BarChart2,
} from 'lucide-react'
import { progress } from '../services/api'

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fmtDuration(seconds) {
  if (!seconds) return '0m'
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  if (h > 0) return `${h}h ${m}m`
  return `${m}m`
}

function fmtDate(iso) {
  if (!iso) return ''
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

function scoreColor(s) {
  if (s == null) return '#6b7280'
  if (s >= 80) return '#22c55e'
  if (s >= 60) return '#3b82f6'
  if (s >= 40) return '#f59e0b'
  return '#ef4444'
}

// ─── Components ───────────────────────────────────────────────────────────────

function ScoreRing({ score, size = 72, fontSize = 'text-lg' }) {
  const pct = `${((score || 0) / 100) * 360}deg`
  const color = scoreColor(score)
  return (
    <div className="rounded-full flex items-center justify-center shrink-0"
      style={{ width: size, height: size, background: `conic-gradient(${color} ${pct}, rgba(255,255,255,0.08) ${pct})`, padding: 4 }}>
      <div className="rounded-full bg-surface-800 flex items-center justify-center w-full h-full">
        <span className={`font-bold text-white ${fontSize}`}>{score != null ? Math.round(score) : '—'}</span>
      </div>
    </div>
  )
}

const SKILL_META = {
  pronunciation: { label: 'Pronunciation', icon: '🔊' },
  grammar:       { label: 'Grammar',       icon: '✏️'  },
  fluency:       { label: 'Fluency',        icon: '💬' },
  vocabulary:    { label: 'Vocabulary',     icon: '📚' },
  coherence:     { label: 'Coherence',      icon: '🧩' },
}

function SkillCard({ skill, score }) {
  const meta = SKILL_META[skill] || { label: skill, icon: '⚡' }
  return (
    <div className="card flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <span className="text-lg">{meta.icon}</span>
        <span className="text-sm font-medium text-gray-300">{meta.label}</span>
      </div>
      <div className="flex items-center gap-3">
        <ScoreRing score={score} size={52} fontSize="text-sm" />
        <div className="flex-1">
          <div className="h-2 rounded-full bg-surface-700 overflow-hidden">
            <div className="h-full rounded-full transition-all duration-500"
              style={{ width: `${score || 0}%`, backgroundColor: scoreColor(score) }} />
          </div>
          <p className="text-xs text-gray-500 mt-1">{score != null ? Math.round(score) : '—'}/100</p>
        </div>
      </div>
    </div>
  )
}

function DeltaBadge({ delta }) {
  if (delta == null) return <span className="text-gray-500 text-sm">—</span>
  if (delta > 0) return <span className="flex items-center gap-1 text-green-400 text-sm font-semibold"><TrendingUp size={14} />+{delta}</span>
  if (delta < 0) return <span className="flex items-center gap-1 text-red-400 text-sm font-semibold"><TrendingDown size={14} />{delta}</span>
  return <span className="flex items-center gap-1 text-gray-400 text-sm font-semibold"><Minus size={14} />0</span>
}

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null
  return (
    <div className="bg-surface-700 border border-surface-500 rounded-xl px-3 py-2 text-xs shadow-xl">
      <p className="text-gray-400 mb-1">{label}</p>
      <p className="text-white font-semibold">Score: {payload[0]?.value}</p>
    </div>
  )
}

function Skeleton({ className = '' }) {
  return <div className={`bg-surface-700 rounded-xl animate-pulse ${className}`} />
}

const CEFR_COLOR = {
  A1: 'text-gray-300 border-gray-600', A2: 'text-gray-300 border-gray-600',
  B1: 'text-blue-300 border-blue-700', B2: 'text-blue-300 border-blue-700',
  C1: 'text-purple-300 border-purple-700', C2: 'text-purple-300 border-purple-700',
}

// ─── Main page ────────────────────────────────────────────────────────────────

export default function ProgressPage() {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    progress.overview()
      .then(setData)
      .catch(err => setError(err.message))
      .finally(() => setLoading(false))
  }, [])

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-8 space-y-6">
        <Skeleton className="h-8 w-48" />
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-24" />)}
        </div>
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
          {[...Array(5)].map((_, i) => <Skeleton key={i} className="h-32" />)}
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-8">
        <div className="card flex items-start gap-3 text-red-300">
          <AlertCircle size={18} className="shrink-0 mt-0.5" />
          <div>
            <p className="font-medium">Failed to load progress</p>
            <p className="text-sm text-red-400 mt-0.5">{error}</p>
          </div>
        </div>
      </div>
    )
  }

  if (!data) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-16 text-center">
        <BookOpen size={40} className="text-gray-600 mx-auto mb-4" />
        <p className="text-gray-400">No progress data yet. Complete a speaking session to see your analytics.</p>
      </div>
    )
  }

  // ── Map actual API fields ──────────────────────────────────────────────────
  // Backend sends: speaking_seconds, conversations, scored_sessions, streak_days,
  //   averages{pronunciation,grammar,fluency,vocabulary,coherence},
  //   cefr{level,confidence,average,sessions_used,reason},
  //   weekly{delta,current,previous,label,note}, monthly{...},
  //   level_recommendation{ready,next_level,reason},
  //   focus_skill, focus_reason,
  //   recurring_mistakes[{error_type,count}],
  //   history[{recorded_at,overall,pronunciation,grammar,fluency,vocabulary,coherence}],
  //   overall_speaking_score

  const overall          = data.overall_speaking_score
  const speakingSecs     = data.speaking_seconds || 0
  const conversations    = data.conversations || 0
  const streak           = data.streak_days || 0
  const averages         = data.averages || {}
  const cefr             = data.cefr || {}
  const weekly           = data.weekly || {}
  const monthly          = data.monthly || {}
  const levelRec         = data.level_recommendation || {}
  const focusSkill       = data.focus_skill
  const focusReason      = data.focus_reason
  const mistakes         = data.recurring_mistakes || []
  const history          = data.history || []

  const chartData = history
    .filter(h => h.overall != null)
    .map(h => ({ date: fmtDate(h.recorded_at), score: Math.round(h.overall) }))

  const skillKeys = ['pronunciation', 'grammar', 'fluency', 'vocabulary', 'coherence']

  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
      className="max-w-5xl mx-auto px-4 py-8 space-y-8">

      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-white mb-1">Your Progress</h1>
        <p className="text-sm text-gray-400">
          Analytics based on your speaking sessions. Scores are estimates — treat them as a guide, not a grade.
        </p>
      </div>

      {/* Stats row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="card flex items-center gap-4">
          <ScoreRing score={overall} size={60} fontSize="text-lg" />
          <div>
            <p className="text-xs text-gray-500 uppercase tracking-wide mb-0.5">Overall</p>
            <p className="text-lg font-bold text-white">{overall != null ? Math.round(overall) : '—'}</p>
            <p className="text-xs text-gray-500">out of 100</p>
          </div>
        </div>

        <div className="card flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-brand-900/40 flex items-center justify-center shrink-0">
            <Clock size={18} className="text-brand-400" />
          </div>
          <div>
            <p className="text-xs text-gray-500 uppercase tracking-wide mb-0.5">Speaking time</p>
            <p className="text-base font-bold text-white">{fmtDuration(speakingSecs)}</p>
          </div>
        </div>

        <div className="card flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-purple-900/40 flex items-center justify-center shrink-0">
            <MessageSquare size={18} className="text-purple-400" />
          </div>
          <div>
            <p className="text-xs text-gray-500 uppercase tracking-wide mb-0.5">Conversations</p>
            <p className="text-base font-bold text-white">{conversations}</p>
          </div>
        </div>

        <div className="card flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-orange-900/40 flex items-center justify-center shrink-0">
            <Flame size={18} className="text-orange-400" />
          </div>
          <div>
            <p className="text-xs text-gray-500 uppercase tracking-wide mb-0.5">Day streak</p>
            <p className="text-base font-bold text-white">{streak} days</p>
          </div>
        </div>
      </div>

      {/* Skill scores */}
      <div>
        <h2 className="text-base font-semibold text-white mb-3">Skill Breakdown</h2>
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          {skillKeys.map(key => (
            <SkillCard key={key} skill={key} score={averages[key]} />
          ))}
        </div>
        <p className="text-xs text-gray-600 mt-2">Average of your last 8 scored sessions. Null means no audio data yet for that skill.</p>
      </div>

      {/* CEFR estimate */}
      {cefr.level && (
        <div className="card">
          <div className="flex items-center gap-2 mb-2 flex-wrap">
            <Star size={16} className="text-yellow-400" />
            <h2 className="text-base font-semibold text-white">Estimated CEFR Level</h2>
            <span className={`badge border ${CEFR_COLOR[cefr.level] || 'text-gray-300 border-gray-600'}`}>
              {cefr.level}
            </span>
            <span className={`badge ${cefr.confidence === 'low' ? 'badge-red' : cefr.confidence === 'moderate' ? 'badge-yellow' : 'badge-green'}`}>
              {cefr.confidence} confidence
            </span>
          </div>
          {cefr.reason && <p className="text-sm text-gray-400 leading-relaxed">{cefr.reason}</p>}
          <div className="mt-3 flex items-start gap-2 text-xs text-gray-500 bg-surface-700 rounded-xl px-3 py-2">
            <Info size={12} className="shrink-0 mt-0.5" />
            This is an algorithmic estimate, not an official CEFR assessment. For an official level, take an accredited test such as IELTS or Cambridge.
          </div>
        </div>
      )}

      {/* Chart */}
      {chartData.length > 1 && (
        <div className="card">
          <h2 className="text-base font-semibold text-white mb-4">Score Over Time</h2>
          <ResponsiveContainer width="100%" height={200}>
            <LineChart data={chartData} margin={{ top: 4, right: 8, bottom: 0, left: -20 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
              <XAxis dataKey="date" tick={{ fill: '#6b7280', fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis domain={[0, 100]} tick={{ fill: '#6b7280', fontSize: 11 }} axisLine={false} tickLine={false} />
              <Tooltip content={<ChartTooltip />} />
              <Line type="monotone" dataKey="score" stroke="#3b82f6" strokeWidth={2}
                dot={{ fill: '#3b82f6', r: 3, strokeWidth: 0 }}
                activeDot={{ r: 5, fill: '#60a5fa', strokeWidth: 0 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* Weekly / Monthly */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {[
          { label: 'Weekly change', obj: weekly },
          { label: 'Monthly change', obj: monthly },
        ].map(({ label, obj }) => (
          <div key={label} className="card">
            <p className="text-xs text-gray-500 uppercase tracking-wide mb-2">{label}</p>
            <DeltaBadge delta={obj.delta} />
            {obj.note && <p className="text-xs text-gray-600 mt-1.5 leading-relaxed">{obj.note}</p>}
          </div>
        ))}
      </div>

      {/* Level recommendation */}
      {levelRec.reason && (
        <div className="card">
          <div className="flex items-center gap-2 mb-2">
            <Target size={16} className="text-brand-400" />
            <h2 className="text-base font-semibold text-white">
              {levelRec.ready ? `Ready for ${levelRec.next_level}?` : 'Level Recommendation'}
            </h2>
            {levelRec.ready && <span className="badge badge-green">Ready ✓</span>}
          </div>
          <p className="text-sm text-gray-400 leading-relaxed">{levelRec.reason}</p>
        </div>
      )}

      {/* Recurring mistakes */}
      {mistakes.length > 0 && (
        <div className="card">
          <div className="flex items-center gap-2 mb-3">
            <BarChart2 size={16} className="text-purple-400" />
            <h2 className="text-base font-semibold text-white">Recurring Mistakes</h2>
          </div>
          <div className="space-y-2">
            {mistakes.map((m, i) => (
              <div key={i} className="flex items-center justify-between py-1.5 border-b border-surface-700 last:border-0">
                <span className="text-sm text-gray-300 capitalize">{m.error_type}</span>
                <span className="badge badge-red">{m.count}×</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Focus skill */}
      {focusSkill && (
        <div className="card border-brand-500/30 bg-brand-900/10">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-brand-900/50 flex items-center justify-center shrink-0">
              <span className="text-lg">{SKILL_META[focusSkill]?.icon || '⚡'}</span>
            </div>
            <div>
              <p className="text-xs text-brand-400 uppercase tracking-wide font-medium mb-0.5">Recommended focus</p>
              <h3 className="text-white font-semibold capitalize">{SKILL_META[focusSkill]?.label || focusSkill}</h3>
              {focusReason && <p className="text-sm text-gray-400 mt-1 leading-relaxed">{focusReason}</p>}
            </div>
          </div>
        </div>
      )}

      {/* Empty state when no scored sessions yet */}
      {data.scored_sessions === 0 && (
        <div className="card text-center py-8">
          <BookOpen size={36} className="text-gray-600 mx-auto mb-3" />
          <p className="text-white font-medium mb-1">No scored sessions yet</p>
          <p className="text-sm text-gray-500">Complete a Live Speaking or Role-Play session to see your scores here.</p>
        </div>
      )}

    </motion.div>
  )
}
