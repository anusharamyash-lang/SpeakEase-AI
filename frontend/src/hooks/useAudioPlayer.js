import { useRef, useState, useCallback, useEffect } from 'react'

/**
 * useAudioPlayer()
 *
 * returns:
 *   enqueue(audioBytes, mimeType)  – add an audio chunk to the playback queue
 *   stop()                         – immediately stop playback and clear queue
 *   isSpeaking                     – boolean; true while audio is playing
 *   currentGen                     – generation counter (bumped on stop/setGen)
 *   setGen(n)                      – advance generation to discard queued audio
 */
export function useAudioPlayer() {
  const [isSpeaking,  setIsSpeaking]  = useState(false)
  const [currentGen,  setCurrentGen]  = useState(0)

  const audioCtxRef   = useRef(null)
  const queueRef      = useRef([])        // { bytes: ArrayBuffer, mimeType: string, gen: number }[]
  const playingRef    = useRef(false)
  const genRef        = useRef(0)
  const sourceRef     = useRef(null)      // currently playing AudioBufferSourceNode

  // Lazily create (or resume) the AudioContext.
  const getContext = useCallback(async () => {
    if (!audioCtxRef.current) {
      audioCtxRef.current = new (window.AudioContext || window.webkitAudioContext)()
    }
    if (audioCtxRef.current.state === 'suspended') {
      await audioCtxRef.current.resume().catch(() => {})
    }
    return audioCtxRef.current
  }, [])

  const playNext = useCallback(async () => {
    if (playingRef.current) return
    if (queueRef.current.length === 0) {
      setIsSpeaking(false)
      return
    }

    // Discard stale generations
    while (
      queueRef.current.length > 0 &&
      queueRef.current[0].gen !== genRef.current
    ) {
      queueRef.current.shift()
    }

    if (queueRef.current.length === 0) {
      setIsSpeaking(false)
      return
    }

    const item = queueRef.current.shift()
    playingRef.current = true
    setIsSpeaking(true)

    try {
      const ctx = await getContext()

      // decodeAudioData requires a copy because it detaches the buffer
      const copy = item.bytes.slice(0)
      const audioBuffer = await ctx.decodeAudioData(copy)

      // Check generation again after the async decode
      if (item.gen !== genRef.current) {
        playingRef.current = false
        playNext()
        return
      }

      const source = ctx.createBufferSource()
      source.buffer = audioBuffer
      source.connect(ctx.destination)
      sourceRef.current = source

      source.onended = () => {
        sourceRef.current = null
        playingRef.current = false
        playNext()
      }

      source.start(0)
    } catch (err) {
      // Decode failed; skip this chunk and try the next
      console.warn('[useAudioPlayer] decode error, skipping chunk:', err)
      playingRef.current = false
      playNext()
    }
  }, [getContext])

  /**
   * enqueue(audioBytes, mimeType)
   *
   * audioBytes – ArrayBuffer or base64 string of encoded audio (e.g. mp3)
   * mimeType   – e.g. 'audio/mpeg' (informational; decodeAudioData sniffs it)
   */
  const enqueue = useCallback((audioBytes, mimeType = 'audio/mpeg') => {
    let buffer
    if (typeof audioBytes === 'string') {
      // Base64 → ArrayBuffer
      const binary = atob(audioBytes)
      buffer = new ArrayBuffer(binary.length)
      const view = new Uint8Array(buffer)
      for (let i = 0; i < binary.length; i++) {
        view[i] = binary.charCodeAt(i)
      }
    } else if (audioBytes instanceof ArrayBuffer) {
      buffer = audioBytes
    } else if (ArrayBuffer.isView(audioBytes)) {
      buffer = audioBytes.buffer.slice(
        audioBytes.byteOffset,
        audioBytes.byteOffset + audioBytes.byteLength
      )
    } else {
      console.warn('[useAudioPlayer] enqueue: unsupported type', typeof audioBytes)
      return
    }

    queueRef.current.push({ bytes: buffer, mimeType, gen: genRef.current })
    playNext()
  }, [playNext])

  /** Stop playback immediately and discard everything in the queue. */
  const stop = useCallback(() => {
    genRef.current += 1
    setCurrentGen(genRef.current)

    // Clear queue
    queueRef.current = []

    // Stop any active source
    if (sourceRef.current) {
      try {
        sourceRef.current.onended = null
        sourceRef.current.stop()
      } catch {
        // already stopped
      }
      sourceRef.current = null
    }

    playingRef.current = false
    setIsSpeaking(false)
  }, [])

  /**
   * Advance the generation counter — subsequent enqueued chunks will be played,
   * but anything already in the queue from before this call is discarded.
   */
  const setGen = useCallback((n) => {
    genRef.current = n
    setCurrentGen(n)
    // Drop old items
    queueRef.current = queueRef.current.filter(item => item.gen === n)
  }, [])

  // Close AudioContext on unmount
  useEffect(() => {
    return () => {
      stop()
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => {})
        audioCtxRef.current = null
      }
    }
  }, [stop])

  return { enqueue, stop, isSpeaking, currentGen, setGen }
}
