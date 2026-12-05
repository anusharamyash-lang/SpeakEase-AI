import { useState, useEffect, useRef, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Mic, MicOff, Play, StopCircle, Volume2,
  CheckCircle, AlertTriangle, Info, ChevronDown, ChevronUp,
  RefreshCw, TrendingUp,
} from 'lucide-react'
import { pronunciation, speech } from '../services/api'
import { useAuth } from '../context/AuthContext'

// ─── helpers ─────────────────────────────────────────────────────────────────

function scoreColor(acc) {
  if (acc === null || acc === undefined) return 'text-gray-400'
  if (acc >= 80) return 'text-green-400'
  if (acc >= 60) return 'text-yellow-400'
  return 'text-red-400'
}

function scoreBg(acc) {
  if (acc === null || acc === undefined) return 'bg-surface-700'
  if (acc >= 80) return 'bg-green-900/40 border border-green-800'
  if (acc >= 60) return 'bg-yellow-900/40 border border-yellow-800'
  return 'bg-red-900/40 border border-red-800'
}

function ScoreBadge({ score }) {
  if (score === null || score === undefined) {
    return <span className="text-xs text-gray-500">—</span>
  }
  return (
    <span className={`text-sm font-bold ${scoreColor(score)}`}>
      {Math.round(score)}
    </span>
  )
}

// ─── TTS button ───────────────────────────────────────────────────────────────

function PlayButton({ word, accent }) {
  const [playing, setPlaying] = useState(false)

  async function playWord() {
    if (playing) return
    setPlaying(true)
    try {
      const res = await speech.synthesize({ text: word })
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const audio = new Audio(url)
      audio.onended = () => { setPlaying(false); URL.revokeObjectURL(url) }
      audio.onerror = () => setPlaying(false)
      await audio.play()
    } catch {
      setPlaying(false)
    }
  }

  return (
    <button
      onClick={playWord}
      disabled={playing}
      title="Play pronunciation"
      className="p-1.5 rounded-lg text-gray-400 hover:text-brand-400 hover:bg-surface-600 transition-all"
    >
      {playing
        ? <div className="w-4 h-4 border-2 border-brand-400 border-t-transparent rounded-full animate-spin" />
        : <Volume2 size={15} />
      }
    </button>
  )
}

// ─── Single word card ─────────────────────────────────────────────────────────

