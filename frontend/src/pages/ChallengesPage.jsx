import React, { useState, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Flame,
  Mic,
  CheckCircle,
  Clock,
  X,
  Loader2,
  AlertCircle,
  Trophy,
  BookOpen,
  Volume2,
  MessageSquare,
  Layers,
  Star,
} from 'lucide-react'
import { challenges } from '../services/api'

// ─── Skill config ─────────────────────────────────────────────────────────────

const SKILL_CONFIG = {
  grammar: {
    color: 'bg-blue-500/15 text-blue-400 border-blue-500/25',
    icon: BookOpen,
    gradient: 'from-blue-600/20 to-blue-900/10',
  },
  pronunciation: {
    color: 'bg-purple-500/15 text-purple-400 border-purple-500/25',
    icon: Volume2,
    gradient: 'from-purple-600/20 to-purple-900/10',
  },
  vocabulary: {
    color: 'bg-yellow-500/15 text-yellow-400 border-yellow-500/25',
    icon: Star,
    gradient: 'from-yellow-600/20 to-yellow-900/10',
  },
  fluency: {
    color: 'bg-green-500/15 text-green-400 border-green-500/25',
    icon: Mic,
    gradient: 'from-green-600/20 to-green-900/10',
  },
  coherence: {
    color: 'bg-orange-500/15 text-orange-400 border-orange-500/25',
    icon: Layers,
    gradient: 'from-orange-600/20 to-orange-900/10',
  },
  default: {
    color: 'bg-gray-500/15 text-gray-400 border-gray-500/25',
    icon: MessageSquare,
    gradient: 'from-gray-600/20 to-gray-900/10',
  },
}

function skillConf(skill) {
  return SKILL_CONFIG[(skill || '').toLowerCase()] || SKILL_CONFIG.default
}

// ─── Complete Challenge Modal ─────────────────────────────────────────────────

