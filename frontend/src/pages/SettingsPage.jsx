import React, { useState, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  User,
  Globe,
  Shield,
  Trash2,
  Loader2,
  CheckCircle,
  AlertCircle,
  X,
  Volume2,
  ChevronDown,
} from 'lucide-react'
import { auth } from '../services/api'
import { useAuth } from '../context/AuthContext'

// ─── Helpers ──────────────────────────────────────────────────────────────────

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

function Toggle({ checked, onChange, label, description }) {
  return (
    <div className="flex items-start gap-4">
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-white">{label}</p>
        {description && <p className="text-xs text-gray-500 mt-0.5 leading-relaxed">{description}</p>}
      </div>
      <button
        onClick={() => onChange(!checked)}
        className={`relative shrink-0 mt-0.5 w-10 h-5.5 rounded-full transition-colors focus:outline-none ${
          checked ? 'bg-blue-600' : 'bg-[#2a2a2a]'
        }`}
        style={{ height: '22px', width: '40px' }}
        role="switch"
        aria-checked={checked}
      >
        <span
          className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${
            checked ? 'translate-x-[18px]' : 'translate-x-0'
          }`}
        />
      </button>
    </div>
  )
}

function SectionCard({ title, icon: Icon, children }) {
  return (
    <div className="bg-[#111111] border border-[#212121] rounded-2xl overflow-hidden">
      <div className="px-6 py-4 border-b border-[#212121] flex items-center gap-2">
        <Icon size={16} className="text-gray-500" />
        <h2 className="text-white font-semibold text-sm">{title}</h2>
      </div>
      <div className="px-6 py-5 space-y-5">{children}</div>
    </div>
  )
}

function FormField({ label, children }) {
  return (
    <div>
      <label className="block text-xs font-medium text-gray-500 mb-1.5">{label}</label>
      {children}
    </div>
  )
}

function SaveBar({ status }) {
  return (
    <AnimatePresence>
      {status !== 'idle' && (
        <motion.div
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 4 }}
          className={`flex items-center gap-2 text-sm px-3 py-1.5 rounded-lg ${
            status === 'saving'
              ? 'text-gray-400'
              : status === 'saved'
              ? 'text-green-400'
              : 'text-red-400'
          }`}
        >
          {status === 'saving' && <Loader2 size={14} className="animate-spin" />}
          {status === 'saved' && <CheckCircle size={14} />}
          {status === 'error' && <AlertCircle size={14} />}
          {status === 'saving' ? 'Saving…' : status === 'saved' ? 'Saved' : 'Failed to save'}
        </motion.div>
      )}
    </AnimatePresence>
  )
}

// ─── Delete Data Modal ────────────────────────────────────────────────────────

function DeleteDataModal({ onClose, onConfirmed }) {
  const [confirmText, setConfirmText] = useState('')
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState('')

  async function handleDelete() {
    if (confirmText !== 'DELETE') return
    setError('')
    setDeleting(true)
    try {
      await auth.deleteData()
      onConfirmed()
    } catch (err) {
      setError(err.message || 'Deletion failed')
      setDeleting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="absolute inset-0 bg-black/70 backdrop-blur-sm"
        onClick={onClose}
      />

      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 12 }}
        transition={{ duration: 0.2 }}
        className="relative z-10 w-full max-w-md bg-[#111111] border border-red-500/30 rounded-2xl overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-[#212121] flex items-center justify-between bg-red-500/5">
          <div className="flex items-center gap-2">
            <Trash2 size={16} className="text-red-400" />
            <h2 className="text-white font-semibold">Delete All Learning Data</h2>
          </div>
          <button onClick={onClose} className="text-gray-500 hover:text-white transition-colors">
            <X size={20} />
          </button>
        </div>

        <div className="px-6 py-5 space-y-4">
          <div className="bg-red-500/10 border border-red-500/20 rounded-xl p-4">
            <p className="text-red-300 text-sm leading-relaxed">
              <strong>Warning:</strong> This will permanently delete all conversations, speaking
              sessions, vocabulary, and progress data. This action cannot be undone.
            </p>
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1.5">
              Type <span className="text-red-400 font-mono font-bold">DELETE</span> to confirm
            </label>
            <input
              type="text"
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              placeholder="DELETE"
              className="w-full bg-[#1a1a1a] border border-[#212121] focus:border-red-500/50 rounded-xl px-3 py-2 text-sm text-white placeholder-gray-700 outline-none transition-colors font-mono"
            />
          </div>

          {error && (
            <p className="text-red-400 text-sm bg-red-500/10 border border-red-500/20 rounded-xl px-3 py-2 flex items-center gap-2">
              <AlertCircle size={14} />
              {error}
            </p>
          )}
        </div>

        <div className="px-6 py-4 border-t border-[#212121] flex gap-3">
          <button
            onClick={onClose}
            className="flex-1 py-2.5 rounded-xl border border-[#212121] text-gray-400 hover:text-white text-sm font-medium transition-all"
          >
            Cancel
          </button>
          <button
            onClick={handleDelete}
            disabled={confirmText !== 'DELETE' || deleting}
            className="flex-1 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-40 disabled:cursor-not-allowed text-white font-semibold text-sm flex items-center justify-center gap-2 transition-all"
          >
            {deleting && <Loader2 size={14} className="animate-spin" />}
            Delete All Data
          </button>
        </div>
      </motion.div>
    </div>
  )
}

// ─── TTS voices ───────────────────────────────────────────────────────────────

const TTS_VOICES = [
  { value: 'alloy', label: 'Alloy' },
  { value: 'ash', label: 'Ash' },
  { value: 'coral', label: 'Coral' },
  { value: 'echo', label: 'Echo' },
  { value: 'fable', label: 'Fable' },
  { value: 'nova', label: 'Nova' },
  { value: 'onyx', label: 'Onyx' },
  { value: 'sage', label: 'Sage' },
  { value: 'shimmer', label: 'Shimmer' },
]

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function SettingsPage() {
  const { user, updateUser } = useAuth()

  // ── Profile state ──
  const [profile, setProfile] = useState({
    full_name: user?.full_name || '',
    email: user?.email || '',
    native_language: user?.native_language || '',
    recording_consent: user?.recording_consent ?? true,
  })
  const [profileStatus, setProfileStatus] = useState('idle') // idle | saving | saved | error

  // ── Preferences state ──
  const [prefs, setPrefs] = useState({
    level: user?.level || 'intermediate',
    accent: user?.accent || 'american',
    correction_mode: user?.correction_mode || 'end',
    personality: user?.personality || 'friendly',
    tts_voice: user?.tts_voice || 'nova',
    voice_gender: user?.voice_gender || 'female',
    captions: user?.captions ?? true,
  })
  const [prefsStatus, setPrefsStatus] = useState('idle')

  // ── Delete modal ──
  const [showDelete, setShowDelete] = useState(false)

  // Sync from user prop if it changes
  useEffect(() => {
    if (!user) return
    setProfile({
      full_name: user.full_name || '',
      email: user.email || '',
      native_language: user.native_language || '',
      recording_consent: user.recording_consent ?? true,
    })
    setPrefs({
      level: user.level || 'intermediate',
      accent: user.accent || 'american',
      correction_mode: user.correction_mode || 'end',
      personality: user.personality || 'friendly',
      tts_voice: user.tts_voice || 'nova',
      voice_gender: user.voice_gender || 'female',
      captions: user.captions ?? true,
    })
  }, [user])

  async function saveProfile() {
    setProfileStatus('saving')
    try {
      // eslint-disable-next-line no-unused-vars
      const { email: _email, ...body } = profile
      const updated = await auth.updateProfile(body)
      updateUser(updated || body)
      setProfileStatus('saved')
      setTimeout(() => setProfileStatus('idle'), 2500)
    } catch {
      setProfileStatus('error')
      setTimeout(() => setProfileStatus('idle'), 3000)
    }
  }

  async function savePrefs(newPrefs) {
    const toSave = newPrefs ?? prefs
    setPrefsStatus('saving')
    try {
      const updated = await auth.updatePreferences(toSave)
      updateUser(updated || toSave)
      setPrefsStatus('saved')
      setTimeout(() => setPrefsStatus('idle'), 2500)
    } catch {
      setPrefsStatus('error')
      setTimeout(() => setPrefsStatus('idle'), 3000)
    }
  }

  function updatePrefs(key, val) {
    const next = { ...prefs, [key]: val }
    setPrefs(next)
    savePrefs(next)
  }

  function handleDataDeleted() {
    setShowDelete(false)
    updateUser({})
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="min-h-screen bg-[#0a0a0a] text-white"
    >
      <div className="max-w-2xl mx-auto px-4 py-10 space-y-6">
        {/* Page header */}
        <div className="mb-2">
          <h1 className="text-3xl font-bold text-white">Settings</h1>
          <p className="text-gray-400 mt-1">Manage your profile and preferences</p>
        </div>

        {/* ── Profile section ── */}
        <SectionCard title="Profile" icon={User}>
          <FormField label="Full Name">
            <input
              type="text"
              value={profile.full_name}
              onChange={(e) => setProfile((p) => ({ ...p, full_name: e.target.value }))}
              placeholder="Your name"
              className="w-full bg-[#1a1a1a] border border-[#212121] focus:border-blue-600/50 rounded-xl px-3 py-2 text-sm text-white placeholder-gray-600 outline-none transition-colors"
            />
          </FormField>

          <FormField label="Email">
            <input
              type="email"
              value={profile.email}
              readOnly
              className="w-full bg-[#141414] border border-[#212121] rounded-xl px-3 py-2 text-sm text-gray-500 outline-none cursor-not-allowed"
            />
          </FormField>

          <FormField label="Native Language">
            <input
              type="text"
              value={profile.native_language}
              onChange={(e) => setProfile((p) => ({ ...p, native_language: e.target.value }))}
              placeholder="e.g. Spanish, Hindi, Mandarin"
              className="w-full bg-[#1a1a1a] border border-[#212121] focus:border-blue-600/50 rounded-xl px-3 py-2 text-sm text-white placeholder-gray-600 outline-none transition-colors"
            />
          </FormField>

          <Toggle
            checked={profile.recording_consent}
            onChange={(val) => setProfile((p) => ({ ...p, recording_consent: val }))}
            label="Recording Consent"
            description="Audio is processed in memory only. No recordings are stored permanently."
          />

          <div className="flex items-center justify-between pt-1">
            <SaveBar status={profileStatus} />
            <button
              onClick={saveProfile}
              disabled={profileStatus === 'saving'}
              className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white font-semibold text-sm flex items-center gap-2 transition-all"
            >
              {profileStatus === 'saving' && <Loader2 size={14} className="animate-spin" />}
              Save Profile
            </button>
          </div>
        </SectionCard>

        {/* ── Learning preferences ── */}
        <SectionCard title="Learning Preferences" icon={Globe}>
          {/* Level */}
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-2">Level</label>
            <ToggleGroup
              options={[
                { value: 'beginner', label: 'Beginner' },
                { value: 'intermediate', label: 'Intermediate' },
                { value: 'advanced', label: 'Advanced' },
              ]}
              value={prefs.level}
              onChange={(val) => updatePrefs('level', val)}
            />
          </div>

          {/* Accent */}
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-2">Accent</label>
            <ToggleGroup
              options={[
                { value: 'british', label: '🇬🇧 British' },
                { value: 'american', label: '🇺🇸 American' },
              ]}
              value={prefs.accent}
              onChange={(val) => updatePrefs('accent', val)}
            />
          </div>

          {/* Correction mode */}
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-2">Correction Mode</label>
            <ToggleGroup
              options={[
                { value: 'during', label: 'During conversation' },
                { value: 'end', label: 'End of session' },
              ]}
              value={prefs.correction_mode}
              onChange={(val) => updatePrefs('correction_mode', val)}
            />
          </div>

          {/* Default personality */}
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-2">Default AI Personality</label>
            <ToggleGroup
              options={[
                { value: 'friendly', label: '😊 Friendly' },
                { value: 'professional', label: '💼 Professional' },
                { value: 'strict', label: '🎓 Strict' },
              ]}
              value={prefs.personality}
              onChange={(val) => updatePrefs('personality', val)}
            />
          </div>

          {/* TTS voice */}
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-2 flex items-center gap-1.5">
              <Volume2 size={12} />
              Voice for Text-to-Speech
            </label>
            <div className="relative">
              <select
                value={prefs.tts_voice}
                onChange={(e) => updatePrefs('tts_voice', e.target.value)}
                className="w-full appearance-none bg-[#1a1a1a] border border-[#212121] focus:border-blue-600/50 rounded-xl px-3 py-2 text-sm text-white outline-none transition-colors pr-8 cursor-pointer"
              >
                {TTS_VOICES.map((v) => (
                  <option key={v.value} value={v.value}>
                    {v.label}
                  </option>
                ))}
              </select>
              <ChevronDown
                size={14}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none"
              />
            </div>
          </div>

          {/* Voice gender */}
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-2">Voice Gender</label>
            <ToggleGroup
              options={[
                { value: 'female', label: '♀ Female' },
                { value: 'male', label: '♂ Male' },
              ]}
              value={prefs.voice_gender}
              onChange={(val) => updatePrefs('voice_gender', val)}
            />
          </div>

          {/* Captions */}
          <Toggle
            checked={prefs.captions}
            onChange={(val) => updatePrefs('captions', val)}
            label="Captions"
            description="Show live captions during voice sessions."
          />

          <div className="flex justify-end pt-1">
            <SaveBar status={prefsStatus} />
          </div>
        </SectionCard>

        {/* ── Account section ── */}
        <SectionCard title="Account" icon={Shield}>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-white">Delete All Learning Data</p>
              <p className="text-xs text-gray-500 mt-0.5">
                Permanently removes all conversations, sessions, vocabulary, and progress.
              </p>
            </div>
            <button
              onClick={() => setShowDelete(true)}
              className="shrink-0 flex items-center gap-2 px-4 py-2 rounded-xl bg-red-600/10 border border-red-600/25 text-red-400 hover:bg-red-600/20 text-sm font-medium transition-all"
            >
              <Trash2 size={14} />
              Delete Data
            </button>
          </div>
        </SectionCard>
      </div>

      {/* Delete data modal */}
      <AnimatePresence>
        {showDelete && (
          <DeleteDataModal
            onClose={() => setShowDelete(false)}
            onConfirmed={handleDataDeleted}
          />
        )}
      </AnimatePresence>
    </motion.div>
  )
}
