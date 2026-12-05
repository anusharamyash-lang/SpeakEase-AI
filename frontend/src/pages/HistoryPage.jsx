import { useState, useEffect, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  X,
  Trash2,
  Eye,
  Clock,
  Calendar,
  AlertCircle,
  ChevronRight,
  Mic,
  BookOpen,
  CheckCircle,
  XCircle,
  Lightbulb,
  BarChart2,
  Volume2,
  MessageSquare,
} from 'lucide-react'
import { evaluation } from '../services/api'

// ─── Helpers ─────────────────────────────────────────────────────────────────

function fmtDate(dateStr) {
  if (!dateStr) return '—'
  return new Date(dateStr).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
}

function fmtDuration(seconds) {
  if (!seconds) return '—'
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  if (m === 0) return `${s}s`
  return `${m}m ${s}s`
}

function scoreColor(score) {
  if (score === null || score === undefined) return '#6b7280'
  if (score >= 70) return '#22c55e'
  if (score >= 50) return '#f59e0b'
  return '#ef4444'
}

function scoreBadgeClass(score) {
  if (score === null || score === undefined) return 'badge badge-blue'
  if (score >= 70) return 'badge badge-green'
  if (score >= 50) return 'badge badge-yellow'
  return 'badge badge-red'
}

function levelBadgeClass(level) {
  if (level === 'beginner') return 'badge-green'
  if (level === 'intermediate') return 'badge-blue'
  return 'badge-purple'
}

// ─── Circular score badge ─────────────────────────────────────────────────────

function ScoreRing({ score, size = 56, fontSize = 'text-sm' }) {
  const pct = `${((score || 0) / 100) * 360}deg`
  const color = scoreColor(score)
  return (
    <div
      className="rounded-full flex items-center justify-center shrink-0"
      style={{
        width: size,
        height: size,
        background: `conic-gradient(${color} ${pct}, rgba(255,255,255,0.08) ${pct})`,
        padding: 4,
      }}
    >
      <div className="rounded-full bg-surface-800 flex items-center justify-center w-full h-full">
        <span className={`font-bold text-white ${fontSize}`}>{score ?? '—'}</span>
      </div>
    </div>
  )
}

// ─── Skill bar ────────────────────────────────────────────────────────────────

const SKILL_META = {
  pronunciation: { label: 'Pronunciation', icon: <Volume2 size={13} /> },
  grammar:       { label: 'Grammar',       icon: <MessageSquare size={13} /> },
  fluency:       { label: 'Fluency',        icon: <Mic size={13} /> },
  vocabulary:    { label: 'Vocabulary',     icon: <BookOpen size={13} /> },
  coherence:     { label: 'Coherence',      icon: <BarChart2 size={13} /> },
}

function SkillBar({ skill, score }) {
  const meta = SKILL_META[skill] || { label: skill, icon: null }
  return (
    <div className="flex items-center gap-3">
      <div className="flex items-center gap-1.5 w-32 shrink-0 text-xs text-gray-400">
        <span className="text-gray-500">{meta.icon}</span>
        {meta.label}
      </div>
      <div className="flex-1 h-2 rounded-full bg-surface-700 overflow-hidden">
        <div
          className="h-full rounded-full transition-all duration-500"
          style={{ width: `${score || 0}%`, backgroundColor: scoreColor(score) }}
        />
      </div>
      <span className="text-xs text-gray-400 w-8 text-right">{score ?? '—'}</span>
    </div>
  )
}

// ─── Evaluation drawer ────────────────────────────────────────────────────────

