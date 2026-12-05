import React, { useState, useEffect, useRef, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Search,
  Plus,
  Volume2,
  Trash2,
  X,
  Loader2,
  BookOpen,
  CheckCircle,
  BookMarked,
  AlertCircle,
} from 'lucide-react'
import { vocabulary, speech } from '../services/api'

// ─── Part-of-speech badge colors ─────────────────────────────────────────────

const POS_COLORS = {
  noun: 'bg-blue-500/15 text-blue-400 border-blue-500/25',
  verb: 'bg-green-500/15 text-green-400 border-green-500/25',
  adjective: 'bg-purple-500/15 text-purple-400 border-purple-500/25',
  adverb: 'bg-yellow-500/15 text-yellow-400 border-yellow-500/25',
  preposition: 'bg-pink-500/15 text-pink-400 border-pink-500/25',
  conjunction: 'bg-orange-500/15 text-orange-400 border-orange-500/25',
  interjection: 'bg-teal-500/15 text-teal-400 border-teal-500/25',
  pronoun: 'bg-indigo-500/15 text-indigo-400 border-indigo-500/25',
  default: 'bg-gray-500/15 text-gray-400 border-gray-500/25',
}

function posBadgeClass(pos) {
  if (!pos) return POS_COLORS.default
  return POS_COLORS[pos.toLowerCase()] || POS_COLORS.default
}

// ─── TTS helper ───────────────────────────────────────────────────────────────

async function playWord(word) {
  try {
    const res = await speech.synthesize({ text: word, voice: 'nova' })
    if (!res.ok) return
    const blob = await res.blob()
    const url = URL.createObjectURL(blob)
    const audio = new Audio(url)
    audio.onended = () => URL.revokeObjectURL(url)
    audio.play()
  } catch {
    // fail silently
  }
}

// ─── Word Card ────────────────────────────────────────────────────────────────

function WordCard({ word, onStatusToggle, onDelete }) {
  const [ttsLoading, setTtsLoading] = useState(false)
  const [hovered, setHovered] = useState(false)

  const synonyms = Array.isArray(word.synonyms)
    ? word.synonyms
    : typeof word.synonyms === 'string'
    ? word.synonyms.split(',').map((s) => s.trim()).filter(Boolean)
    : []

  const antonyms = Array.isArray(word.antonyms)
    ? word.antonyms
    : typeof word.antonyms === 'string'
    ? word.antonyms.split(',').map((s) => s.trim()).filter(Boolean)
    : []

  async function handlePlay(e) {
    e.stopPropagation()
    setTtsLoading(true)
    await playWord(word.word)
    setTtsLoading(false)
  }

  const isLearned = word.status === 'learned'

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.95 }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className="bg-[#111111] border border-[#212121] hover:border-[#2a2a2a] rounded-2xl p-5 relative group transition-all"
    >
      {/* Delete button */}
      <AnimatePresence>
        {hovered && (
          <motion.button
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.8 }}
            onClick={() => onDelete(word.id)}
            className="absolute top-3 right-3 p-1.5 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 hover:bg-red-500/20 transition-all"
          >
            <Trash2 size={13} />
          </motion.button>
        )}
      </AnimatePresence>

      {/* Word + pronunciation */}
      <div className="flex items-start gap-2 mb-1 pr-8">
        <h3 className="text-white font-bold text-xl leading-tight">{word.word}</h3>
      </div>

      <div className="flex items-center gap-2 mb-3">
        {word.pronunciation && (
          <span className="text-gray-500 text-sm font-mono">{word.pronunciation}</span>
        )}
        <button
          onClick={handlePlay}
          className="p-1 rounded-md text-gray-600 hover:text-blue-400 hover:bg-blue-500/10 transition-all"
          title="Listen"
        >
          {ttsLoading ? <Loader2 size={14} className="animate-spin" /> : <Volume2 size={14} />}
        </button>
        {word.part_of_speech && (
          <span className={`text-xs px-2 py-0.5 rounded-full border font-medium ${posBadgeClass(word.part_of_speech)}`}>
            {word.part_of_speech}
          </span>
        )}
      </div>

      {/* Meaning */}
      {word.meaning && (
        <p className="text-gray-200 text-sm leading-relaxed mb-2">{word.meaning}</p>
      )}

      {/* Example */}
      {word.example && (
        <p className="text-gray-500 text-sm italic mb-3">"{word.example}"</p>
      )}

      {/* Synonyms */}
      {synonyms.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mb-2">
          <span className="text-xs text-gray-600 self-center">Syn:</span>
          {synonyms.map((s) => (
            <span key={s} className="text-xs px-2 py-0.5 bg-[#1a1a1a] border border-[#212121] text-gray-400 rounded-full">
              {s}
            </span>
          ))}
        </div>
      )}

      {/* Antonyms */}
      {antonyms.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mb-4">
          <span className="text-xs text-gray-600 self-center">Ant:</span>
          {antonyms.map((a) => (
            <span key={a} className="text-xs px-2 py-0.5 bg-red-500/10 border border-red-500/20 text-red-400 rounded-full">
              {a}
            </span>
          ))}
        </div>
      )}

      {/* Status toggle */}
      <button
        onClick={() => onStatusToggle(word.id, isLearned ? 'learning' : 'learned')}
        className={`flex items-center gap-2 text-xs font-semibold px-3 py-1.5 rounded-lg border transition-all ${
          isLearned
            ? 'bg-green-500/10 border-green-500/25 text-green-400 hover:bg-green-500/20'
            : 'bg-[#1a1a1a] border-[#212121] text-gray-500 hover:border-[#2a2a2a] hover:text-white'
        }`}
      >
        {isLearned ? (
          <>
            <CheckCircle size={12} />
            Learned
          </>
        ) : (
          <>
            <BookMarked size={12} />
            Learning
          </>
        )}
      </button>
    </motion.div>
  )
}

