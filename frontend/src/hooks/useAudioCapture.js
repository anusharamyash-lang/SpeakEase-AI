import { useRef, useState, useCallback, useEffect } from 'react'

const DEFAULT_SILENCE_THRESHOLD = 0.015  // RMS below this = silence
const DEFAULT_SILENCE_MS        = 1500   // ms of silence before commit
const DEFAULT_CHUNK_MS          = 100    // send a chunk every N ms
const SAMPLE_RATE               = 16000
const SCRIPT_PROCESSOR_FRAMES   = 4096  // buffer size (must be power of 2)

/**
 * Convert a Float32Array of audio samples to Int16 PCM bytes.
 */
function float32ToInt16(float32Array) {
  const int16 = new Int16Array(float32Array.length)
  for (let i = 0; i < float32Array.length; i++) {
    const s = Math.max(-1, Math.min(1, float32Array[i]))
    int16[i] = s < 0 ? s * 0x8000 : s * 0x7fff
  }
  return int16
}

/**
 * Base64-encode an Int16Array's underlying buffer.
 */
function int16ToBase64(int16Array) {
  const bytes = new Uint8Array(int16Array.buffer)
  let binary = ''
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i])
  }
  return btoa(binary)
}

/**
 * Compute RMS (root-mean-square) energy of a Float32 buffer.
 */
function rms(float32Array) {
  let sum = 0
  for (let i = 0; i < float32Array.length; i++) {
    sum += float32Array[i] * float32Array[i]
  }
  return Math.sqrt(sum / float32Array.length)
}

/**
 * useAudioCapture({ onChunk, onCommit, silenceThreshold, silenceMs, chunkMs })
 *
 * onChunk(base64PCM16)  – called with each audio chunk
 * onCommit()            – called when speech→silence transition detected
 * silenceThreshold      – RMS below which is considered silence (default 0.015)
 * silenceMs             – ms of silence before commit fires (default 1500)
 * chunkMs               – how often to send chunks (default 100 ms) [informational only]
 *
 * returns:
 *   start()       – request mic & begin capture
 *   stop()        – stop capture and release mic
 *   mute()        – stop sending chunks (keeps mic open)
 *   unmute()      – resume sending chunks
 *   isMuted       – boolean
 *   isActive      – boolean (mic is open and capturing)
 *   error         – string | null
 *   volumeLevel   – 0–1 current input volume (smoothed)
 */
