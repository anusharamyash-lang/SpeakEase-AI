import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Sprout, TrendingUp, Crown, Check, Globe, Volume2 } from 'lucide-react'
import { auth } from '../services/api'
import { useAuth } from '../context/AuthContext'

// ─── Data ────────────────────────────────────────────────────────────────────

const LEVELS = [
  {
    id: 'beginner',
    label: 'Beginner',
    cefr: 'A1–A2',
    icon: <Sprout size={28} />,
    iconBg: 'bg-green-900/40',
    iconColor: 'text-green-400',
    borderActive: 'border-green-500/60 shadow-[0_0_20px_rgba(74,222,128,0.15)]',
    borderDefault: 'border-surface-600 hover:border-green-500/30',
    badgeClass: 'badge-green',
    description: 'Build basic English communication skills',
    features: [
      'Basic vocabulary (500–1 000 words)',
      'Simple sentence structures',
      'Everyday expressions',
      'Basic grammar correction',
      'Slow, clear AI speech',
    ],
    topics: ['Self-introduction', 'Family', 'Daily routine', 'Food', 'Travel'],
  },
  {
    id: 'intermediate',
    label: 'Intermediate',
    cefr: 'B1–B2',
    icon: <TrendingUp size={28} />,
    iconBg: 'bg-brand-900/40',
    iconColor: 'text-brand-400',
    borderActive: 'border-brand-500/60 shadow-[0_0_20px_rgba(59,130,246,0.2)]',
    borderDefault: 'border-surface-600 hover:border-brand-500/30',
    badgeClass: 'badge-blue',
    description: 'Improve natural everyday communication',
    features: [
      'Idioms & phrasal verbs',
      'Opinion & discussion questions',
      'Storytelling & narrative',
      'Natural expressions',
      'Nuanced grammar feedback',
    ],
    topics: ['Career', 'Technology', 'Social issues', 'Travel stories', 'Culture'],
  },
  {
    id: 'advanced',
    label: 'Advanced',
    cefr: 'C1–C2',
    icon: <Crown size={28} />,
    iconBg: 'bg-purple-900/40',
    iconColor: 'text-purple-400',
    borderActive: 'border-purple-500/60 shadow-[0_0_20px_rgba(168,85,247,0.2)]',
    borderDefault: 'border-surface-600 hover:border-purple-500/30',
    badgeClass: 'badge-purple',
    description: 'Professional and academic English mastery',
    features: [
      'Advanced & nuanced vocabulary',
      'Professional register',
      'Debate & argumentation',
      'Presentation & public speaking',
      'Intonation & prosody coaching',
    ],
    topics: ['Workplace negotiations', 'Academic writing', 'Formal register', 'Critical analysis'],
  },
]

const ACCENTS = [
  {
    id: 'american',
    label: 'American English',
    flag: '🇺🇸',
    description: 'Rhotic pronunciation, flapped /t/, and commonly used in US media and business.',
    examples: ['water → "wader"', 'car → with an R sound', "ask / can't → flat /æ/"],
  },
  {
    id: 'british',
    label: 'British English',
    flag: '🇬🇧',
    description: 'Non-rhotic vowels, more distinct /t/, and widely recognised in global contexts.',
    examples: ['water → with a clear T', 'car → no R after vowel', "ask / can't → broad /ɑː/"],
  },
]

// ─── Toast ───────────────────────────────────────────────────────────────────

function Toast({ message, onDone }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 20, scale: 0.95 }}
      onAnimationComplete={() => {
        const timer = setTimeout(onDone, 2200)
        return () => clearTimeout(timer)
      }}
      className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 bg-surface-700 border border-surface-500 text-white text-sm px-4 py-2.5 rounded-xl shadow-xl pointer-events-none"
    >
      <Check size={15} className="text-green-400 shrink-0" />
      {message}
    </motion.div>
  )
}

// ─── Level card ──────────────────────────────────────────────────────────────

function LevelCard({ level, isActive, onSelect, saving }) {
  return (
    <motion.button
      whileHover={{ y: -3 }}
      whileTap={{ scale: 0.98 }}
      onClick={() => onSelect(level.id)}
      disabled={saving}
      className={`relative flex flex-col items-start gap-4 p-5 rounded-2xl border text-left transition-all duration-200 w-full bg-surface-800 disabled:opacity-60 disabled:cursor-not-allowed ${
        isActive ? level.borderActive : level.borderDefault
      }`}
    >
      {isActive && (
        <span className={`absolute top-4 right-4 badge ${level.badgeClass}`}>
          Current level
        </span>
      )}

      <div className={`w-12 h-12 rounded-xl ${level.iconBg} flex items-center justify-center ${level.iconColor}`}>
        {level.icon}
      </div>

      <div>
        <h3 className="font-semibold text-white text-base">{level.label}</h3>
        <p className="text-xs text-gray-500 font-mono mt-0.5">{level.cefr}</p>
      </div>

      <p className="text-sm text-gray-400 leading-relaxed">{level.description}</p>

      <ul className="space-y-1.5 w-full">
        {level.features.map((f) => (
          <li key={f} className="flex items-start gap-2 text-xs text-gray-400">
            <Check size={12} className={`mt-0.5 shrink-0 ${level.iconColor}`} />
            {f}
          </li>
        ))}
      </ul>

      <div className="flex flex-wrap gap-1.5 mt-auto pt-2">
        {level.topics.map((t) => (
          <span
            key={t}
            className="text-xs px-2 py-0.5 rounded-full bg-surface-700 border border-surface-600 text-gray-400"
          >
            {t}
          </span>
        ))}
      </div>
    </motion.button>
  )
}