function WordCard({ entry, accent, onSelectPractice, selected }) {
  const [expanded, setExpanded] = useState(false)
  const ipa = accent === 'british' ? entry.ipa_british : entry.ipa_american

  return (
    <motion.div
      layout
      className={`card cursor-pointer transition-all ${
        selected ? 'border-brand-500 bg-surface-700' : 'hover:border-surface-500'
      }`}
      onClick={() => onSelectPractice(entry)}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-lg font-semibold text-white">{entry.word}</span>
            {ipa && (
              <span className="text-sm text-gray-400 font-mono">/{ipa}/</span>
            )}
            <PlayButton word={entry.word} accent={accent} />
          </div>
          <div className="text-xs text-gray-500 mt-0.5">{entry.syllables}</div>
          {entry.meaning && (
            <div className="text-sm text-gray-400 mt-1 line-clamp-2">{entry.meaning}</div>
          )}
        </div>
        <button
          onClick={(e) => { e.stopPropagation(); setExpanded(v => !v) }}
          className="p-1.5 rounded-lg text-gray-500 hover:text-white hover:bg-surface-600 transition-all shrink-0"
        >
          {expanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
        </button>
      </div>

      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden mt-3 pt-3 border-t border-surface-600"
          >
            {entry.stress && (
              <div className="text-xs text-gray-400 mb-1"><span className="text-gray-600">Stress: </span>{entry.stress}</div>
            )}
            {entry.example && (
              <div className="text-xs text-gray-400 italic">"{entry.example}"</div>
            )}
            {entry.note && (
              <div className="text-xs text-gray-500 mt-1">{entry.note}</div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {selected && (
        <div className="mt-2 text-xs text-brand-400 font-medium">Selected for practice ↓</div>
      )}
    </motion.div>
  )
}

// ─── Difficult words panel ────────────────────────────────────────────────────

function DifficultWords({ words, accent, onSelect }) {
  if (!words || words.length === 0) return null
  return (
    <div className="mb-6">
      <div className="flex items-center gap-2 mb-3">
        <AlertTriangle size={15} className="text-yellow-400" />
        <h3 className="text-sm font-semibold text-white">Your Difficult Words</h3>
        <span className="badge-yellow">{words.length}</span>
      </div>
      <div className="flex flex-wrap gap-2">
        {words.map(w => (
          <button
            key={w.word}
            onClick={() => onSelect({ word: w.word })}
            className="px-3 py-1.5 rounded-xl text-sm bg-surface-700 border border-surface-500 hover:border-yellow-700 hover:bg-yellow-900/20 transition-all group"
          >
            <span className="text-white mr-1.5">{w.word}</span>
            <span className="text-xs text-yellow-400">{Math.round(w.accuracy)}%</span>
          </button>
        ))}
      </div>
    </div>
  )
}

// ─── Practice panel ───────────────────────────────────────────────────────────

const SAMPLE_RATE = 16000

function PracticePanel({ target, accent, onDone }) {
  const [state, setState] = useState('idle') // idle | recording | processing | done | error
  const [result, setResult] = useState(null)
  const [error, setError] = useState(null)
  const streamRef = useRef(null)
  const contextRef = useRef(null)
  const chunksRef = useRef([])

  async function startRecording() {
    setError(null)
    setResult(null)
    chunksRef.current = []
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { sampleRate: SAMPLE_RATE, channelCount: 1, echoCancellation: true },
      })
      streamRef.current = stream
      const ctx = new AudioContext({ sampleRate: SAMPLE_RATE })
      contextRef.current = ctx
      const source = ctx.createMediaStreamSource(stream)
      const processor = ctx.createScriptProcessor(4096, 1, 1)
      processor.onaudioprocess = (e) => {
        const f32 = e.inputBuffer.getChannelData(0)
        const i16 = new Int16Array(f32.length)
        for (let i = 0; i < f32.length; i++) {
          i16[i] = Math.max(-32768, Math.min(32767, Math.round(f32[i] * 32767)))
        }
        chunksRef.current.push(i16)
      }
      source.connect(processor)
      processor.connect(ctx.destination)
      setState('recording')
    } catch (err) {
      setError(err.message || 'Microphone not available')
    }
  }

  async function stopRecording() {
    setState('processing')
    const stream = streamRef.current
    const ctx = contextRef.current
    if (stream) stream.getTracks().forEach(t => t.stop())
    if (ctx) await ctx.close()

    const all = chunksRef.current
    chunksRef.current = []
    if (!all.length) { setError('No audio captured. Please try again.'); setState('error'); return }

    const totalLen = all.reduce((s, c) => s + c.length, 0)
    const pcm = new Int16Array(totalLen)
    let offset = 0
    for (const c of all) { pcm.set(c, offset); offset += c.length }

    const wav = pcmToWav(pcm, SAMPLE_RATE)

    // Safe base64 encoding — avoids stack overflow for large buffers
    const bytes = new Uint8Array(wav)
    let b64 = ''
    const chunk = 8192
    for (let i = 0; i < bytes.length; i += chunk) {
      b64 += String.fromCharCode(...bytes.subarray(i, i + chunk))
    }
    b64 = btoa(b64)

    try {
      const res = await pronunciation.practice({ word: target.word, audio_base64: b64 })
      setResult(res)
      setState('done')
      if (onDone) onDone(res)
    } catch (err) {
      // If Azure not configured (503) show a helpful message instead of blank
      if (err.message?.includes('AZURE') || err.message?.includes('pronunciation') || err.status === 503 || err.message?.includes('not configured')) {
        setResult({ _noAzure: true, word: target.word })
        setState('done')
      } else {
        setError(err.message || 'Assessment failed. Please try again.')
        setState('error')
      }
    }
  }

  function pcmToWav(pcm, rate) {
    const buf = new ArrayBuffer(44 + pcm.byteLength)
    const view = new DataView(buf)
    const wr = (off, val, fn) => view[fn](off, val, true)
    const enc = s => [...s].forEach((c, i) => view.setUint8(i + (enc._off = enc._off || 0), c.charCodeAt(0)))
    const writeStr = (off, str) => { for (let i = 0; i < str.length; i++) view.setUint8(off + i, str.charCodeAt(i)) }
    writeStr(0, 'RIFF'); wr(4, 36 + pcm.byteLength, 'setUint32')
    writeStr(8, 'WAVE'); writeStr(12, 'fmt ')
    wr(16, 16, 'setUint32'); wr(20, 1, 'setUint16'); wr(22, 1, 'setUint16')
    wr(24, rate, 'setUint32'); wr(28, rate * 2, 'setUint32')
    wr(32, 2, 'setUint16'); wr(34, 16, 'setUint16')
    writeStr(36, 'data'); wr(40, pcm.byteLength, 'setUint32')
    new Uint8Array(buf, 44).set(new Uint8Array(pcm.buffer))
    return buf
  }

  const acc = result?.accuracy ?? result?.result?.accuracy_score
  const pron = result?.result?.pronunciation_score

  return (
    <div className="card mt-4">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="font-semibold text-white text-lg">{target.word}</h3>
          {target.ipa && (
            <div className="text-sm text-gray-400 font-mono">
              /{accent === 'british' ? target.ipa_british || target.ipa : target.ipa_american || target.ipa}/
            </div>
          )}
        </div>
        <PlayButton word={target.word} accent={accent} />
      </div>

      {/* Controls */}
      <div className="flex gap-3 items-center mb-4">
        {state === 'idle' || state === 'done' || state === 'error' ? (
          <button
            onClick={startRecording}
            className="flex items-center gap-2 bg-brand-600 hover:bg-brand-500 text-white px-4 py-2 rounded-xl text-sm font-medium transition-all"
          >
            <Mic size={16} />
            {state === 'done' ? 'Try again' : 'Start recording'}
          </button>
        ) : state === 'recording' ? (
          <button
            onClick={stopRecording}
            className="flex items-center gap-2 bg-red-600 hover:bg-red-500 text-white px-4 py-2 rounded-xl text-sm font-medium transition-all animate-pulse"
          >
            <StopCircle size={16} />
            Stop & assess
          </button>
        ) : (
          <div className="flex items-center gap-2 text-sm text-gray-400">
            <div className="w-4 h-4 border-2 border-brand-400 border-t-transparent rounded-full animate-spin" />
            Assessing pronunciation…
          </div>
        )}

        {state === 'recording' && (
          <div className="flex items-center gap-1.5">
            <div className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
            <span className="text-xs text-red-400">Recording</span>
          </div>
        )}
      </div>

      {/* Error */}
      {error && (
        <div className="rounded-xl bg-red-900/30 border border-red-800 px-4 py-3 text-sm text-red-300 mb-4">
          {error}
        </div>
      )}

      {/* Result */}
      {result && state === 'done' && (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-3">

          {/* No Azure — show self-assessment prompt instead */}
          {result._noAzure ? (
            <div className="rounded-xl bg-surface-700 border border-surface-500 px-4 py-4 space-y-3">
              <div className="flex items-center gap-2">
                <CheckCircle size={16} className="text-green-400" />
                <span className="text-sm font-medium text-white">Recording captured successfully</span>
              </div>
              <p className="text-sm text-gray-400 leading-relaxed">
                Audio pronunciation scoring needs <code className="bg-surface-600 px-1 rounded text-xs text-yellow-300">AZURE_SPEECH_KEY</code> and <code className="bg-surface-600 px-1 rounded text-xs text-yellow-300">AZURE_SPEECH_REGION</code> in <code className="bg-surface-600 px-1 rounded text-xs">backend/.env</code>.
              </p>
              <p className="text-xs text-gray-500">
                Without Azure, use the self-check below: listen to the reference audio, compare your recording mentally, and rate yourself.
              </p>
              <div className="border-t border-surface-600 pt-3">
                <p className="text-xs text-gray-400 font-medium mb-2">Self-check questions:</p>
                <ul className="space-y-1.5 text-xs text-gray-400">
                  <li>✓ Did you stress the correct syllable?</li>
                  <li>✓ Did each vowel sound match the IPA guide?</li>
                  <li>✓ Did your ending sounds (consonants) come through clearly?</li>
                </ul>
              </div>
              <button
                onClick={() => { setResult(null); setState('idle') }}
                className="w-full mt-1 py-2 bg-brand-600 hover:bg-brand-500 text-white text-sm rounded-xl transition-colors font-medium"
              >
                Try again
              </button>
            </div>
          ) : (
            <>
              <div className={`rounded-xl px-4 py-3 ${scoreBg(acc)}`}>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-medium text-white">Accuracy Score</span>
                  <ScoreBadge score={acc} />
                </div>
                {pron !== undefined && pron !== acc && (
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-gray-400">Pronunciation Score</span>
                    <ScoreBadge score={pron} />
                  </div>
                )}
                {acc >= 80 && <div className="flex items-center gap-1.5 text-green-400 text-xs mt-1"><CheckCircle size={12} /> Excellent!</div>}
                {acc < 80 && acc >= 60 && <div className="text-xs text-yellow-400 mt-1">Keep practising — you're getting close.</div>}
                {acc < 60 && <div className="text-xs text-red-400 mt-1">Focus on this word. Listen and try again.</div>}
              </div>

              {result?.result?.words?.length > 0 && (
                <div>
                  <div className="text-xs text-gray-500 mb-2">Word breakdown</div>
                  <div className="flex flex-wrap gap-2">
                    {result.result.words.map((w, i) => (
                      <div key={i} className={`px-2.5 py-1.5 rounded-lg text-xs ${scoreBg(w.accuracy)}`}>
                        <div className="font-medium text-white">{w.word}</div>
                        {w.accuracy != null && <div className={scoreColor(w.accuracy)}>{Math.round(w.accuracy)}%</div>}
                        {w.error_type && w.error_type !== 'None' && <div className="text-orange-400 text-xs">{w.error_type}</div>}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {result?.reference?.meaning && (
                <div className="text-xs text-gray-500 border-t border-surface-600 pt-2">
                  <span className="text-gray-400 font-medium">Meaning: </span>{result.reference.meaning}
                </div>
              )}
            </>
          )}
        </motion.div>
      )}

    </div>
  )
}

// ─── Main page ────────────────────────────────────────────────────────────────

export default function PronunciationPage() {
  const { user } = useAuth()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [selected, setSelected] = useState(null)
  const [search, setSearch] = useState('')

  const accent = user?.preferences?.accent || 'american'

  useEffect(() => {
    setLoading(true)
    pronunciation.words()
      .then(setData)
      .catch(err => setError(err.message))
      .finally(() => setLoading(false))
  }, [])

  const filtered = (data?.practice_list || []).filter(e =>
    !search || e.word.toLowerCase().includes(search.toLowerCase())
  )

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-8 h-8 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-white mb-1">Pronunciation Trainer</h1>
        <p className="text-gray-400 text-sm">
          Listen to reference pronunciations and practice difficult words.
          {data?.pronunciation_configured
            ? ' Audio assessment is active.'
            : ' Add AZURE_SPEECH_KEY for audio scoring.'}
        </p>
      </div>

      {error && (
        <div className="rounded-xl bg-red-900/30 border border-red-800 px-4 py-3 text-sm text-red-300 mb-6">
          {error}
        </div>
      )}

      {/* Difficult words */}
      <DifficultWords
        words={data?.difficult_words}
        accent={accent}
        onSelect={setSelected}
      />

      {/* Search */}
      <div className="relative mb-6">
        <input
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Search practice words…"
          className="input-field pl-4"
        />
      </div>

      {/* Practice panel */}
      <AnimatePresence>
        {selected && (
          <motion.div
            key={selected.word}
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
          >
            <PracticePanel
              target={selected}
              accent={accent}
              onDone={() => {}}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Word list */}
      <div className="mt-6">
        <h2 className="text-sm font-semibold text-gray-400 uppercase tracking-wider mb-3">
          Practice List ({filtered.length} words)
        </h2>
        {filtered.length === 0 ? (
          <div className="text-center py-12 text-gray-600">No words match "{search}"</div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {filtered.map(entry => (
              <WordCard
                key={entry.word}
                entry={entry}
                accent={accent}
                selected={selected?.word === entry.word}
                onSelectPractice={setSelected}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
