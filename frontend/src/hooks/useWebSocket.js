import { useEffect, useRef, useCallback, useState } from 'react'

const HEARTBEAT_INTERVAL_MS = 25000

/**
 * useWebSocket(url, options)
 *
 * options:
 *   onMessage(data)   – called with parsed JSON (or raw string if parse fails)
 *   onOpen()          – called when connection is established
 *   onClose(event)    – called on close
 *   onError(event)    – called on error
 *   enabled           – boolean; when false the socket stays closed (default true)
 *   reconnect         – boolean; whether to auto-reconnect on unexpected close (default false)
 *                       For voice sessions leave this false — the backend closes after each session.
 *
 * returns: { send, close, readyState, connected }
 */
export function useWebSocket(url, options = {}) {
  const {
    onMessage,
    onOpen,
    onClose,
    onError,
    enabled   = true,
    reconnect = false,   // disabled by default — voice sessions must NOT retry
  } = options

  const onMessageRef = useRef(onMessage)
  const onOpenRef    = useRef(onOpen)
  const onCloseRef   = useRef(onClose)
  const onErrorRef   = useRef(onError)

  useEffect(() => { onMessageRef.current = onMessage }, [onMessage])
  useEffect(() => { onOpenRef.current    = onOpen    }, [onOpen])
  useEffect(() => { onCloseRef.current   = onClose   }, [onClose])
  useEffect(() => { onErrorRef.current   = onError   }, [onError])

  const socketRef        = useRef(null)
  const reconnectCount   = useRef(0)
  const reconnectTimer   = useRef(null)
  const heartbeatTimer   = useRef(null)
  const messageQueue     = useRef([])
  const intentionalClose = useRef(false)
  const urlRef           = useRef(url)

  useEffect(() => { urlRef.current = url }, [url])

  const [readyState, setReadyState] = useState(WebSocket.CLOSED)

  const clearHeartbeat = useCallback(() => {
    if (heartbeatTimer.current) {
      clearInterval(heartbeatTimer.current)
      heartbeatTimer.current = null
    }
  }, [])

  const startHeartbeat = useCallback((ws) => {
    clearHeartbeat()
    heartbeatTimer.current = setInterval(() => {
      if (ws.readyState === WebSocket.OPEN) {
        try { ws.send(JSON.stringify({ type: 'ping' })) } catch {}
      }
    }, HEARTBEAT_INTERVAL_MS)
  }, [clearHeartbeat])

  const flushQueue = useCallback((ws) => {
    while (messageQueue.current.length > 0) {
      const msg = messageQueue.current.shift()
      try { ws.send(msg) } catch {}
    }
  }, [])

  const connect = useCallback(() => {
    if (!urlRef.current) return

    const ws = new WebSocket(urlRef.current)
    socketRef.current = ws
    setReadyState(WebSocket.CONNECTING)

    ws.onopen = () => {
      reconnectCount.current = 0
      setReadyState(WebSocket.OPEN)
      startHeartbeat(ws)
      flushQueue(ws)
      onOpenRef.current?.()
    }

    ws.onmessage = (event) => {
      let data
      try { data = JSON.parse(event.data) } catch { data = event.data }
      if (data?.type === 'pong') return
      onMessageRef.current?.(data)
    }

    ws.onerror = () => {
      // Only fire error callback if this wasn't an intentional close
      if (!intentionalClose.current) {
        onErrorRef.current?.()
      }
    }

    ws.onclose = (event) => {
      clearHeartbeat()
      setReadyState(WebSocket.CLOSED)

      if (intentionalClose.current) return

      // Don't fire error on clean close codes (1000 normal, 1001 going away)
      const cleanClose = event.code === 1000 || event.code === 1001
      if (!cleanClose) {
        onCloseRef.current?.(event)
      }

      // Only reconnect if explicitly enabled AND not a policy violation close
      // code 1008 = policy violation (auth/consent failure) — never retry
      const policyViolation = event.code === 1008
      if (reconnect && !policyViolation && reconnectCount.current < 2) {
        const delay = 1000 * Math.pow(2, reconnectCount.current)
        reconnectCount.current += 1
        reconnectTimer.current = setTimeout(connect, delay)
      }
    }
  }, [clearHeartbeat, startHeartbeat, flushQueue, reconnect])

  useEffect(() => {
    if (!enabled || !url) return

    intentionalClose.current = false
    reconnectCount.current   = 0
    connect()

    return () => {
      intentionalClose.current = true
      clearHeartbeat()
      if (reconnectTimer.current) { clearTimeout(reconnectTimer.current); reconnectTimer.current = null }
      if (socketRef.current) { socketRef.current.close(); socketRef.current = null }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, enabled])

  const send = useCallback((data) => {
    const payload = typeof data === 'string' || data instanceof ArrayBuffer
      ? data : JSON.stringify(data)
    const ws = socketRef.current
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(payload)
    } else {
      messageQueue.current.push(payload)
    }
  }, [])

  const close = useCallback((code = 1000, reason = '') => {
    intentionalClose.current = true
    clearHeartbeat()
    if (reconnectTimer.current) { clearTimeout(reconnectTimer.current); reconnectTimer.current = null }
    if (socketRef.current) { socketRef.current.close(code, reason); socketRef.current = null }
    messageQueue.current = []
    setReadyState(WebSocket.CLOSED)
  }, [clearHeartbeat])

  return { send, close, readyState, connected: readyState === WebSocket.OPEN }
}