// ─── Add Word Drawer ──────────────────────────────────────────────────────────

function AddWordDrawer({ onClose, onSaved }) {
  const [wordInput, setWordInput] = useState('')
  const [looking, setLooking] = useState(false)
  const [form, setForm] = useState({
    meaning: '',
    pronunciation: '',
    part_of_speech: '',
    synonyms: '',
    example: '',
  })
  const [lookupError, setLookupError] = useState('')
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')

  async function handleLookup() {
    if (!wordInput.trim()) return
    setLookupError('')
    setLooking(true)
    try {
      const data = await vocabulary.lookup({ word: wordInput.trim() })
      setForm({
        meaning: data?.meaning || data?.definition || '',
        pronunciation: data?.pronunciation || data?.ipa || '',
        part_of_speech: data?.part_of_speech || data?.pos || '',
        synonyms: Array.isArray(data?.synonyms)
          ? data.synonyms.join(', ')
          : data?.synonyms || '',
        example: data?.example || '',
      })
    } catch (err) {
      setLookupError(err.message || 'Word not found')
    } finally {
      setLooking(false)
    }
  }

  async function handleSave() {
    if (!wordInput.trim()) return
    setSaveError('')
    setSaving(true)
    try {
      const payload = {
        word: wordInput.trim(),
        ...form,
        synonyms: form.synonyms
          ? form.synonyms.split(',').map((s) => s.trim()).filter(Boolean)
          : [],
        status: 'learning',
      }
      const saved = await vocabulary.save(payload)
      onSaved(saved)
      onClose()
    } catch (err) {
      setSaveError(err.message || 'Failed to save')
    } finally {
      setSaving(false)
    }
  }

  function field(label, key, placeholder, multiline = false) {
    return (
      <div>
        <label className="block text-xs font-medium text-gray-500 mb-1.5">{label}</label>
        {multiline ? (
          <textarea
            value={form[key]}
            onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
            placeholder={placeholder}
            rows={2}
            className="w-full bg-[#1a1a1a] border border-[#212121] focus:border-blue-600/50 rounded-xl px-3 py-2 text-sm text-white placeholder-gray-600 outline-none resize-none transition-colors"
          />
        ) : (
          <input
            type="text"
            value={form[key]}
            onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
            placeholder={placeholder}
            className="w-full bg-[#1a1a1a] border border-[#212121] focus:border-blue-600/50 rounded-xl px-3 py-2 text-sm text-white placeholder-gray-600 outline-none transition-colors"
          />
        )}
      </div>
    )
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex"
    >
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <motion.div
        initial={{ x: '100%' }}
        animate={{ x: 0 }}
        exit={{ x: '100%' }}
        transition={{ type: 'spring', damping: 28, stiffness: 300 }}
        className="relative ml-auto w-full max-w-md h-full bg-[#111111] border-l border-[#212121] flex flex-col overflow-y-auto"
      >
        {/* Header */}
        <div className="sticky top-0 bg-[#111111] border-b border-[#212121] px-6 py-4 flex items-center justify-between z-10">
          <div className="flex items-center gap-2">
            <BookOpen size={18} className="text-blue-400" />
            <h2 className="text-white font-semibold">Add Word</h2>
          </div>
          <button onClick={onClose} className="text-gray-500 hover:text-white transition-colors">
            <X size={20} />
          </button>
        </div>

        <div className="p-6 space-y-4 flex-1">
          {/* Word + lookup */}
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1.5">Word</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={wordInput}
                onChange={(e) => setWordInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleLookup()}
                placeholder="e.g. ephemeral"
                className="flex-1 bg-[#1a1a1a] border border-[#212121] focus:border-blue-600/50 rounded-xl px-3 py-2 text-sm text-white placeholder-gray-600 outline-none transition-colors"
              />
              <button
                onClick={handleLookup}
                disabled={looking || !wordInput.trim()}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-sm font-medium flex items-center gap-1.5 shrink-0 transition-all"
              >
                {looking ? <Loader2 size={14} className="animate-spin" /> : null}
                Look up
              </button>
            </div>
            {lookupError && (
              <p className="text-red-400 text-xs mt-1.5 flex items-center gap-1">
                <AlertCircle size={12} />
                {lookupError}
              </p>
            )}
          </div>

          {field('Meaning / Definition', 'meaning', 'What does it mean?', true)}
          {field('Pronunciation (IPA)', 'pronunciation', 'e.g. /ɪˈfɛm.ər.əl/')}
          {field('Part of Speech', 'part_of_speech', 'noun, verb, adjective…')}
          {field('Synonyms (comma-separated)', 'synonyms', 'e.g. fleeting, transient')}
          {field('Example Sentence', 'example', 'Use it in a sentence…', true)}

          {saveError && (
            <p className="text-red-400 text-sm bg-red-500/10 border border-red-500/20 rounded-xl px-3 py-2 flex items-center gap-2">
              <AlertCircle size={14} />
              {saveError}
            </p>
          )}
        </div>

        <div className="p-6 border-t border-[#212121] flex gap-3">
          <button
            onClick={onClose}
            className="flex-1 py-2.5 rounded-xl border border-[#212121] text-gray-400 hover:text-white transition-all text-sm font-medium"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={saving || !wordInput.trim()}
            className="flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-all"
          >
            {saving && <Loader2 size={14} className="animate-spin" />}
            Save Word
          </button>
        </div>
      </motion.div>
    </motion.div>
  )
}

