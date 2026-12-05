import React, { useState, useEffect, useRef, useCallback } from 'react'
import { useParams, useLocation, useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Mic, MicOff, PhoneOff, Volume2, VolumeX,
  ArrowLeft, Trophy, X, CheckCircle, BarChart2,
  Clock, AlertTriangle, Send, ChevronDown, ChevronUp,
} from 'lucide-react'
import { roleplay, wsUrl, auth as authApi, speaking } from '../services/api'
import { useAuth } from '../context/AuthContext'
import { useWebSocket } from '../hooks/useWebSocket'
import { useAudioCapture } from '../hooks/useAudioCapture'
import { useAudioPlayer } from '../hooks/useAudioPlayer'

// ─── Orb (same as LiveSpeakingPage) ──────────────────────────────────────────

const STATE_CONFIG = {
  idle:       { label: 'Ready',       primary: '#3b82f6', secondary: '#6366f1', glow: 'rgba(99,102,241,0.4)' },
  listening:  { label: 'Listening…',  primary: '#60a5fa', secondary: '#3b82f6', glow: 'rgba(59,130,246,0.6)' },
  processing: { label: 'Processing…', primary: '#f59e0b', secondary: '#ef4444', glow: 'rgba(245,158,11,0.6)' },
  thinking:   { label: 'Thinking…',   primary: '#a855f7', secondary: '#6366f1', glow: 'rgba(168,85,247,0.6)' },
  speaking:   { label: 'Speaking…',   primary: '#10b981', secondary: '#3b82f6', glow: 'rgba(16,185,129,0.6)' },
}