// ─── Accent card ─────────────────────────────────────────────────────────────

function AccentCard({ accent, isActive, onSelect, saving }) {
  return (
    <motion.button
      whileHover={{ y: -3 }}
      whileTap={{ scale: 0.98 }}
      onClick={() => onSelect(accent.id)}
      disabled={saving}
      className={`relative flex flex-col items-start gap-3 p-5 rounded-2xl border text-left transition-all duration-200 w-full bg-surface-800 disabled:opacity-60 disabled:cursor-not-allowed ${
        isActive
          ? 'border-brand-500/60 shadow-[0_0_20px_rgba(59,130,246,0.15)]'
          : 'border-surface-600 hover:border-brand-500/30'
      }`}
    >
      {isActive && (
        <span className="absolute top-4 right-4 badge badge-blue">Active</span>
      )}
      <div className="flex items-center gap-3">
        <span className="text-3xl" role="img" aria-label={accent.label}>
          {accent.flag}
        </span>
        <div>
          <h3 className="font-semibold text-white text-sm">{accent.label}</h3>
          <Volume2 size={12} className="text-gray-500 mt-0.5" />
        </div>
      </div>
      <p className="text-sm text-gray-400 leading-relaxed">{accent.description}</p>
      <ul className="space-y-1 mt-1">
        {accent.examples.map((e) => (
          <li key={e} className="text-xs text-gray-500 font-mono">{e}</li>
        ))}
      </ul>
    </motion.button>
  )
}

// ─── Main page ────────────────────────────────────────────────────────────────

export default function LevelsPage() {
  const { user, updateUser } = useAuth()
  const [saving, setSaving] = useState(false)
  const [toast, setToast] = useState(null)

  const currentLevel = user?.preferences?.level || user?.level || 'beginner'
  const currentAccent = user?.preferences?.accent || user?.accent || 'american'

  const handleSelectLevel = async (levelId) => {
    if (levelId === currentLevel || saving) return
    setSaving(true)
    try {
      await auth.updatePreferences({ level: levelId })
      updateUser({ preferences: { ...(user?.preferences ?? {}), level: levelId } })
      setToast(`Level updated to ${LEVELS.find((l) => l.id === levelId)?.label}`)
    } catch (err) {
      setToast(`Error: ${err.message}`)
    } finally {
      setSaving(false)
    }
  }

  const handleSelectAccent = async (accentId) => {
    if (accentId === currentAccent || saving) return
    setSaving(true)
    try {
      await auth.updatePreferences({ accent: accentId })
      updateUser({ preferences: { ...(user?.preferences ?? {}), accent: accentId } })
      setToast(`Accent updated to ${ACCENTS.find((a) => a.id === accentId)?.label}`)
    } catch (err) {
      setToast(`Error: ${err.message}`)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="max-w-5xl mx-auto px-4 py-8 space-y-10">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-white mb-1">Learning Level</h1>
        <p className="text-gray-400 text-sm">
          Choose the level that matches your current English ability. This shapes vocabulary, response speed, and feedback style.
        </p>
      </div>

      {/* Level cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {LEVELS.map((level) => (
          <LevelCard
            key={level.id}
            level={level}
            isActive={currentLevel === level.id}
            onSelect={handleSelectLevel}
            saving={saving}
          />
        ))}
      </div>

      {/* Accent section */}
      <div>
        <div className="flex items-center gap-2 mb-2">
          <Globe size={18} className="text-brand-400" />
          <h2 className="text-lg font-semibold text-white">English Accent</h2>
        </div>
        <p className="text-sm text-gray-400 mb-5">
          Select the accent for AI speech synthesis and pronunciation reference.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-2xl">
          {ACCENTS.map((accent) => (
            <AccentCard
              key={accent.id}
              accent={accent}
              isActive={currentAccent === accent.id}
              onSelect={handleSelectAccent}
              saving={saving}
            />
          ))}
        </div>
      </div>

      {/* Toast */}
      <AnimatePresence>
        {toast && <Toast key="toast" message={toast} onDone={() => setToast(null)} />}
      </AnimatePresence>
    </div>
  )
}
