import { useState, useEffect, useRef, useCallback } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Mic, MicOff, PhoneOff, Volume2, VolumeX,
  ArrowLeft, Settings, AlertTriangle, X,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { speaking, auth as authApi, wsUrl } from '../services/api'
import { useWebSocket } from '../hooks/useWebSocket'
import { useAudioCapture } from '../hooks/useAudioCapture'
import { useAudioPlayer } from '../hooks/useAudioPlayer'

// ─── State colours ────────────────────────────────────────────────────────────

const STATE_CONFIG = {
  idle:       { label: 'Ready',          primary: '#3b82f6', secondary: '#6366f1', glow: 'rgba(99,102,241,0.4)' },
  listening:  { label: 'Listening…',     primary: '#60a5fa', secondary: '#3b82f6', glow: 'rgba(59,130,246,0.6)' },
  processing: { label: 'Processing…',    primary: '#f59e0b', secondary: '#ef4444', glow: 'rgba(245,158,11,0.6)' },
  thinking:   { label: 'Thinking…',      primary: '#a855f7', secondary: '#6366f1', glow: 'rgba(168,85,247,0.6)' },
  speaking:   { label: 'Speaking…',      primary: '#10b981', secondary: '#3b82f6', glow: 'rgba(16,185,129,0.6)' },
}

// ─── Premium animated orb ─────────────────────────────────────────────────────