function ChallengeModal({ challenge, onClose, onCompleted }) {
  const [response, setResponse] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState(null)

  const conf = skillConf(challenge.skill)

  async function handleSubmit() {
    if (!response.trim()) return
    setError('')
    setSubmitting(true)
    try {
      const data = await challenges.complete({
        exercise_id: challenge.id,
        response_text: response.trim(),
      })
      setResult(data)
      onCompleted(data)
    } catch (err) {
      setError(err.message || 'Submission failed')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="absolute inset-0 bg-black/70 backdrop-blur-sm"
        onClick={result ? onClose : undefined}
      />

      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 16 }}
        transition={{ duration: 0.2 }}
        className="relative z-10 w-full max-w-lg bg-[#111111] border border-[#212121] rounded-2xl overflow-hidden"
      >
        {/* Header */}
        <div className={`px-6 py-4 bg-gradient-to-r ${conf.gradient} border-b border-[#212121] flex items-center justify-between`}>
          <div>
            <span className={`text-xs px-2 py-0.5 rounded-full border font-semibold ${conf.color}`}>
              {challenge.skill}
            </span>
            <h2 className="text-white font-semibold mt-1">{challenge.title}</h2>
          </div>
          <button onClick={onClose} className="text-gray-500 hover:text-white transition-colors">
            <X size={20} />
          </button>
        </div>

        <div className="px-6 py-5 max-h-[70vh] overflow-y-auto space-y-4">
          {!result ? (
            <>
              {/* Instructions */}
              {challenge.instructions && (
                <p className="text-gray-300 text-sm leading-relaxed">{challenge.instructions}</p>
              )}

              {/* Tasks */}
              {challenge.tasks?.length > 0 && (
                <ol className="space-y-2">
                  {challenge.tasks.map((task, i) => (
                    <li key={i} className="flex items-start gap-3 text-sm text-gray-300">
                      <span className="shrink-0 w-5 h-5 rounded-full bg-blue-600/20 border border-blue-600/30 text-blue-400 flex items-center justify-center text-xs font-bold mt-0.5">
                        {i + 1}
                      </span>
                      <span className="flex items-start gap-2">
                        <Mic size={13} className="text-gray-500 mt-0.5 shrink-0" />
                        {task}
                      </span>
                    </li>
                  ))}
                </ol>
              )}

              {/* Response area */}
              <div>
                <label className="block text-xs font-medium text-gray-500 mb-1.5">Your Response</label>
                <textarea
                  value={response}
                  onChange={(e) => setResponse(e.target.value)}
                  placeholder="Write your response here…"
                  rows={5}
                  className="w-full bg-[#1a1a1a] border border-[#212121] focus:border-blue-600/50 rounded-xl px-4 py-3 text-sm text-white placeholder-gray-600 outline-none resize-none transition-colors"
                />
              </div>

              {error && (
                <p className="text-red-400 text-sm bg-red-500/10 border border-red-500/20 rounded-xl px-3 py-2 flex items-center gap-2">
                  <AlertCircle size={14} />
                  {error}
                </p>
              )}
            </>
          ) : (
            /* Result view */
            <div className="space-y-4">
              <div className="bg-gradient-to-br from-blue-600/20 to-purple-600/10 border border-blue-500/20 rounded-2xl p-5 text-center">
                <Trophy size={28} className="text-yellow-400 mx-auto mb-2" />
                <p className="text-gray-400 text-sm">Your Score</p>
                <p className="text-5xl font-bold text-white mt-1">
                  {result?.score ?? result?.overall_score ?? '—'}
                </p>
                <p className="text-gray-500 text-xs mt-0.5">/ 100</p>
              </div>

              {result?.feedback && (
                <div>
                  <h3 className="text-gray-400 text-xs font-semibold uppercase tracking-wider mb-2">
                    Feedback
                  </h3>
                  <p className="text-gray-300 text-sm leading-relaxed bg-[#161616] border border-[#212121] rounded-xl p-4">
                    {result.feedback}
                  </p>
                </div>
              )}

              {result?.corrections?.length > 0 && (
                <div>
                  <h3 className="text-gray-400 text-xs font-semibold uppercase tracking-wider mb-2">
                    Corrections
                  </h3>
                  <ul className="space-y-2">
                    {result.corrections.map((c, i) => (
                      <li key={i} className="bg-amber-500/10 border border-amber-500/20 rounded-xl px-3 py-2 text-sm text-amber-200">
                        {c}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t border-[#212121]">
          {!result ? (
            <div className="flex gap-3">
              <button
                onClick={onClose}
                className="flex-1 py-2.5 rounded-xl border border-[#212121] text-gray-400 hover:text-white text-sm font-medium transition-all"
              >
                Cancel
              </button>
              <button
                onClick={handleSubmit}
                disabled={!response.trim() || submitting}
                className="flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-all"
              >
                {submitting && <Loader2 size={14} className="animate-spin" />}
                Submit
              </button>
            </div>
          ) : (
            <button
              onClick={onClose}
              className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-sm transition-all"
            >
              Done
            </button>
          )}
        </div>
      </motion.div>
    </div>
  )
}

// ─── Today's Challenge Card ───────────────────────────────────────────────────

function TodayCard({ challenge, onComplete }) {
  const conf = skillConf(challenge.skill)
  const SkillIcon = conf.icon
  const isCompleted = challenge.status === 'completed' || challenge.completed

  return (
    <div className={`bg-[#111111] border border-[#212121] rounded-2xl overflow-hidden`}>
      <div className={`bg-gradient-to-br ${conf.gradient} px-6 py-5 border-b border-[#212121]`}>
        <div className="flex items-start justify-between">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className={`text-xs px-2.5 py-0.5 rounded-full border font-semibold ${conf.color} flex items-center gap-1.5`}>
                <SkillIcon size={11} />
                {challenge.skill}
              </span>
              {isCompleted && (
                <span className="text-xs px-2.5 py-0.5 rounded-full border font-semibold bg-green-500/15 text-green-400 border-green-500/25 flex items-center gap-1.5">
                  <CheckCircle size={11} />
                  Completed
                </span>
              )}
            </div>
            <h2 className="text-white font-bold text-xl leading-tight">{challenge.title}</h2>
          </div>
        </div>
      </div>

      <div className="px-6 py-5 space-y-5">
        {/* Instructions */}
        {challenge.instructions && (
          <p className="text-gray-300 text-sm leading-relaxed">{challenge.instructions}</p>
        )}

        {/* Tasks */}
        {challenge.tasks?.length > 0 && (
          <ol className="space-y-2.5">
            {challenge.tasks.map((task, i) => (
              <li key={i} className="flex items-start gap-3 text-sm text-gray-300">
                <span className="shrink-0 w-5 h-5 rounded-full bg-blue-600/20 border border-blue-600/30 text-blue-400 flex items-center justify-center text-xs font-bold mt-0.5">
                  {i + 1}
                </span>
                <span className="flex items-start gap-2 leading-relaxed">
                  <Mic size={13} className="text-gray-500 mt-0.5 shrink-0" />
                  {task}
                </span>
              </li>
            ))}
          </ol>
        )}

        {/* Completed info */}
        {isCompleted ? (
          <div className="bg-green-500/10 border border-green-500/20 rounded-xl p-4 space-y-2">
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-2 text-sm text-green-400 font-semibold">
                <Trophy size={16} />
                Score: {challenge.score ?? '—'} / 100
              </div>
              {challenge.completed_at && (
                <div className="flex items-center gap-1.5 text-xs text-gray-500">
                  <Clock size={11} />
                  {new Date(challenge.completed_at).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </div>
              )}
            </div>
            {challenge.feedback && (
              <p className="text-gray-400 text-sm leading-relaxed">{challenge.feedback}</p>
            )}
          </div>
        ) : (
          <button
            onClick={onComplete}
            className="px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-sm transition-all flex items-center gap-2"
          >
            <CheckCircle size={15} />
            Complete Challenge
          </button>
        )}
      </div>
    </div>
  )
}

// ─── History row ──────────────────────────────────────────────────────────────

function HistoryRow({ item }) {
  const conf = skillConf(item.skill)
  const SkillIcon = conf.icon
  const done = item.status === 'completed' || item.completed

  return (
    <div className="flex items-center gap-4 py-3 border-b border-[#1a1a1a] last:border-0">
      <div className={`w-8 h-8 rounded-lg ${conf.color.replace('text-', 'text-').split(' ').filter((c) => c.startsWith('bg-')).join(' ')} flex items-center justify-center shrink-0`}>
        <SkillIcon size={15} className={conf.color.split(' ').find((c) => c.startsWith('text-'))} />
      </div>

      <div className="flex-1 min-w-0">
        <p className="text-white text-sm font-medium truncate">{item.title}</p>
        <div className="flex items-center gap-2 mt-0.5">
          <span className={`text-xs px-1.5 py-0.5 rounded border ${conf.color}`}>
            {item.skill}
          </span>
          {item.date && (
            <span className="text-xs text-gray-600">
              {new Date(item.date).toLocaleDateString(undefined, {
                month: 'short',
                day: 'numeric',
              })}
            </span>
          )}
        </div>
      </div>

      <div className="shrink-0 flex items-center gap-3">
        {done ? (
          <>
            {item.score != null && (
              <span className="text-sm font-semibold text-white">{item.score}</span>
            )}
            <CheckCircle size={16} className="text-green-400" />
          </>
        ) : (
          <span className="text-xs text-gray-600 border border-[#212121] px-2 py-0.5 rounded-full">
            Pending
          </span>
        )}
      </div>
    </div>
  )
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function ChallengesPage() {
  const [today, setToday] = useState(null)
  const [history, setHistory] = useState([])
  const [loading, setLoading] = useState(true)
  const [historyLoading, setHistoryLoading] = useState(true)
  const [error, setError] = useState('')
  const [showModal, setShowModal] = useState(false)

  useEffect(() => {
    challenges
      .today()
      .then((data) => setToday(Array.isArray(data) ? data[0] : data))
      .catch((err) => setError(err.message || 'Failed to load challenge'))
      .finally(() => setLoading(false))

    challenges
      .history()
      .then((data) => setHistory(Array.isArray(data) ? data : data?.history || []))
      .catch(() => {})
      .finally(() => setHistoryLoading(false))
  }, [])

  function handleCompleted(result) {
    setToday((prev) =>
      prev
        ? {
            ...prev,
            status: 'completed',
            completed: true,
            score: result?.score ?? result?.overall_score,
            feedback: result?.feedback,
            completed_at: new Date().toISOString(),
          }
        : prev
    )
  }

  const streak = today?.streak ?? null

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="min-h-screen bg-[#0a0a0a] text-white"
    >
      <div className="max-w-3xl mx-auto px-4 py-10">
        {/* Page header */}
        <div className="flex items-start justify-between mb-8">
          <div>
            <h1 className="text-3xl font-bold text-white">Daily Challenge</h1>
            <p className="text-gray-400 mt-1">Complete today's challenge to maintain your streak</p>
          </div>

          {/* Streak counter */}
          {streak != null && (
            <div className="flex items-center gap-2 bg-[#111111] border border-orange-500/20 rounded-2xl px-5 py-3">
              <Flame size={22} className="text-orange-400" />
              <div>
                <p className="text-2xl font-bold text-white leading-tight">{streak}</p>
                <p className="text-xs text-gray-500 leading-tight">Day streak</p>
              </div>
            </div>
          )}
        </div>

        {/* Today's challenge */}
        <section className="mb-10">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-gray-500 mb-3">
            Today's Challenge
          </h2>

          {loading ? (
            <div className="bg-[#111111] border border-[#212121] rounded-2xl h-64 animate-pulse" />
          ) : error ? (
            <div className="text-center py-12 text-red-400 flex flex-col items-center gap-3">
              <AlertCircle size={28} />
              <p>{error}</p>
            </div>
          ) : today ? (
            <TodayCard challenge={today} onComplete={() => setShowModal(true)} />
          ) : (
            <div className="text-center py-16 text-gray-600 bg-[#111111] border border-[#212121] rounded-2xl">
              <p className="text-sm">No challenge available today</p>
            </div>
          )}
        </section>

        {/* Challenge history */}
        <section>
          <h2 className="text-xs font-semibold uppercase tracking-wider text-gray-500 mb-3">
            Challenge History
          </h2>

          <div className="bg-[#111111] border border-[#212121] rounded-2xl px-5 py-2">
            {historyLoading ? (
              <div className="space-y-3 py-3">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="h-10 bg-[#1a1a1a] rounded-xl animate-pulse" />
                ))}
              </div>
            ) : history.length === 0 ? (
              <div className="text-center py-10 text-gray-600 text-sm">
                No challenge history yet
              </div>
            ) : (
              history.map((item, i) => <HistoryRow key={item.id || i} item={item} />)
            )}
          </div>
        </section>
      </div>

      {/* Complete Challenge Modal */}
      <AnimatePresence>
        {showModal && today && (
          <ChallengeModal
            challenge={today}
            onClose={() => setShowModal(false)}
            onCompleted={(result) => {
              handleCompleted(result)
              setShowModal(false)
            }}
          />
        )}
      </AnimatePresence>
    </motion.div>
  )
}