export function useAudioCapture({
  onChunk,
  onCommit,
  silenceThreshold = DEFAULT_SILENCE_THRESHOLD,
  silenceMs        = DEFAULT_SILENCE_MS,
  chunkMs          = DEFAULT_CHUNK_MS,
} = {}) {
  const [isActive,    setIsActive]    = useState(false)
  const [isMuted,     setIsMuted]     = useState(false)
  const [error,       setError]       = useState(null)
  const [volumeLevel, setVolumeLevel] = useState(0)

  // Refs so audio processor callbacks always see latest values
  const onChunkRef    = useRef(onChunk)
  const onCommitRef   = useRef(onCommit)
  const isMutedRef    = useRef(false)
  const thresholdRef  = useRef(silenceThreshold)
  const silenceMsRef  = useRef(silenceMs)

  useEffect(() => { onChunkRef.current  = onChunk  }, [onChunk])
  useEffect(() => { onCommitRef.current = onCommit }, [onCommit])
  useEffect(() => { thresholdRef.current = silenceThreshold }, [silenceThreshold])
  useEffect(() => { silenceMsRef.current = silenceMs }, [silenceMs])

  // Audio pipeline refs
  const audioContextRef   = useRef(null)
  const streamRef         = useRef(null)
  const sourceNodeRef     = useRef(null)
  const processorNodeRef  = useRef(null)

  // VAD state
  const silenceStartRef   = useRef(null)   // Date.now() when silence began, null if speaking
  const isSpeakingRef     = useRef(false)
  const committedRef      = useRef(false)  // prevent double commit per silence window

  // Accumulate samples for chunk-rate throttling
  const sampleBufferRef   = useRef([])
  const lastChunkTimeRef  = useRef(0)

  const teardown = useCallback(() => {
    if (processorNodeRef.current) {
      processorNodeRef.current.onaudioprocess = null
      processorNodeRef.current.disconnect()
      processorNodeRef.current = null
    }
    if (sourceNodeRef.current) {
      sourceNodeRef.current.disconnect()
      sourceNodeRef.current = null
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop())
      streamRef.current = null
    }
    if (audioContextRef.current) {
      audioContextRef.current.close().catch(() => {})
      audioContextRef.current = null
    }
    silenceStartRef.current  = null
    isSpeakingRef.current    = false
    committedRef.current     = false
    sampleBufferRef.current  = []
    lastChunkTimeRef.current = 0
    setIsActive(false)
    setVolumeLevel(0)
  }, [])

  const start = useCallback(async () => {
    setError(null)

    // Already running
    if (audioContextRef.current) return

    let stream
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          sampleRate:    SAMPLE_RATE,
          channelCount:  1,
          echoCancellation:    true,
          noiseSuppression:    true,
          autoGainControl:     true,
        },
      })
    } catch (err) {
      const msg =
        err.name === 'NotAllowedError'
          ? 'Microphone permission denied.'
          : err.name === 'NotFoundError'
          ? 'No microphone found.'
          : `Microphone error: ${err.message}`
      setError(msg)
      return
    }

    streamRef.current = stream

    // Create AudioContext; prefer the requested sample rate but accept whatever
    // the browser gives us — the processor captures at whatever rate the context
    // actually runs at, which is fine for voice.
    const ctx = new (window.AudioContext || window.webkitAudioContext)({
      sampleRate: SAMPLE_RATE,
      latencyHint: 'interactive',
    })
    audioContextRef.current = ctx

    if (ctx.state === 'suspended') {
      await ctx.resume().catch(() => {})
    }

    const source    = ctx.createMediaStreamSource(stream)
    sourceNodeRef.current = source

    // createScriptProcessor is deprecated but has universal support; fine here
    // because we're only using it for capture, not synthesis.
    // eslint-disable-next-line no-deprecated
    const processor = ctx.createScriptProcessor(SCRIPT_PROCESSOR_FRAMES, 1, 1)
    processorNodeRef.current = processor

    processor.onaudioprocess = (event) => {
      const inputData = event.inputBuffer.getChannelData(0)
      const energy    = rms(inputData)
      const threshold = thresholdRef.current

      // --- Volume level for UI (exponential smoothing) ---
      const smoothed = Math.min(1, energy / (threshold * 4))
      setVolumeLevel(smoothed)

      // --- VAD ---
      const now = Date.now()
      if (energy > threshold) {
        // Speech detected
        isSpeakingRef.current   = true
        silenceStartRef.current = null
        committedRef.current    = false
      } else {
        // Silence
        if (isSpeakingRef.current && silenceStartRef.current === null) {
          silenceStartRef.current = now
        }
        const silenceDuration =
          silenceStartRef.current ? now - silenceStartRef.current : 0
        if (
          isSpeakingRef.current &&
          !committedRef.current &&
          silenceDuration >= silenceMsRef.current
        ) {
          committedRef.current  = true
          isSpeakingRef.current = false
          onCommitRef.current?.()
        }
      }

      // --- Chunk emission ---
      if (isMutedRef.current) return

      // Accumulate samples
      const copy = new Float32Array(inputData.length)
      copy.set(inputData)
      sampleBufferRef.current.push(copy)

      // Emit at the requested chunk rate
      if (now - lastChunkTimeRef.current >= chunkMs) {
        lastChunkTimeRef.current = now

        // Concatenate accumulated frames
        const totalLen = sampleBufferRef.current.reduce((a, b) => a + b.length, 0)
        const merged   = new Float32Array(totalLen)
        let offset = 0
        for (const buf of sampleBufferRef.current) {
          merged.set(buf, offset)
          offset += buf.length
        }
        sampleBufferRef.current = []

        const int16  = float32ToInt16(merged)
        const b64    = int16ToBase64(int16)
        onChunkRef.current?.(b64)
      }
    }

    source.connect(processor)
    // Connect processor to destination so the browser keeps the graph alive,
    // but with zero gain so the user doesn't hear themselves.
    const gainNode = ctx.createGain()
    gainNode.gain.value = 0
    processor.connect(gainNode)
    gainNode.connect(ctx.destination)

    setIsActive(true)
  }, [chunkMs, teardown])

  const stop = useCallback(() => {
    teardown()
  }, [teardown])

  const mute = useCallback(() => {
    isMutedRef.current = true
    setIsMuted(true)
  }, [])

  const unmute = useCallback(() => {
    isMutedRef.current = false
    setIsMuted(false)
  }, [])

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      teardown()
    }
  }, [teardown])

  return { start, stop, mute, unmute, isMuted, isActive, error, volumeLevel }
}
