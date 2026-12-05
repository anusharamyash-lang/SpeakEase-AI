import React, { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Briefcase,
  Presentation,
  UtensilsCrossed,
  Users,
  MessageSquare,
  Building2,
  X,
  ChevronRight,
  Loader2,
} from 'lucide-react'
import { roleplay } from '../services/api'

// ─── Local scenario config ───────────────────────────────────────────────────

const SCENARIO_CONFIG = {
  job_interview: {
    icon: Briefcase,
    gradient: 'from-blue-600/20 to-blue-900/10',
    border: 'border-blue-600/30',
    iconColor: 'text-blue-400',
    iconBg: 'bg-blue-500/10',
  },
  college_presentation: {
    icon: Presentation,
    gradient: 'from-purple-600/20 to-purple-900/10',
    border: 'border-purple-600/30',
    iconColor: 'text-purple-400',
    iconBg: 'bg-purple-500/10',
  },
  restaurant: {
    icon: UtensilsCrossed,
    gradient: 'from-amber-600/20 to-orange-900/10',
    border: 'border-amber-600/30',
    iconColor: 'text-amber-400',
    iconBg: 'bg-amber-500/10',
  },
  meeting_people: {
    icon: Users,
    gradient: 'from-green-600/20 to-green-900/10',
    border: 'border-green-600/30',
    iconColor: 'text-green-400',
    iconBg: 'bg-green-500/10',
  },
  group_discussion: {
    icon: MessageSquare,
    gradient: 'from-indigo-600/20 to-indigo-900/10',
    border: 'border-indigo-600/30',
    iconColor: 'text-indigo-400',
    iconBg: 'bg-indigo-500/10',
  },
  workplace: {
    icon: Building2,
    gradient: 'from-slate-600/20 to-slate-900/10',
    border: 'border-slate-600/30',
    iconColor: 'text-slate-300',
    iconBg: 'bg-slate-500/10',
  },
}

const FALLBACK_CONFIG = {
  icon: MessageSquare,
  gradient: 'from-gray-600/20 to-gray-900/10',
  border: 'border-gray-600/30',
  iconColor: 'text-gray-400',
  iconBg: 'bg-gray-500/10',
}

// ─── Option toggle helper ─────────────────────────────────────────────────────