// ─── Main Page ────────────────────────────────────────────────────────────────

const FILTER_TABS = [
  { key: 'all', label: 'All' },
  { key: 'learning', label: 'Learning' },
  { key: 'learned', label: 'Learned' },
]

export default function VocabularyPage() {
  const [words, setWords] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('all')
  const [showAdd, setShowAdd] = useState(false)

  // Debounced search
  const searchTimer = useRef(null)

  const fetchWords = useCallback(async (q = '') => {
    setLoading(true)
    setError('')
    try {
      const data = await vocabulary.list(q)
      setWords(Array.isArray(data) ? data : data?.words || [])
    } catch (err) {
      setError(err.message || 'Failed to load vocabulary')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchWords()
  }, [fetchWords])

  function handleSearchChange(e) {
    const q = e.target.value
    setSearch(q)
    clearTimeout(searchTimer.current)
    searchTimer.current = setTimeout(() => fetchWords(q), 350)
  }

  async function handleStatusToggle(id, newStatus) {
    setWords((prev) =>
      prev.map((w) => (w.id === id ? { ...w, status: newStatus } : w))
    )
    try {
      await vocabulary.status(id, { status: newStatus })
    } catch {
      // revert
      setWords((prev) =>
        prev.map((w) =>
          w.id === id ? { ...w, status: newStatus === 'learned' ? 'learning' : 'learned' } : w
        )
      )
    }
  }

  async function handleDelete(id) {
    setWords((prev) => prev.filter((w) => w.id !== id))
    try {
      await vocabulary.delete(id)
    } catch {
      // best-effort; already removed from UI
    }
  }

  function handleSaved(saved) {
    setWords((prev) => [saved, ...prev])
  }

  const filtered = words.filter((w) => {
    if (filter === 'all') return true
    return w.status === filter
  })

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="min-h-screen bg-[#0a0a0a] text-white"
    >
      <div className="max-w-6xl mx-auto px-4 py-10">
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-3xl font-bold text-white">Vocabulary</h1>
            <p className="text-gray-400 mt-1">Build and manage your word bank</p>
          </div>
          <button
            onClick={() => setShowAdd(true)}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-sm transition-all"
          >
            <Plus size={16} />
            Add Word
          </button>
        </div>

        {/* Search bar */}
        <div className="relative mb-5">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-500" />
          <input
            type="text"
            value={search}
            onChange={handleSearchChange}
            placeholder="Search words…"
            className="w-full bg-[#111111] border border-[#212121] focus:border-blue-600/50 rounded-xl pl-10 pr-4 py-2.5 text-sm text-white placeholder-gray-600 outline-none transition-colors"
          />
        </div>

        {/* Filter tabs */}
        <div className="flex gap-1 mb-7 bg-[#111111] border border-[#212121] rounded-xl p-1 w-fit">
          {FILTER_TABS.map((tab) => (
            <button
              key={tab.key}
              onClick={() => setFilter(tab.key)}
              className={`px-4 py-1.5 rounded-lg text-sm font-medium transition-all ${
                filter === tab.key
                  ? 'bg-blue-600 text-white'
                  : 'text-gray-500 hover:text-white'
              }`}
            >
              {tab.label}
              {tab.key !== 'all' && (
                <span className="ml-1.5 text-xs opacity-60">
                  ({words.filter((w) => w.status === tab.key).length})
                </span>
              )}
              {tab.key === 'all' && (
                <span className="ml-1.5 text-xs opacity-60">({words.length})</span>
              )}
            </button>
          ))}
        </div>

        {/* Grid */}
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="bg-[#111111] border border-[#212121] rounded-2xl h-52 animate-pulse" />
            ))}
          </div>
        ) : error ? (
          <div className="text-center py-16 text-red-400 flex flex-col items-center gap-3">
            <AlertCircle size={28} />
            <p>{error}</p>
            <button
              onClick={() => fetchWords(search)}
              className="px-4 py-2 rounded-xl bg-[#1a1a1a] border border-[#212121] text-gray-400 hover:text-white text-sm transition-all"
            >
              Retry
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-20 text-gray-600 flex flex-col items-center gap-3">
            <BookOpen size={40} className="opacity-30" />
            <p className="text-sm">
              {filter !== 'all'
                ? `No ${filter} words yet`
                : search
                ? 'No words match your search'
                : 'Your vocabulary list is empty'}
            </p>
            {filter === 'all' && !search && (
              <button
                onClick={() => setShowAdd(true)}
                className="mt-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium transition-all flex items-center gap-2"
              >
                <Plus size={14} />
                Add your first word
              </button>
            )}
          </div>
        ) : (
          <motion.div
            layout
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
          >
            <AnimatePresence>
              {filtered.map((word) => (
                <WordCard
                  key={word.id}
                  word={word}
                  onStatusToggle={handleStatusToggle}
                  onDelete={handleDelete}
                />
              ))}
            </AnimatePresence>
          </motion.div>
        )}
      </div>

      {/* Add Word Drawer */}
      <AnimatePresence>
        {showAdd && (
          <AddWordDrawer onClose={() => setShowAdd(false)} onSaved={handleSaved} />
        )}
      </AnimatePresence>
    </motion.div>
  )
}