function PremiumOrb({ state, volumeLevel }) {
  const cfg = STATE_CONFIG[state] || STATE_CONFIG.idle
  const isListening  = state === 'listening'
  const isSpeaking   = state === 'speaking'
  const isProcessing = state === 'processing'
  const isThinking   = state === 'thinking'

  // Volume-reactive size boost when listening
  const sizeBoost = isListening ? 1 + volumeLevel * 0.22 : 1

  return (
    <div className="relative flex items-center justify-center" style={{ width: 320, height: 320 }}>

      {/* ── Outermost ambient haze ── */}
      <motion.div
        className="absolute rounded-full"
        style={{
          width: 320, height: 320,
          background: `radial-gradient(circle, ${cfg.glow} 0%, transparent 70%)`,
          filter: 'blur(30px)',
        }}
        animate={{
          scale: isListening  ? [1, 1.3, 1]    :
                 isSpeaking   ? [1.1, 1.5, 1.1] :
                 isThinking   ? [1, 1.2, 1]     :
                 isProcessing ? [1.05, 1.25, 1.05] : [1, 1.1, 1],
          opacity: isListening  ? [0.5, 0.9, 0.5] :
                   isSpeaking   ? [0.6, 1,   0.6]  :
                   isThinking   ? [0.4, 0.7, 0.4]  : [0.3, 0.5, 0.3],
        }}
        transition={{ duration: isSpeaking ? 0.6 : isListening ? 0.9 : 2.5, repeat: Infinity, ease: 'easeInOut' }}
      />

      {/* ── Ripple rings (listening) ── */}
      <AnimatePresence>
        {isListening && [0, 1, 2].map(i => (
          <motion.div
            key={i}
            className="absolute rounded-full"
            style={{
              width: 190, height: 190,
              border: `1.5px solid ${cfg.primary}`,
              opacity: 0,
            }}
            initial={{ scale: 1, opacity: 0.7 }}
            animate={{ scale: 2.8, opacity: 0 }}
            transition={{ duration: 2, repeat: Infinity, delay: i * 0.65, ease: 'easeOut' }}
          />
        ))}
      </AnimatePresence>

      {/* ── Rotating outer ring (processing / thinking) ── */}
      <AnimatePresence>
        {(isProcessing || isThinking) && (
          <motion.div
            className="absolute rounded-full"
            style={{
              width: 220, height: 220,
              border: `2px dashed ${cfg.primary}44`,
            }}
            initial={{ rotate: 0, opacity: 0 }}
            animate={{ rotate: 360, opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ rotate: { duration: isProcessing ? 1.2 : 2.5, repeat: Infinity, ease: 'linear' }, opacity: { duration: 0.3 } }}
          />
        )}
      </AnimatePresence>

      {/* ── Second counter-rotating ring (thinking) ── */}
      <AnimatePresence>
        {isThinking && (
          <motion.div
            className="absolute rounded-full"
            style={{
              width: 240, height: 240,
              border: `1.5px solid ${cfg.secondary}33`,
            }}
            initial={{ rotate: 0, opacity: 0 }}
            animate={{ rotate: -360, opacity: 0.8 }}
            exit={{ opacity: 0 }}
            transition={{ rotate: { duration: 3.5, repeat: Infinity, ease: 'linear' }, opacity: { duration: 0.3 } }}
          />
        )}
      </AnimatePresence>

      {/* ── Waveform arc bars (speaking) ── */}
      <AnimatePresence>
        {isSpeaking && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute"
            style={{ width: 300, height: 300 }}
          >
            {Array.from({ length: 12 }).map((_, i) => {
              const angle = (i / 12) * 360
              const rad = (angle * Math.PI) / 180
              const r = 130
              const x = 150 + r * Math.cos(rad) - 2
              const y = 150 + r * Math.sin(rad) - 10
              return (
                <motion.div
                  key={i}
                  className="absolute rounded-full"
                  style={{
                    width: 4, height: 20,
                    left: x, top: y,
                    background: cfg.primary,
                    transformOrigin: `2px ${r}px`,
                    rotate: `${angle}deg`,
                    originX: '50%',
                    originY: '0%',
                  }}
                  animate={{ scaleY: [1, 2.5, 1], opacity: [0.5, 1, 0.5] }}
                  transition={{ duration: 0.5, repeat: Infinity, delay: i * 0.04, ease: 'easeInOut' }}
                />
              )
            })}
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Core orb sphere ── */}
      <motion.div
        style={{
          width: 190, height: 190,
          borderRadius: '50%',
          background: `radial-gradient(circle at 38% 35%, ${cfg.primary}, ${cfg.secondary} 60%, #0f172a)`,
          boxShadow: `0 0 50px ${cfg.glow}, 0 0 100px ${cfg.glow.replace('0.6', '0.25')}, inset 0 0 40px rgba(0,0,0,0.4)`,
          position: 'relative',
          zIndex: 2,
        }}
        animate={{
          scale: isListening  ? [sizeBoost, sizeBoost * 1.06, sizeBoost] :
                 isSpeaking   ? [1, 1.08, 1]  :
                 isProcessing ? [1, 1.03, 1]  :
                 isThinking   ? [1, 1.05, 1]  : [1, 1.03, 1],
        }}
        transition={{
          duration: isSpeaking ? 0.55 : isListening ? 0.8 : 2.8,
          repeat: Infinity,
          ease: 'easeInOut',
        }}
      >
        {/* Inner shine highlight */}
        <div style={{
          position: 'absolute', top: '12%', left: '16%',
          width: '38%', height: '32%', borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(255,255,255,0.28) 0%, transparent 70%)',
          filter: 'blur(5px)',
        }} />

        {/* Secondary rim light */}
        <div style={{
          position: 'absolute', bottom: '15%', right: '12%',
          width: '25%', height: '20%', borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(255,255,255,0.1) 0%, transparent 70%)',
          filter: 'blur(4px)',
        }} />

        {/* Animated inner glow pulse */}
        <motion.div
          style={{
            position: 'absolute', inset: '15%', borderRadius: '50%',
            background: `radial-gradient(circle, ${cfg.primary}44 0%, transparent 70%)`,
          }}
          animate={{ opacity: [0.4, 0.9, 0.4], scale: [0.9, 1.1, 0.9] }}
          transition={{ duration: isSpeaking ? 0.5 : 2, repeat: Infinity, ease: 'easeInOut' }}
        />
      </motion.div>

      {/* ── Particle dots orbiting (thinking) ── */}
      <AnimatePresence>
        {isThinking && [0, 1, 2].map(i => (
          <motion.div
            key={i}
            className="absolute rounded-full"
            style={{ width: 8, height: 8, background: cfg.primary, zIndex: 3 }}
            animate={{
              x: [0, Math.cos((i * 120 * Math.PI) / 180) * 115, 0],
              y: [0, Math.sin((i * 120 * Math.PI) / 180) * 115, 0],
              opacity: [0, 1, 0],
              scale: [0.5, 1.2, 0.5],
            }}
            transition={{ duration: 2, repeat: Infinity, delay: i * 0.65, ease: 'easeInOut' }}
          />
        ))}
      </AnimatePresence>

    </div>
  )
}