function ToggleGroup({ options, value, onChange }) {
  return (
    <div className="flex gap-2 flex-wrap">
      {options.map((opt) => (
        <button
          key={opt.value}
          onClick={() => onChange(opt.value)}
          className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-all ${
            value === opt.value
              ? 'bg-blue-600 text-white'
              : 'bg-[#1a1a1a] text-gray-400 border border-[#212121] hover:border-[#2a2a2a] hover:text-white'
          }`}
        >
          {opt.label}
        </button>
      ))}
    </div>
  )
}

// ─── Setup Modal ──────────────────────────────────────────────────────────────

function SetupModal({ scenario, onClose, onStart }) {
  const [level, setLevel] = useState('intermediate')
  const [mode, setMode] = useState('voice')
  const [duration, setDuration] = useState(5)
  const [personality, setPersonality] = useState('friendly')
  const [accent, setAccent] = useState('american')
  const [correctionMode, setCorrectionMode] = useState('end')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const config = SCENARIO_CONFIG[scenario.key] || FALLBACK_CONFIG

  async function handleStart() {
    setError('')
    setLoading(true)
    try {
      await onStart({
        scenario_key: scenario.key,
        level,
        mode,
        duration_minutes: duration,
        personality,
        accent,
        correction_mode: correctionMode,
      })
    } catch (err) {
      setError(err.message || 'Failed to start session')
      setLoading(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="absolute inset-0 bg-black/70 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* Modal */}
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 16 }}
        transition={{ duration: 0.2 }}
        className="relative z-10 w-full max-w-lg bg-[#111111] border border-[#212121] rounded-2xl overflow-hidden"
      >
        {/* Header */}
        <div className={`px-6 py-4 bg-gradient-to-r ${config.gradient} border-b border-[#212121] flex items-center justify-between`}>
          <div className="flex items-center gap-3">
            <div className={`p-2 rounded-lg ${config.iconBg}`}>
              <config.icon size={18} className={config.iconColor} />
            </div>
            <div>
              <h2 className="text-white font-semibold">{scenario.title}</h2>
              <p className="text-gray-400 text-xs">{scenario.ai_role}</p>
            </div>
          </div>
          <button onClick={onClose} className="text-gray-500 hover:text-white transition-colors">
            <X size={20} />
          </button>
        </div>

        {/* Body */}
        <div className="px-6 py-5 space-y-5 max-h-[70vh] overflow-y-auto">
          {/* Level */}
          <div>
            <label className="block text-xs font-medium text-gray-400 uppercase tracking-wider mb-2">
              Level
            </label>
            <ToggleGroup
              options={[
                { value: 'beginner', label: 'Beginner' },
                { value: 'intermediate', label: 'Intermediate' },
                { value: 'advanced', label: 'Advanced' },
              ]}
              value={level}
              onChange={setLevel}
            />
          </div>

          {/* Mode */}
          <div>
            <label className="block text-xs font-medium text-gray-400 uppercase tracking-wider mb-2">
              Mode
            </label>
            <ToggleGroup
              options={[
                { value: 'text', label: '💬 Text' },
                { value: 'voice', label: '🎙️ Voice' },
              ]}
              value={mode}
              onChange={setMode}
            />
          </div>

          {/* Duration */}
          <div>
            <label className="block text-xs font-medium text-gray-400 uppercase tracking-wider mb-2">
              Duration
            </label>
            <ToggleGroup
              options={[
                { value: 3, label: '3 min' },
                { value: 5, label: '5 min' },
                { value: 10, label: '10 min' },
                { value: 15, label: '15 min' },
              ]}
              value={duration}
              onChange={setDuration}
            />
          </div>

          {/* AI Personality */}
          <div>
            <label className="block text-xs font-medium text-gray-400 uppercase tracking-wider mb-2">
              AI Personality
            </label>
            <ToggleGroup
              options={[
                { value: 'friendly', label: '😊 Friendly' },
                { value: 'professional', label: '💼 Professional' },
                { value: 'strict', label: '🎓 Strict' },
              ]}
              value={personality}
              onChange={setPersonality}
            />
          </div>

          {/* Accent */}
          <div>
            <label className="block text-xs font-medium text-gray-400 uppercase tracking-wider mb-2">
              Accent
            </label>
            <ToggleGroup
              options={[
                { value: 'british', label: '🇬🇧 British' },
                { value: 'american', label: '🇺🇸 American' },
              ]}
              value={accent}
              onChange={setAccent}
            />
          </div>

          {/* Correction Mode */}
          <div>
            <label className="block text-xs font-medium text-gray-400 uppercase tracking-wider mb-2">
              Correction Mode
            </label>
            <ToggleGroup
              options={[
                { value: 'during', label: 'During conversation' },
                { value: 'end', label: 'End of session' },
              ]}
              value={correctionMode}
              onChange={setCorrectionMode}
            />
          </div>

          {error && (
            <p className="text-red-400 text-sm bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">
              {error}
            </p>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-[#212121] flex gap-3">
          <button
            onClick={onClose}
            className="flex-1 py-2.5 rounded-xl text-gray-400 border border-[#212121] hover:border-[#2a2a2a] hover:text-white transition-all text-sm font-medium"
          >
            Cancel
          </button>
          <button
            onClick={handleStart}
            disabled={loading}
            className="flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-60 disabled:cursor-not-allowed text-white font-semibold transition-all text-sm flex items-center justify-center gap-2"
          >
            {loading ? (
              <>
                <Loader2 size={16} className="animate-spin" />
                Starting…
              </>
            ) : (
              'Start Role-Play'
            )}
          </button>
        </div>
      </motion.div>
    </div>
  )
}

// ─── Scenario Card ────────────────────────────────────────────────────────────

function ScenarioCard({ scenario, onSelect }) {
  const config = SCENARIO_CONFIG[scenario.key] || FALLBACK_CONFIG
  const IconComp = config.icon
  const practiceItems = scenario.practice_items || []
  const visible = practiceItems.slice(0, 3)
  const hidden = practiceItems.length - visible.length

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={{ y: -2 }}
      transition={{ duration: 0.2 }}
      className={`bg-[#111111] border ${config.border} rounded-2xl overflow-hidden flex flex-col group hover:border-opacity-60 transition-all`}
    >
      {/* Card header gradient */}
      <div className={`bg-gradient-to-br ${config.gradient} p-5 pb-4`}>
        <div className={`w-12 h-12 rounded-xl ${config.iconBg} flex items-center justify-center mb-3`}>
          <IconComp size={24} className={config.iconColor} />
        </div>
        <h3 className="text-white font-bold text-lg leading-tight">{scenario.title}</h3>
        <p className="text-gray-400 text-sm mt-0.5">{scenario.ai_role}</p>
      </div>

      {/* Card body */}
      <div className="p-5 flex flex-col flex-1">
        <p className="text-gray-300 text-sm leading-relaxed mb-4">{scenario.description}</p>

        {/* Practice items */}
        {visible.length > 0 && (
          <ul className="space-y-1.5 mb-4">
            {visible.map((item, i) => (
              <li key={i} className="flex items-start gap-2 text-sm text-gray-400">
                <ChevronRight size={14} className="mt-0.5 shrink-0 text-gray-600" />
                <span>{item}</span>
              </li>
            ))}
            {hidden > 0 && (
              <li className="text-xs text-gray-600 pl-5">+{hidden} more</li>
            )}
          </ul>
        )}

        <div className="mt-auto">
          <button
            onClick={() => onSelect(scenario)}
            className={`w-full py-2.5 rounded-xl bg-gradient-to-r ${config.gradient} border ${config.border} text-white font-semibold text-sm hover:opacity-80 transition-all flex items-center justify-center gap-2`}
          >
            Start Scenario
            <ChevronRight size={16} />
          </button>
        </div>
      </div>
    </motion.div>
  )
}

// ─── Fallback scenarios (shown while loading or on error) ────────────────────

const FALLBACK_SCENARIOS = [
  {
    key: 'job_interview',
    title: 'Job Interview',
    ai_role: 'HR Manager',
    description: 'Practice answering common interview questions and presenting yourself confidently.',
    practice_items: ['Tell me about yourself', 'Strengths and weaknesses', 'Situational questions'],
  },
  {
    key: 'college_presentation',
    title: 'College Presentation',
    ai_role: 'Professor',
    description: 'Deliver an academic presentation and handle Q&A from your professor.',
    practice_items: ['Clear structure', 'Academic vocabulary', 'Handling questions'],
  },
  {
    key: 'restaurant',
    title: 'At the Restaurant',
    ai_role: 'Waiter',
    description: 'Order food, ask about dishes, and navigate a restaurant conversation.',
    practice_items: ['Ordering food', 'Making special requests', 'Paying the bill'],
  },
  {
    key: 'meeting_people',
    title: 'Meeting New People',
    ai_role: 'New Acquaintance',
    description: 'Practice small talk, introductions, and social conversations.',
    practice_items: ['Self-introduction', 'Small talk topics', 'Polite exit phrases'],
  },
  {
    key: 'group_discussion',
    title: 'Group Discussion',
    ai_role: 'Discussion Moderator',
    description: 'Participate in a group debate, express opinions, and argue your point.',
    practice_items: ['Expressing opinions', 'Agreeing/disagreeing', 'Interrupting politely'],
  },
  {
    key: 'workplace',
    title: 'Workplace Scenarios',
    ai_role: 'Colleague / Manager',
    description: 'Handle everyday office communication, emails, and meetings.',
    practice_items: ['Meeting etiquette', 'Giving updates', 'Asking for clarification'],
  },
]

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function RoleplayPage() {
  const navigate = useNavigate()
  const [scenarios, setScenarios] = useState([])
  const [loading, setLoading] = useState(true)
  const [selectedScenario, setSelectedScenario] = useState(null)

  useEffect(() => {
    roleplay
      .scenarios()
      .then((data) => {
        const list = Array.isArray(data) ? data : data?.scenarios || []
        setScenarios(list.length ? list : FALLBACK_SCENARIOS)
      })
      .catch(() => setScenarios(FALLBACK_SCENARIOS))
      .finally(() => setLoading(false))
  }, [])

  async function handleStart(settings) {
    const data = await roleplay.start(settings)
    // API returns { session: { id, ... }, conversation: { id, ... }, opening: { ... } }
    const sessionId = data?.session?.id
    const conversationId = data?.conversation?.id

    if (!sessionId) throw new Error('No session ID returned. Please try again.')

    if (settings.mode === 'voice') {
      navigate('/live', {
        state: {
          session: data.session,
          conversation: data.conversation,
          scenario: selectedScenario,
          settings,
          scenario_key: settings.scenario_key,
        },
      })
    } else {
      navigate(`/roleplay/${sessionId}`, {
        state: {
          session: data.session,
          conversation: data.conversation,
          opening: data.opening,
          scenario: selectedScenario,
          settings,
        },
      })
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="min-h-screen bg-[#0a0a0a] text-white"
    >
      <div className="max-w-6xl mx-auto px-4 py-10">
        {/* Page header */}
        <div className="mb-10">
          <h1 className="text-3xl font-bold text-white">AI Role-Play</h1>
          <p className="text-gray-400 mt-1">Practice English in real-world situations</p>
        </div>

        {/* Grid */}
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className="bg-[#111111] border border-[#212121] rounded-2xl h-72 animate-pulse"
              />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {scenarios.map((scenario, i) => (
              <motion.div
                key={scenario.key}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.05 }}
              >
                <ScenarioCard scenario={scenario} onSelect={setSelectedScenario} />
              </motion.div>
            ))}
          </div>
        )}
      </div>

      {/* Setup Modal */}
      <AnimatePresence>
        {selectedScenario && (
          <SetupModal
            scenario={selectedScenario}
            onClose={() => setSelectedScenario(null)}
            onStart={handleStart}
          />
        )}
      </AnimatePresence>
    </motion.div>
  )
}