function PremiumOrb({ state, volumeLevel }) {
  const cfg = STATE_CONFIG[state] || STATE_CONFIG.idle
  const isListening  = state === 'listening'
  const isSpeaking   = state === 'speaking'
  const isProcessing = state === 'processing'
  const isThinking   = state === 'thinking'
  const sizeBoost    = isListening ? 1 + volumeLevel * 0.22 : 1

  return (
    <div className="relative flex items-center justify-center" style={{ width: 240, height: 240 }}>
      <motion.div className="absolute rounded-full"
        style={{ width: 240, height: 240, background: `radial-gradient(circle, ${cfg.glow} 0%, transparent 70%)`, filter: 'blur(28px)' }}
        animate={{ scale: isListening ? [1,1.3,1] : isSpeaking ? [1.1,1.5,1.1] : [1,1.1,1], opacity: isListening ? [0.5,0.9,0.5] : isSpeaking ? [0.6,1,0.6] : [0.3,0.5,0.3] }}
        transition={{ duration: isSpeaking ? 0.6 : isListening ? 0.9 : 2.5, repeat: Infinity, ease: 'easeInOut' }}
      />
      <AnimatePresence>
        {isListening && [0,1,2].map(i => (
          <motion.div key={i} className="absolute rounded-full"
            style={{ width: 150, height: 150, border: `1.5px solid ${cfg.primary}`, opacity: 0 }}
            initial={{ scale: 1, opacity: 0.7 }} animate={{ scale: 2.6, opacity: 0 }}
            transition={{ duration: 2, repeat: Infinity, delay: i * 0.65, ease: 'easeOut' }}
          />
        ))}
      </AnimatePresence>
      <AnimatePresence>
        {(isProcessing || isThinking) && (
          <motion.div className="absolute rounded-full"
            style={{ width: 170, height: 170, border: `2px dashed ${cfg.primary}44` }}
            initial={{ rotate: 0, opacity: 0 }} animate={{ rotate: 360, opacity: 1 }} exit={{ opacity: 0 }}
            transition={{ rotate: { duration: isProcessing ? 1.2 : 2.5, repeat: Infinity, ease: 'linear' }, opacity: { duration: 0.3 } }}
          />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {isSpeaking && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="absolute" style={{ width: 220, height: 220 }}>
            {Array.from({ length: 10 }).map((_, i) => {
              const angle = (i / 10) * 360
              const rad = (angle * Math.PI) / 180
              const r = 100
              return (
                <motion.div key={i} className="absolute rounded-full"
                  style={{ width: 4, height: 16, left: 110 + r * Math.cos(rad) - 2, top: 110 + r * Math.sin(rad) - 8, background: cfg.primary, rotate: `${angle}deg`, transformOrigin: '2px 100px' }}
                  animate={{ scaleY: [1,2.5,1], opacity: [0.5,1,0.5] }}
                  transition={{ duration: 0.5, repeat: Infinity, delay: i * 0.05, ease: 'easeInOut' }}
                />
              )
            })}
          </motion.div>
        )}
      </AnimatePresence>
      <motion.div
        style={{ width: 150, height: 150, borderRadius: '50%', background: `radial-gradient(circle at 38% 35%, ${cfg.primary}, ${cfg.secondary} 60%, #0f172a)`, boxShadow: `0 0 40px ${cfg.glow}, 0 0 80px ${cfg.glow.replace('0.6','0.2')}, inset 0 0 30px rgba(0,0,0,0.4)`, position: 'relative', zIndex: 2 }}
        animate={{ scale: isListening ? [sizeBoost, sizeBoost*1.06, sizeBoost] : isSpeaking ? [1,1.08,1] : [1,1.03,1] }}
        transition={{ duration: isSpeaking ? 0.55 : isListening ? 0.8 : 2.8, repeat: Infinity, ease: 'easeInOut' }}
      >
        <div style={{ position:'absolute', top:'12%', left:'16%', width:'38%', height:'32%', borderRadius:'50%', background:'radial-gradient(circle, rgba(255,255,255,0.28) 0%, transparent 70%)', filter:'blur(5px)' }} />
        <motion.div style={{ position:'absolute', inset:'15%', borderRadius:'50%', background:`radial-gradient(circle, ${cfg.primary}44 0%, transparent 70%)` }}
          animate={{ opacity:[0.4,0.9,0.4], scale:[0.9,1.1,0.9] }}
          transition={{ duration: isSpeaking ? 0.5 : 2, repeat: Infinity, ease: 'easeInOut' }}
        />
      </motion.div>
    </div>
  )
}

// ─── Evaluation drawer ────────────────────────────────────────────────────────

function EvalDrawer({ data, onClose, onGoHistory }) {
  const overall = data?.overall_score ?? null
  const skills  = data?.skills || {}

  return (
    <motion.div initial={{ opacity:0 }} animate={{ opacity:1 }} exit={{ opacity:0 }}
      className="fixed inset-0 z-50 flex justify-end" style={{ background:'rgba(0,0,0,0.7)' }}
      onClick={onClose}>
      <motion.div initial={{ x:'100%' }} animate={{ x:0 }} exit={{ x:'100%' }}
        transition={{ type:'spring', damping:28, stiffness:280 }}
        className="relative bg-[#111] border-l border-[#222] w-full max-w-md h-full overflow-y-auto"
        onClick={e => e.stopPropagation()}>
        <div className="sticky top-0 bg-[#111] border-b border-[#222] px-5 py-4 flex items-center justify-between z-10">
          <div className="flex items-center gap-2">
            <Trophy size={18} className="text-yellow-400" />
            <span className="text-white font-semibold">Session Complete</span>
          </div>
          <button onClick={onClose} className="text-gray-500 hover:text-white"><X size={18}/></button>
        </div>
        <div className="p-5 space-y-5">
          {overall !== null && (
            <div className="bg-gradient-to-br from-blue-600/20 to-purple-600/10 border border-blue-500/20 rounded-2xl p-5 text-center">
              <p className="text-gray-400 text-sm mb-1">Overall Score</p>
              <p className="text-5xl font-bold text-white">{Math.round(overall)}</p>
              <p className="text-gray-500 text-sm">/100</p>
            </div>
          )}
          {Object.keys(skills).length > 0 && (
            <div>
              <p className="text-xs text-gray-500 uppercase tracking-wider mb-3">Skills</p>
              <div className="space-y-2.5">
                {['pronunciation','grammar','fluency','vocabulary','coherence'].map(k => {
                  const v = skills[k]
                  const score = typeof v === 'object' ? v?.score : v
                  if (score == null) return null
                  return (
                    <div key={k}>
                      <div className="flex justify-between text-xs mb-1">
                        <span className="text-gray-400 capitalize">{k}</span>
                        <span className="text-white font-medium">{Math.round(score)}</span>
                      </div>
                      <div className="h-1.5 bg-[#1a1a1a] rounded-full overflow-hidden">
                        <motion.div initial={{ width:0 }} animate={{ width:`${score}%` }}
                          transition={{ delay:0.2, duration:0.6 }}
                          className="h-full rounded-full bg-gradient-to-r from-blue-500 to-purple-500" />
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
          {data?.strengths?.length > 0 && (
            <div>
              <p className="text-xs text-gray-500 uppercase tracking-wider mb-2">Strengths</p>
              {data.strengths.map((s,i) => (
                <div key={i} className="flex gap-2 text-sm text-gray-300 mb-1.5">
                  <CheckCircle size={13} className="text-green-400 mt-0.5 shrink-0"/>
                  {s}
                </div>
              ))}
            </div>
          )}
          {data?.suggestions?.length > 0 && (
            <div>
              <p className="text-xs text-gray-500 uppercase tracking-wider mb-2">Suggestions</p>
              {data.suggestions.map((s,i) => (
                <div key={i} className="text-sm text-gray-300 mb-1.5 pl-2 border-l-2 border-brand-500/40">{s}</div>
              ))}
            </div>
          )}
          {data?.grammar_corrections?.length > 0 && (
            <div>
              <p className="text-xs text-gray-500 uppercase tracking-wider mb-2">Grammar Corrections</p>
              {data.grammar_corrections.slice(0,5).map((c,i) => (
                <div key={i} className="bg-amber-500/10 border border-amber-500/20 rounded-xl p-3 mb-2 text-xs">
                  <span className="line-through text-red-400">{c.original}</span>
                  <span className="text-gray-500 mx-1.5">→</span>
                  <span className="text-green-400">{c.corrected}</span>
                  {c.explanation && <p className="text-gray-400 mt-1">{c.explanation}</p>}
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="p-5 border-t border-[#222]">
          <button onClick={onGoHistory} className="w-full py-3 rounded-xl bg-brand-600 hover:bg-brand-500 text-white font-semibold text-sm transition-all">
            View Full Report
          </button>
        </div>
      </motion.div>
    </motion.div>
  )
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function RoleplaySessionPage() {
  const { sessionId: paramSessionId } = useParams()
  const location  = useLocation()
  const navigate  = useNavigate()
  const { user, updateUser } = useAuth()

  const state       = location.state || {}
  const sessionData = state.session      || {}
  const convData    = state.conversation || {}
  const scenarioData= state.scenario     || {}
  const settings    = state.settings     || {}

  // Resolve IDs robustly
  const resolvedSessionId = paramSessionId !== 'undefined' ? paramSessionId
    : sessionData?.id || sessionData?.session_id || null
  const conversationId = convData?.id || convData || sessionData?.conversation_id || null

  const aiRoleName      = scenarioData?.ai_role || 'AI Partner'
  const scenarioTitle   = scenarioData?.title   || settings?.scenario_key || 'Role-Play'
  const durationMinutes = settings?.duration_minutes || 0
  const level           = settings?.level  || sessionData?.level  || 'intermediate'
  const accent          = settings?.accent || sessionData?.accent || 'american'

  // ── Voice session state ──
  const [orbState,     setOrbState]     = useState('idle')
  const [wsEnabled,    setWsEnabled]    = useState(false)
  const [wsUrlStr,     setWsUrlStr]     = useState('')
  const [transcript,   setTranscript]   = useState(() => {
    const opening = state.opening
    if (!opening) return []
    const content = opening?.content || (typeof opening === 'string' ? opening : '')
    return content ? [{ role: 'assistant', text: content, id: 'opening' }] : []
  })
  const [speakerMuted, setSpeakerMuted] = useState(false)
  const [notice,       setNotice]       = useState(null)
  const [error,        setError]        = useState(null)
  const [configError,  setConfigError]  = useState(false)
  const [showConsent,  setShowConsent]  = useState(false)
  const [starting,     setStarting]     = useState(true)
  const [evalData,     setEvalData]     = useState(null)
  const [showEval,     setShowEval]     = useState(false)
  const [showTranscript, setShowTranscript] = useState(true)

  // Timer
  const [elapsed, setElapsed] = useState(0)
  useEffect(() => {
    const t = setInterval(() => setElapsed(s => s+1), 1000)
    return () => clearInterval(t)
  }, [])
  const timeLeft    = durationMinutes > 0 ? durationMinutes * 60 - elapsed : null
  const timerStr    = (() => {
    const s = timeLeft !== null ? Math.max(0, timeLeft) : elapsed
    return `${String(Math.floor(s/60)).padStart(2,'0')}:${String(s%60).padStart(2,'0')}`
  })()
  const timerWarn   = timeLeft !== null && timeLeft <= 60

  const speakerMutedRef = useRef(false)
  const aiSpeakingRef   = useRef(false)
  const gotAudioRef     = useRef(false)
  const endingRef       = useRef(false)
  const wsSendRef       = useRef(() => {})
  const transcriptEndRef= useRef(null)

  useEffect(() => { speakerMutedRef.current = speakerMuted }, [speakerMuted])

  const browserSpeak = useCallback((text) => {
    if (gotAudioRef.current || !window.speechSynthesis || speakerMutedRef.current) return
    window.speechSynthesis.cancel()
    const u = new SpeechSynthesisUtterance(text)
    u.rate = 0.95; u.lang = accent === 'british' ? 'en-GB' : 'en-US'
    window.speechSynthesis.speak(u)
  }, [accent])

  const { enqueue: enqueueAudio, stop: stopAudio } = useAudioPlayer()

  const handleChunk  = useCallback((b64) => wsSendRef.current({ type: 'audio_chunk', data: b64 }), [])
  const handleCommit = useCallback(()    => wsSendRef.current({ type: 'commit' }), [])

  const {
    start: startCapture, stop: stopCapture,
    mute: muteCapture, unmute: unmuteCapture,
    isMuted: captureMuted, isActive: captureActive,
    error: captureError, volumeLevel,
  } = useAudioCapture({ onChunk: handleChunk, onCommit: handleCommit, silenceThreshold: 0.015, silenceMs: 1500, chunkMs: 100 })

  const handleWsMessage = useCallback((data) => {
    if (!data || typeof data !== 'object') return
    switch (data.type) {
      case 'ready':   setOrbState('listening'); startCapture(); break
      case 'state':
        if (data.state) { setOrbState(data.state); aiSpeakingRef.current = data.state === 'speaking' }
        break
      case 'transcript':
        if (data.text) {
          setTranscript(prev => [...prev, { role: data.role || 'assistant', text: data.text, id: `${Date.now()}-${Math.random()}` }])
          if (data.role === 'assistant' && !speakerMutedRef.current) browserSpeak(data.text)
        }
        break
      case 'audio':
        if (!speakerMutedRef.current && data.data) {
          gotAudioRef.current = true
          enqueueAudio(data.data, data.mime || 'audio/mpeg')
        }
        break
      case 'error':
        if (data.code === 'not_configured') setConfigError(true)
        else if (data.message?.includes('Text-to-speech')) {
          setNotice('Voice playback unavailable — replies shown as text.')
          setTimeout(() => setNotice(null), 5000)
        }
        else setError(data.message || 'An error occurred.')
        break
      case 'report':
        endingRef.current = true
        wsClose(); stopCapture(); stopAudio()
        setEvalData(data.report); setShowEval(true)
        break
      case 'notice':
        setNotice(data.message || data.text || '')
        setTimeout(() => setNotice(null), 4000)
        break
    }
  }, [enqueueAudio, startCapture, stopAudio, stopCapture, browserSpeak])

  const { send: wsSend, close: wsClose } = useWebSocket(wsUrlStr, {
    onMessage: handleWsMessage,
    onClose: () => { if (!endingRef.current) setOrbState('idle') },
    onError: () => {
      if (!endingRef.current) {
        setError('Connection lost. Check your internet and try again.')
        setTimeout(() => setError(null), 5000)
      }
    },
    enabled: wsEnabled,
    reconnect: false,
  })

  useEffect(() => { wsSendRef.current = wsSend }, [wsSend])

  useEffect(() => { transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth' }) }, [transcript])

  // Interrupt detection
  useEffect(() => {
    if (captureActive && volumeLevel > 0.1 && aiSpeakingRef.current) {
      wsSendRef.current({ type: 'interrupt' }); stopAudio(); aiSpeakingRef.current = false
    }
  }, [volumeLevel, captureActive, stopAudio])

  // ── Start session ──
  const startVoiceSession = useCallback(async (consentGiven = false) => {
    setStarting(true); setError(null)
    try {
      if (!user?.recording_consent && !consentGiven) { setShowConsent(true); setStarting(false); return }

      if (!resolvedSessionId) throw new Error('No session ID. Please go back and start again.')

      const url = wsUrl('/ws/speaking', { session_id: resolvedSessionId })
      setWsUrlStr(url); setWsEnabled(true)
    } catch (err) {
      setError(err.message)
    } finally {
      setStarting(false)
    }
  }, [resolvedSessionId, user])

  useEffect(() => { startVoiceSession() }, []) // eslint-disable-line

  useEffect(() => { if (captureError) setError(captureError) }, [captureError])

  const handleConsentAccept = useCallback(async () => {
    setShowConsent(false)
    try { await authApi.updateProfile({ recording_consent: true }); updateUser({ recording_consent: true }) } catch {}
    startVoiceSession(true)
  }, [startVoiceSession, updateUser])

  const handleEnd = useCallback(async () => {
    endingRef.current = true
    wsSendRef.current({ type: 'end' })
    wsClose(); stopCapture(); stopAudio(); setWsEnabled(false)
    // If WebSocket report didn't come back, fetch manually
    if (resolvedSessionId) {
      try {
        const result = await roleplay.end({ session_id: resolvedSessionId })
        setEvalData(result); setShowEval(true)
      } catch { navigate('/history') }
    } else {
      navigate('/history')
    }
  }, [wsClose, stopCapture, stopAudio, navigate, resolvedSessionId])

  // Show error if no session ID
  if (!resolvedSessionId) {
    return (
      <div className="fixed inset-0 bg-black flex flex-col items-center justify-center gap-4 text-center px-6">
        <AlertTriangle className="text-yellow-400" size={40}/>
        <h2 className="text-white font-semibold text-lg">Session not found</h2>
        <p className="text-gray-400 text-sm">Go back to AI Role-Play and start a new scenario.</p>
        <button onClick={() => navigate('/roleplay')} className="px-5 py-2.5 bg-brand-600 hover:bg-brand-500 text-white rounded-xl transition-colors text-sm font-medium">
          ← Back to Role-Play
        </button>
      </div>
    )
  }

  return (
    <div className="fixed inset-0 bg-black flex flex-col overflow-hidden select-none">

      {/* Consent */}
      {showConsent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 px-4">
          <motion.div initial={{ scale:0.95, opacity:0 }} animate={{ scale:1, opacity:1 }}
            className="bg-[#111] border border-[#222] rounded-2xl p-6 max-w-md w-full">
            <h2 className="text-white font-semibold text-lg mb-2">Microphone Consent</h2>
            <p className="text-gray-400 text-sm mb-5">SpeakEase needs to record your voice for this role-play session. Audio is processed in memory only.</p>
            <div className="flex gap-3">
              <button onClick={handleConsentAccept} className="flex-1 py-2.5 bg-brand-600 hover:bg-brand-500 text-white font-semibold rounded-xl transition-colors">I Agree</button>
              <button onClick={() => navigate('/roleplay')} className="flex-1 py-2.5 bg-[#1a1a1a] border border-[#333] text-white rounded-xl transition-colors">Cancel</button>
            </div>
          </motion.div>
        </div>
      )}

      {/* Evaluation drawer */}
      <AnimatePresence>
        {showEval && evalData && (
          <EvalDrawer data={evalData} onClose={() => setShowEval(false)} onGoHistory={() => navigate('/history')} />
        )}
      </AnimatePresence>

      {/* ── Top bar ── */}
      <div className="flex items-center justify-between px-4 pt-4 pb-2 z-10 flex-shrink-0">
        <button onClick={() => navigate('/roleplay')}
          className="w-10 h-10 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center border border-white/10 transition-colors">
          <ArrowLeft size={17} className="text-gray-300"/>
        </button>

        <div className="text-center min-w-0 flex-1 mx-3">
          <div className="text-sm font-semibold text-white truncate">{scenarioTitle}</div>
          <div className="text-xs text-gray-500">{aiRoleName} · {level} · {accent}</div>
        </div>

        <div className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-mono font-semibold
          ${timerWarn ? 'bg-red-900/30 border-red-700/40 text-red-400' : 'bg-white/5 border-white/10 text-gray-400'}`}>
          <Clock size={12}/>
          {timerStr}
          <span className="text-gray-600 font-normal font-sans">{timeLeft !== null ? 'left' : ''}</span>
        </div>
      </div>

      {/* Banners */}
      <AnimatePresence>
        {configError && (
          <motion.div initial={{ opacity:0, y:-6 }} animate={{ opacity:1, y:0 }} exit={{ opacity:0, y:-6 }}
            className="mx-4 mt-1 flex items-center gap-3 bg-yellow-900/40 border border-yellow-700/50 rounded-xl px-4 py-3">
            <AlertTriangle size={14} className="text-yellow-400 shrink-0"/>
            <span className="flex-1 text-xs text-yellow-300">AI is not configured. Add OPENAI_API_KEY to backend/.env.</span>
            <button onClick={() => setConfigError(false)}><X size={13} className="text-yellow-500"/></button>
          </motion.div>
        )}
        {error && (
          <motion.div initial={{ opacity:0, y:-6 }} animate={{ opacity:1, y:0 }} exit={{ opacity:0, y:-6 }}
            className="mx-4 mt-1 flex items-center gap-3 bg-red-900/40 border border-red-700/50 rounded-xl px-4 py-3">
            <AlertTriangle size={14} className="text-red-400 shrink-0"/>
            <span className="flex-1 text-xs text-red-300">{error}</span>
            <button onClick={() => setError(null)}><X size={13} className="text-red-500"/></button>
          </motion.div>
        )}
        {notice && (
          <motion.div initial={{ opacity:0 }} animate={{ opacity:1 }} exit={{ opacity:0 }}
            className="mx-4 mt-1 text-center text-xs text-gray-500 py-1">{notice}
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Orb ── */}
      <div className="flex-1 flex flex-col items-center justify-center gap-4">
        {starting ? (
          <motion.div initial={{ opacity:0 }} animate={{ opacity:1 }} className="flex flex-col items-center gap-4">
            <div className="w-14 h-14 rounded-full border-2 border-brand-500/50 border-t-brand-500 animate-spin"/>
            <span className="text-sm text-gray-400">Connecting to role-play session…</span>
          </motion.div>
        ) : (
          <>
            <PremiumOrb state={orbState} volumeLevel={volumeLevel}/>
            <AnimatePresence mode="wait">
              <motion.div key={orbState} initial={{ opacity:0, y:8 }} animate={{ opacity:1, y:0 }} exit={{ opacity:0, y:-8 }} transition={{ duration:0.2 }} className="text-center">
                <span className="text-base font-medium tracking-wide" style={{ color: STATE_CONFIG[orbState]?.primary || '#fff' }}>
                  {STATE_CONFIG[orbState]?.label || 'Ready'}
                </span>
                {captureMuted && orbState === 'listening' && <div className="text-xs text-yellow-400 mt-0.5">Microphone muted</div>}
              </motion.div>
            </AnimatePresence>
          </>
        )}
      </div>

      {/* ── Transcript ── */}
      <div className="flex-shrink-0 px-4 pb-1">
        <button onClick={() => setShowTranscript(v => !v)}
          className="flex items-center gap-1.5 text-xs text-gray-600 hover:text-gray-400 transition-colors mb-1">
          {showTranscript ? <ChevronDown size={13}/> : <ChevronUp size={13}/>}
          {showTranscript ? 'Hide' : 'Show'} transcript ({transcript.length})
        </button>
        <AnimatePresence>
          {showTranscript && (
            <motion.div initial={{ height:0, opacity:0 }} animate={{ height:'auto', opacity:1 }} exit={{ height:0, opacity:0 }}
              className="overflow-hidden">
              <div className="overflow-y-auto max-h-40 flex flex-col gap-2 pb-1">
                {transcript.length === 0 ? (
                  <div className="text-xs text-gray-700 text-center py-3">Transcript will appear here…</div>
                ) : transcript.map(({ role, text, id }) => (
                  <motion.div key={id} initial={{ opacity:0, y:4 }} animate={{ opacity:1, y:0 }}
                    className={`flex ${role === 'user' ? 'justify-end' : 'justify-start'}`}>
                    <div className={`max-w-[80%] rounded-2xl px-3 py-2 text-sm leading-relaxed
                      ${role === 'user' ? 'bg-brand-900/50 border border-brand-800/40 text-blue-200' : 'bg-white/5 border border-white/10 text-gray-300'}`}>
                      <span className="text-xs opacity-50 block mb-0.5">{role === 'user' ? 'You' : aiRoleName}</span>
                      {text}
                    </div>
                  </motion.div>
                ))}
                <div ref={transcriptEndRef}/>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* ── Controls ── */}
      <div className="flex-shrink-0 pb-8 px-6">
        <div className="flex items-center justify-center gap-6">
          <motion.button whileTap={{ scale:0.88 }} onClick={() => captureMuted ? unmuteCapture() : muteCapture()}
            className={`w-14 h-14 rounded-full flex items-center justify-center border transition-all
              ${captureMuted ? 'bg-yellow-900/40 border-yellow-700/50' : 'bg-white/8 border-white/15 hover:bg-white/12'}`}>
            {captureMuted ? <MicOff size={20} className="text-yellow-300"/> : <Mic size={20} className="text-gray-300"/>}
          </motion.button>

          <motion.button whileTap={{ scale:0.88 }} onClick={handleEnd}
            className="w-20 h-20 rounded-full bg-red-600 hover:bg-red-500 flex items-center justify-center transition-colors"
            style={{ boxShadow:'0 0 30px rgba(239,68,68,0.4), 0 8px 32px rgba(0,0,0,0.5)' }}>
            <PhoneOff size={26} className="text-white"/>
          </motion.button>

          <motion.button whileTap={{ scale:0.88 }} onClick={() => setSpeakerMuted(v => { if (!v) stopAudio(); return !v })}
            className={`w-14 h-14 rounded-full flex items-center justify-center border transition-all
              ${speakerMuted ? 'bg-yellow-900/40 border-yellow-700/50' : 'bg-white/8 border-white/15 hover:bg-white/12'}`}>
            {speakerMuted ? <VolumeX size={20} className="text-yellow-300"/> : <Volume2 size={20} className="text-gray-300"/>}
          </motion.button>
        </div>
      </div>

    </div>
  )
}