// ─── Consent dialog ───────────────────────────────────────────────────────────

function ConsentDialog({ onAccept, onDecline }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 px-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="bg-surface-800 border border-surface-600 rounded-2xl p-6 max-w-md w-full"
      >
        <h2 className="text-lg font-semibold text-white mb-2">Microphone Consent</h2>
        <p className="text-sm text-gray-400 mb-5">
          SpeakEase needs to record your voice to provide real-time speaking feedback.
          Audio is processed in memory and is not permanently stored.
        </p>
        <div className="flex gap-3">
          <button onClick={onAccept} className="flex-1 py-2.5 bg-brand-600 hover:bg-brand-500 text-white font-semibold rounded-xl transition-colors">
            I Agree — Start Speaking
          </button>
          <button onClick={onDecline} className="flex-1 py-2.5 bg-surface-700 hover:bg-surface-600 text-white rounded-xl transition-colors border border-surface-500">
            Cancel
          </button>
        </div>
      </motion.div>
    </div>
  )
}

// ─── Main page ────────────────────────────────────────────────────────────────

export default function LiveSpeakingPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const { user, updateUser } = useAuth()

  const routeParams = location.state || {}
  const level  = routeParams.level  || user?.preferences?.level  || 'intermediate'
  const accent = routeParams.accent || user?.preferences?.accent || 'american'

  const [orbState,           setOrbState]          = useState('idle')
  const [sessionId,          setSessionId]         = useState(null)
  const [wsEnabled,          setWsEnabled]         = useState(false)
  const [wsUrlStr,           setWsUrlStr]          = useState('')
  const [transcript,         setTranscript]        = useState([])
  const [speakerMuted,       setSpeakerMuted]      = useState(false)
  const [notice,             setNotice]            = useState(null)
  const [configError,        setConfigError]       = useState(false)
  const [inlineError,        setInlineError]       = useState(null)
  const [showConsent,        setShowConsent]       = useState(false)
  const [starting,           setStarting]          = useState(true)
  const [micError,           setMicError]          = useState(null)

  const transcriptEndRef = useRef(null)
  const speakerMutedRef  = useRef(false)
  const aiSpeakingRef    = useRef(false)
  const gotAudioRef      = useRef(false)
  const endingRef        = useRef(false) // set true when WE end session intentionally // true if real audio was received this session

  useEffect(() => { speakerMutedRef.current = speakerMuted }, [speakerMuted])

  // Browser TTS fallback — used only when no audio arrives from the server
  const browserSpeak = useCallback((text) => {
    if (gotAudioRef.current) return // real audio is working, don't double-speak
    if (!window.speechSynthesis || speakerMutedRef.current) return
    window.speechSynthesis.cancel()
    const utt = new SpeechSynthesisUtterance(text)
    utt.rate = 0.95
    utt.pitch = 1
    utt.lang = 'en-US'
    window.speechSynthesis.speak(utt)
  }, [])

  const { enqueue: enqueueAudio, stop: stopAudio } = useAudioPlayer()

  // forward-declared send ref so audio hooks can call it
  const wsSendRef = useRef(() => {})

  const handleChunk  = useCallback((b64) => wsSendRef.current({ type: 'audio_chunk', data: b64 }), [])
  const handleCommit = useCallback(()    => wsSendRef.current({ type: 'commit' }), [])

  const {
    start: startCapture, stop: stopCapture,
    mute: muteCapture, unmute: unmuteCapture,
    isMuted: captureMuted, isActive: captureActive,
    error: captureError, volumeLevel,
  } = useAudioCapture({
    onChunk: handleChunk, onCommit: handleCommit,
    silenceThreshold: 0.015, silenceMs: 1500, chunkMs: 100,
  })

  // ── WebSocket message handler ──
  const handleWsMessage = useCallback((data) => {
    if (!data || typeof data !== 'object') return
    switch (data.type) {
      case 'ready':
        setOrbState('listening')
        startCapture()
        break
      case 'state':
        if (data.state) {
          setOrbState(data.state)
          aiSpeakingRef.current = data.state === 'speaking'
        }
        break
      case 'transcript':
        if (data.text) {
          setTranscript(prev => [...prev, { role: data.role || 'assistant', text: data.text, id: `${Date.now()}-${Math.random()}` }])
          // If AI is speaking but no audio arrives (no TTS key), use browser speech synthesis
          if (data.role === 'assistant' && !speakerMutedRef.current) {
            browserSpeak(data.text)
          }
        }
        break
      case 'audio':
        if (!speakerMutedRef.current && data.data) {
          enqueueAudio(data.data, data.mime || 'audio/mpeg')
        }
        break
      case 'error':
        if (data.code === 'not_configured') setConfigError(true)
        else if (data.message && data.message.includes('Text-to-speech')) {
          // TTS not configured — show a soft warning, don't block the session
          setNotice('Voice playback unavailable (no TTS key). Replies shown as text.')
          setTimeout(() => setNotice(null), 6000)
        }
        else setInlineError(data.message || 'An error occurred.')
        break
      case 'report':
        wsClose()
        stopCapture()
        stopAudio()
        navigate('/history', { state: { report: data.report } })
        break
      case 'notice':
        setNotice(data.message || data.text || '')
        setTimeout(() => setNotice(null), 4000)
        break
      default: break
    }
  }, [enqueueAudio, startCapture, stopAudio, stopCapture, navigate])

  const { send: wsSend, close: wsClose } = useWebSocket(wsUrlStr, {
    onMessage: handleWsMessage,
    onClose:   () => { if (!endingRef.current) setOrbState('idle') },
    onError:   () => {
      if (!endingRef.current) {
        setInlineError('Connection lost. Check your internet and try again.')
        // auto-clear after 5s so it doesn't stay forever
        setTimeout(() => setInlineError(null), 5000)
      }
    },
    enabled:   wsEnabled,
    reconnect: false,
  })

  // keep send ref in sync
  useEffect(() => { wsSendRef.current = wsSend }, [wsSend])

  // ── Start session ──
  const startSession = useCallback(async (consentAlreadyGiven = false) => {
    setStarting(true)
    setInlineError(null)
    try {
      // Check consent
      if (!user?.recording_consent && !consentAlreadyGiven) {
        setShowConsent(true)
        setStarting(false)
        return
      }

      // Start backend session — returns { session: { id, ... }, conversation: { id, ... } }
      const result = await speaking.start({ mode: 'voice', level, accent })

      // Handle both response shapes
      const sid = result?.session?.id || result?.session_id
      if (!sid) throw new Error('No session ID returned from server.')

      setSessionId(sid)

      const url = wsUrl('/ws/speaking', { session_id: sid })
      setWsUrlStr(url)
      setWsEnabled(true)
    } catch (err) {
      setInlineError(err.message || 'Failed to start session.')
    } finally {
      setStarting(false)
    }
  }, [user, level, accent])

  useEffect(() => { startSession() }, []) // eslint-disable-line

  useEffect(() => {
    if (captureError) setMicError(captureError)
  }, [captureError])

  // Auto-scroll
  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [transcript])

  // Interrupt detection
  useEffect(() => {
    if (captureActive && volumeLevel > 0.1 && aiSpeakingRef.current) {
      wsSendRef.current({ type: 'interrupt' })
      stopAudio()
      aiSpeakingRef.current = false
    }
  }, [volumeLevel, captureActive, stopAudio])

  const handleConsentAccept = useCallback(async () => {
    setShowConsent(false)
    try {
      await authApi.updateProfile({ recording_consent: true })
      updateUser({ recording_consent: true })
    } catch { /* consent stored locally */ }
    startSession(true)
  }, [startSession, updateUser])

  const handleEnd = useCallback(() => {
    endingRef.current = true
    wsSendRef.current({ type: 'end' })
    wsClose()
    stopCapture()
    stopAudio()
    setWsEnabled(false)
    navigate('/history')
  }, [wsClose, stopCapture, stopAudio, navigate])

  const handleMicToggle = useCallback(() => {
    captureMuted ? unmuteCapture() : muteCapture()
  }, [captureMuted, muteCapture, unmuteCapture])

  const handleSpeakerToggle = useCallback(() => {
    setSpeakerMuted(prev => { if (!prev) stopAudio(); return !prev })
  }, [stopAudio])

  // ── Mic permission error screen ──
  if (micError) {
    return (
      <div className="fixed inset-0 bg-black flex flex-col items-center justify-center gap-6 px-6 text-center">
        <AlertTriangle className="text-yellow-400" size={48} />
        <h2 className="text-xl font-semibold text-white">Microphone Required</h2>
        <p className="text-gray-400 max-w-sm text-sm">{micError}</p>
        <button className="px-6 py-2.5 bg-surface-700 border border-surface-500 text-white rounded-xl" onClick={() => navigate('/chat')}>
          ← Back to Chat
        </button>
      </div>
    )
  }

  return (
    <div className="fixed inset-0 bg-black flex flex-col overflow-hidden select-none">

      {showConsent && <ConsentDialog onAccept={handleConsentAccept} onDecline={() => navigate('/chat')} />}

      {/* ── Top bar ── */}
      <div className="flex items-center justify-between px-5 pt-5 pb-2 z-10 flex-shrink-0">
        <button
          onClick={() => navigate('/chat')}
          className="w-10 h-10 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center transition-colors border border-white/10"
        >
          <ArrowLeft size={18} className="text-gray-300" />
        </button>
        <div className="text-center">
          <div className="text-sm font-semibold text-white tracking-wide">Live Speaking</div>
          <div className="text-xs text-gray-600 mt-0.5">{level} · {accent}</div>
        </div>
        <button className="w-10 h-10 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center transition-colors border border-white/10">
          <Settings size={18} className="text-gray-400" />
        </button>
      </div>

      {/* ── Banners ── */}
      <AnimatePresence>
        {configError && (
          <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}
            className="mx-5 mt-1 flex items-center gap-3 bg-yellow-900/40 border border-yellow-700/50 rounded-xl px-4 py-3">
            <AlertTriangle size={15} className="text-yellow-400 shrink-0" />
            <span className="flex-1 text-xs text-yellow-300">AI is not configured. Add OPENAI_API_KEY to the backend .env file.</span>
            <button onClick={() => setConfigError(false)}><X size={13} className="text-yellow-500" /></button>
          </motion.div>
        )}
        {inlineError && (
          <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}
            className="mx-5 mt-1 flex items-center gap-3 bg-red-900/40 border border-red-700/50 rounded-xl px-4 py-3">
            <AlertTriangle size={15} className="text-red-400 shrink-0" />
            <span className="flex-1 text-xs text-red-300">{inlineError}</span>
            <button onClick={() => setInlineError(null)}><X size={13} className="text-red-500" /></button>
          </motion.div>
        )}
        {notice && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="mx-5 mt-1 text-center text-xs text-gray-500 py-1">
            {notice}
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Orb area ── */}
      <div className="flex-1 flex flex-col items-center justify-center gap-5">
        {starting ? (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex flex-col items-center gap-4">
            <div className="w-16 h-16 rounded-full border-2 border-brand-500/50 border-t-brand-500 animate-spin" />
            <span className="text-sm text-gray-400">Starting session…</span>
          </motion.div>
        ) : (
          <>
            <PremiumOrb state={orbState} volumeLevel={volumeLevel} />

            {/* State label */}
            <AnimatePresence mode="wait">
              <motion.div
                key={orbState}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.2 }}
                className="text-center"
              >
                <span className="text-base font-medium tracking-wide" style={{ color: STATE_CONFIG[orbState]?.primary || '#fff' }}>
                  {STATE_CONFIG[orbState]?.label || 'Ready'}
                </span>
                {captureMuted && orbState === 'listening' && (
                  <div className="text-xs text-yellow-400 mt-1">Microphone muted</div>
                )}
              </motion.div>
            </AnimatePresence>
          </>
        )}
      </div>

      {/* ── Transcript panel ── */}
      <div className="flex-shrink-0 overflow-y-auto px-5 pb-2" style={{ maxHeight: '28vh' }}>
        {transcript.length === 0 ? (
          <div className="flex items-center justify-center h-12">
            <span className="text-xs text-gray-700">Transcript will appear here…</span>
          </div>
        ) : (
          <div className="flex flex-col gap-2 py-2">
            {transcript.map(({ role, text, id }) => (
              <motion.div key={id} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }}
                className={`flex ${role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[75%] rounded-2xl px-3.5 py-2 text-sm leading-relaxed
                  ${role === 'user'
                    ? 'bg-brand-900/50 border border-brand-800/40 text-blue-200'
                    : 'bg-white/5 border border-white/10 text-gray-300'}`}>
                  {text}
                </div>
              </motion.div>
            ))}
            <div ref={transcriptEndRef} />
          </div>
        )}
      </div>

      {/* ── Controls ── */}
      <div className="flex-shrink-0 pb-10 px-6">
        <div className="flex items-center justify-center gap-6">

          <motion.button whileTap={{ scale: 0.88 }} onClick={handleMicToggle}
            className={`w-14 h-14 rounded-full flex items-center justify-center border transition-all
              ${captureMuted ? 'bg-yellow-900/40 border-yellow-700/50' : 'bg-white/8 border-white/15 hover:bg-white/12'}`}>
            {captureMuted ? <MicOff size={20} className="text-yellow-300" /> : <Mic size={20} className="text-gray-300" />}
          </motion.button>

          <motion.button whileTap={{ scale: 0.88 }} onClick={handleEnd}
            className="w-20 h-20 rounded-full bg-red-600 hover:bg-red-500 flex items-center justify-center shadow-2xl shadow-red-900/60 transition-colors"
            style={{ boxShadow: '0 0 30px rgba(239,68,68,0.4), 0 8px 32px rgba(0,0,0,0.5)' }}>
            <PhoneOff size={28} className="text-white" />
          </motion.button>

          <motion.button whileTap={{ scale: 0.88 }} onClick={handleSpeakerToggle}
            className={`w-14 h-14 rounded-full flex items-center justify-center border transition-all
              ${speakerMuted ? 'bg-yellow-900/40 border-yellow-700/50' : 'bg-white/8 border-white/15 hover:bg-white/12'}`}>
            {speakerMuted ? <VolumeX size={20} className="text-yellow-300" /> : <Volume2 size={20} className="text-gray-300" />}
          </motion.button>

        </div>
      </div>

    </div>
  )
}