function EvalDrawer({ evalData, onClose }) {
  const {
    overall_score,
    skills = {},
    grammar_corrections = [],
    pronunciation_feedback = [],
    vocabulary_recommendations = [],
    strengths = [],
    weaknesses = [],
    suggestions = [],
    metrics = {},
    conversation_title,
    created_at,
    level,
  } = evalData

  return (
    <motion.div
      key="drawer-backdrop"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex justify-end"
      style={{ background: 'rgba(0,0,0,0.6)' }}
      onClick={onClose}
    >
      <motion.div
        key="drawer"
        initial={{ x: '100%' }}
        animate={{ x: 0 }}
        exit={{ x: '100%' }}
        transition={{ type: 'spring', damping: 30, stiffness: 300 }}
        className="relative bg-surface-900 border-l border-surface-700 w-full max-w-xl h-full overflow-y-auto shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drawer header */}
        <div className="sticky top-0 z-10 flex items-center justify-between px-5 py-4 bg-surface-900 border-b border-surface-700">
          <div className="min-w-0">
            <p className="text-xs text-gray-500 uppercase tracking-wide">Evaluation report</p>
            <h2 className="text-sm font-semibold text-white truncate max-w-xs">
              {conversation_title || 'Session'}
            </h2>
            <p className="text-xs text-gray-500 mt-0.5">{fmtDate(created_at)}</p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl text-gray-500 hover:text-white hover:bg-surface-700 transition-all"
          >
            <X size={18} />
          </button>
        </div>

        <div className="px-5 py-6 space-y-7">
          {/* Overall score */}
          <div className="flex items-center gap-5">
            <ScoreRing score={overall_score} size={80} fontSize="text-2xl" />
            <div>
              <p className="text-xs text-gray-500 uppercase tracking-wide mb-1">Overall score</p>
              <p className="text-3xl font-bold text-white">{overall_score ?? '—'}</p>
              {level && (
                <span className={`badge ${levelBadgeClass(level)} mt-1`}>
                  {level.charAt(0).toUpperCase() + level.slice(1)}
                </span>
              )}
            </div>
          </div>

          {/* Skill scores */}
          {Object.keys(skills).length > 0 && (
            <div>
              <h3 className="text-sm font-semibold text-white mb-3">Skill Scores</h3>
              <div className="space-y-2.5">
                {['pronunciation', 'grammar', 'fluency', 'vocabulary', 'coherence'].map((key) => {
                  const val = skills[key]
                  const score = typeof val === 'object' ? val?.score : val
                  return <SkillBar key={key} skill={key} score={score} />
                })}
              </div>
            </div>
          )}

          {/* Metrics */}
          {Object.keys(metrics).length > 0 && (
            <div>
              <h3 className="text-sm font-semibold text-white mb-3">Session Metrics</h3>
              <div className="grid grid-cols-2 gap-3">
                {metrics.wpm !== undefined && (
                  <div className="bg-surface-800 border border-surface-600 rounded-xl px-3 py-2.5">
                    <p className="text-xs text-gray-500">Words per minute</p>
                    <p className="text-lg font-bold text-white">{metrics.wpm}</p>
                  </div>
                )}
                {metrics.filler_words !== undefined && (
                  <div className="bg-surface-800 border border-surface-600 rounded-xl px-3 py-2.5">
                    <p className="text-xs text-gray-500">Filler words</p>
                    <p className="text-lg font-bold text-white">{metrics.filler_words}</p>
                  </div>
                )}
                {metrics.repeated_words !== undefined && (
                  <div className="bg-surface-800 border border-surface-600 rounded-xl px-3 py-2.5">
                    <p className="text-xs text-gray-500">Repeated words</p>
                    <p className="text-lg font-bold text-white">{metrics.repeated_words}</p>
                  </div>
                )}
                {metrics.avg_sentence_length !== undefined && (
                  <div className="bg-surface-800 border border-surface-600 rounded-xl px-3 py-2.5">
                    <p className="text-xs text-gray-500">Avg. sentence length</p>
                    <p className="text-lg font-bold text-white">{metrics.avg_sentence_length} words</p>
                  </div>
                )}
                {metrics.vocabulary_diversity !== undefined && (
                  <div className="bg-surface-800 border border-surface-600 rounded-xl px-3 py-2.5">
                    <p className="text-xs text-gray-500">Vocabulary diversity</p>
                    <p className="text-lg font-bold text-white">{metrics.vocabulary_diversity}%</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Grammar corrections */}
          {grammar_corrections.length > 0 && (
            <div>
              <h3 className="text-sm font-semibold text-white mb-3">Grammar Corrections</h3>
              <div className="space-y-3">
                {grammar_corrections.map((c, i) => (
                  <div key={i} className="bg-surface-800 border border-surface-600 rounded-xl p-3 space-y-1.5">
                    <div className="flex items-start gap-2 text-xs">
                      <XCircle size={13} className="text-red-400 mt-0.5 shrink-0" />
                      <span className="text-red-300 line-through">{c.original}</span>
                    </div>
                    <div className="flex items-start gap-2 text-xs">
                      <CheckCircle size={13} className="text-green-400 mt-0.5 shrink-0" />
                      <span className="text-green-300">{c.corrected}</span>
                    </div>
                    {c.explanation && (
                      <p className="text-xs text-gray-500 pl-5">{c.explanation}</p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Pronunciation feedback */}
          {pronunciation_feedback.length > 0 && (
            <div>
              <h3 className="text-sm font-semibold text-white mb-3">Pronunciation Feedback</h3>
              <div className="space-y-2">
                {pronunciation_feedback.map((p, i) => (
                  <div key={i} className="flex items-start gap-2 text-sm bg-surface-800 border border-surface-600 rounded-xl px-3 py-2.5">
                    <Volume2 size={13} className="text-brand-400 mt-0.5 shrink-0" />
                    <div>
                      {typeof p === 'string' ? (
                        <p className="text-gray-300">{p}</p>
                      ) : (
                        <>
                          {p.word && <span className="font-mono text-brand-300 text-xs">{p.word}</span>}
                          {p.feedback && <p className="text-gray-400 text-xs mt-0.5">{p.feedback}</p>}
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Vocabulary recommendations */}
          {vocabulary_recommendations.length > 0 && (
            <div>
              <h3 className="text-sm font-semibold text-white mb-3">Vocabulary Suggestions</h3>
              <div className="space-y-2">
                {vocabulary_recommendations.map((v, i) => (
                  <div key={i} className="flex items-start gap-2 text-sm bg-surface-800 border border-surface-600 rounded-xl px-3 py-2.5">
                    <BookOpen size={13} className="text-purple-400 mt-0.5 shrink-0" />
                    <p className="text-gray-300">
                      {typeof v === 'string' ? v : (v.suggestion || v.word || JSON.stringify(v))}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Strengths */}
          {strengths.length > 0 && (
            <div>
              <h3 className="text-sm font-semibold text-white mb-3">Strengths</h3>
              <ul className="space-y-1.5">
                {strengths.map((s, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm text-gray-300">
                    <CheckCircle size={13} className="text-green-400 mt-0.5 shrink-0" />
                    {s}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Weaknesses */}
          {weaknesses.length > 0 && (
            <div>
              <h3 className="text-sm font-semibold text-white mb-3">Areas to improve</h3>
              <ul className="space-y-1.5">
                {weaknesses.map((w, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm text-gray-300">
                    <XCircle size={13} className="text-red-400 mt-0.5 shrink-0" />
                    {w}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Suggestions */}
          {suggestions.length > 0 && (
            <div>
              <h3 className="text-sm font-semibold text-white mb-3">Suggestions</h3>
              <ul className="space-y-1.5">
                {suggestions.map((s, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm text-gray-300">
                    <Lightbulb size={13} className="text-yellow-400 mt-0.5 shrink-0" />
                    {s}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </motion.div>
    </motion.div>
  )
}

// ─── Session row / card ────────────────────────────────────────────────────────

function SessionCard({ session, onViewReport, onDelete }) {
  const [confirmDelete, setConfirmDelete] = useState(false)
  const { id, conversation_title, title, created_at, duration_seconds, level, scenario, overall_score } = session

  const displayTitle = conversation_title || title || 'Speaking session'

  return (
    <div className="card flex items-center gap-4 group">
      {/* Score ring */}
      <ScoreRing score={overall_score} size={52} fontSize="text-sm" />

      {/* Info */}
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-white truncate">{displayTitle}</p>
        <div className="flex items-center flex-wrap gap-2 mt-1">
          <span className="flex items-center gap-1 text-xs text-gray-500">
            <Calendar size={11} />
            {fmtDate(created_at)}
          </span>
          <span className="flex items-center gap-1 text-xs text-gray-500">
            <Clock size={11} />
            {fmtDuration(duration_seconds)}
          </span>
          {level && (
            <span className={`badge ${levelBadgeClass(level)}`}>
              {level.charAt(0).toUpperCase() + level.slice(1)}
            </span>
          )}
          {scenario && (
            <span className="badge badge-purple">{scenario}</span>
          )}
        </div>
      </div>

      {/* Score badge — visible on larger screens */}
      <div className="hidden sm:block">
        <span className={scoreBadgeClass(overall_score)}>
          {overall_score ?? '—'}/100
        </span>
      </div>

      {/* Actions */}
      <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
        <button
          onClick={() => onViewReport(id)}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand-600/20 hover:bg-brand-600/40 text-brand-400 hover:text-brand-300 text-xs font-medium transition-all"
        >
          <Eye size={13} />
          Report
          <ChevronRight size={12} />
        </button>
        {confirmDelete ? (
          <div className="flex items-center gap-1">
            <button
              onClick={() => onDelete(id)}
              className="px-2 py-1.5 rounded-lg bg-red-600/30 hover:bg-red-600/50 text-red-400 text-xs font-medium transition-all"
            >
              Confirm
            </button>
            <button
              onClick={() => setConfirmDelete(false)}
              className="px-2 py-1.5 rounded-lg text-gray-500 hover:text-gray-300 text-xs transition-all"
            >
              Cancel
            </button>
          </div>
        ) : (
          <button
            onClick={() => setConfirmDelete(true)}
            className="p-1.5 rounded-lg text-gray-600 hover:text-red-400 hover:bg-red-900/20 transition-all"
            title="Delete session"
          >
            <Trash2 size={14} />
          </button>
        )}
      </div>
    </div>
  )
}

// ─── Loading skeleton ─────────────────────────────────────────────────────────

function Skeleton({ className = '' }) {
  return <div className={`bg-surface-700 rounded-xl animate-pulse ${className}`} />
}

// ─── Main page ────────────────────────────────────────────────────────────────

export default function HistoryPage() {
  const [sessions, setSessions] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const [openEvalId, setOpenEvalId] = useState(null)
  const [evalData, setEvalData] = useState(null)
  const [evalLoading, setEvalLoading] = useState(false)
  const [evalError, setEvalError] = useState(null)

  // Load history — backend returns [{ session: { id, title, ... }, overall_score, ... }]
  useEffect(() => {
    evaluation
      .history()
      .then((data) => {
        const raw = Array.isArray(data) ? data : []
        // Normalize each item so SessionCard always gets a flat object
        const list = raw.map((item) => {
          const s = item.session || item
          return {
            id: s.id,
            title: s.title || s.scenario_title || 'Speaking session',
            created_at: s.started_at || s.created_at,
            duration_seconds: s.duration_seconds,
            level: s.level,
            scenario: s.scenario_title || s.scenario_key,
            overall_score: item.overall_score ?? null,
          }
        })
        setSessions(list)
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false))
  }, [])

  // Load evaluation report
  const handleViewReport = useCallback(async (id) => {
    setOpenEvalId(id)
    setEvalData(null)
    setEvalError(null)
    setEvalLoading(true)
    try {
      const data = await evaluation.get(id)
      setEvalData(data)
    } catch (err) {
      setEvalError(err.message)
    } finally {
      setEvalLoading(false)
    }
  }, [])

  // Delete session
  const handleDelete = useCallback(async (id) => {
    try {
      await evaluation.delete(id)
      setSessions((prev) => prev.filter((s) => s.id !== id))
    } catch (err) {
      setError(err.message)
    }
  }, [])

  const handleCloseDrawer = () => {
    setOpenEvalId(null)
    setEvalData(null)
    setEvalError(null)
  }

  return (
    <div className="max-w-4xl mx-auto px-4 py-8 space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-white mb-1">Speaking History</h1>
        <p className="text-sm text-gray-400">Your completed speaking sessions and evaluation reports.</p>
      </div>

      {/* Error */}
      {error && (
        <div className="card flex items-start gap-3 text-red-300 border-red-900/30">
          <AlertCircle size={16} className="shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-medium">Could not load history</p>
            <p className="text-xs text-red-400 mt-0.5 opacity-70">
              {typeof error === 'string' && error.startsWith('[')
                ? 'Invalid session data. Try refreshing.'
                : error}
            </p>
          </div>
        </div>
      )}

      {/* Loading */}
      {loading && (
        <div className="space-y-3">
          {[...Array(5)].map((_, i) => (
            <Skeleton key={i} className="h-20" />
          ))}
        </div>
      )}

      {/* Empty state */}
      {!loading && sessions.length === 0 && !error && (
        <div className="text-center py-16">
          <Mic size={40} className="text-gray-600 mx-auto mb-4" />
          <p className="text-gray-400 font-medium mb-1">No sessions yet</p>
          <p className="text-sm text-gray-500">Complete a speaking session to see your history here.</p>
        </div>
      )}

      {/* Session list */}
      {!loading && sessions.length > 0 && (
        <div className="space-y-3">
          {sessions.map((session) => (
            <SessionCard
              key={session.id}
              session={session}
              onViewReport={handleViewReport}
              onDelete={handleDelete}
            />
          ))}
        </div>
      )}

      {/* Evaluation drawer */}
      <AnimatePresence>
        {openEvalId && (
          <>
            {evalLoading && (
              <motion.div
                key="drawer-loading"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-50 flex justify-end"
                style={{ background: 'rgba(0,0,0,0.6)' }}
                onClick={handleCloseDrawer}
              >
                <div className="bg-surface-900 border-l border-surface-700 w-full max-w-xl h-full flex items-center justify-center">
                  <div className="text-center">
                    <div className="w-10 h-10 rounded-full border-2 border-brand-500 border-t-transparent animate-spin mx-auto mb-3" />
                    <p className="text-gray-400 text-sm">Loading report…</p>
                  </div>
                </div>
              </motion.div>
            )}

            {evalError && (
              <motion.div
                key="drawer-error"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-50 flex justify-end"
                style={{ background: 'rgba(0,0,0,0.6)' }}
                onClick={handleCloseDrawer}
              >
                <div className="bg-surface-900 border-l border-surface-700 w-full max-w-xl h-full flex items-center justify-center p-6">
                  <div className="card border-red-900/30 text-center">
                    <AlertCircle size={28} className="text-red-400 mx-auto mb-3" />
                    <p className="text-red-300 font-medium mb-1">Failed to load report</p>
                    <p className="text-sm text-red-400">{evalError}</p>
                    <button
                      onClick={handleCloseDrawer}
                      className="btn-secondary mt-4 mx-auto"
                    >
                      Close
                    </button>
                  </div>
                </div>
              </motion.div>
            )}

            {evalData && !evalLoading && !evalError && (
              <EvalDrawer evalData={evalData} onClose={handleCloseDrawer} />
            )}
          </>
        )}
      </AnimatePresence>
    </div>
  )
}
