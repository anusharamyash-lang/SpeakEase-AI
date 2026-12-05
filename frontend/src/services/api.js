const BASE = import.meta.env.VITE_API_URL || '/api'

function getToken() {
  return localStorage.getItem('speakease_token')
}

function authHeaders(extra = {}) {
  const token = getToken()
  const headers = { 'Content-Type': 'application/json', ...extra }
  if (token) headers['Authorization'] = `Bearer ${token}`
  return headers
}

async function request(method, path, body, extraHeaders = {}) {
  const opts = {
    method,
    headers: authHeaders(extraHeaders),
  }
  if (body !== undefined) {
    opts.body = JSON.stringify(body)
  }
  const res = await fetch(`${BASE}${path}`, opts)
  if (res.status === 204) return null
  const data = await res.json().catch(() => ({ detail: res.statusText }))
  if (!res.ok) {
    const message = data?.detail || `Request failed (${res.status})`
    const err = new Error(typeof message === 'string' ? message : JSON.stringify(message))
    err.status = res.status
    err.code = data?.code
    throw err
  }
  return data
}

export const api = {
  get:    (path) => request('GET', path),
  post:   (path, body) => request('POST', path, body),
  patch:  (path, body) => request('PATCH', path, body),
  delete: (path) => request('DELETE', path),
}

// Auth
export const auth = {
  register: (body) => api.post('/auth/register', body),
  login:    (body) => api.post('/auth/login', body),
  profile:  () => api.get('/auth/profile'),
  updateProfile: (body) => api.patch('/auth/profile', body),
  updatePreferences: (body) => api.patch('/auth/preferences', body),
  deleteData: () => api.delete('/auth/data'),
}

// Chat
export const chat = {
  history:  () => api.get('/chat/history'),
  get:      (id) => api.get(`/chat/${id}`),
  send:     (body) => api.post('/chat', body),
  delete:   (id) => api.delete(`/chat/${id}`),
}

// Streaming chat – returns an async iterable of token/done/error chunks
export async function* streamChat(body) {
  const token = getToken()
  const headers = { 'Content-Type': 'application/json' }
  if (token) headers['Authorization'] = `Bearer ${token}`

  let res
  try {
    res = await fetch(`${BASE}/chat/stream`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    })
  } catch (networkErr) {
    throw new Error('Cannot reach the server. Make sure the backend is running on port 8000.')
  }

  if (!res.ok) {
    const data = await res.json().catch(() => ({}))
    const detail = data?.detail || `Request failed (${res.status})`
    const code   = data?.code
    if (code === 'not_configured' || res.status === 503) {
      throw new Error('AI is not configured. Add your OPENAI_API_KEY to backend/.env and restart the server.')
    }
    throw new Error(typeof detail === 'string' ? detail : JSON.stringify(detail))
  }

  const reader  = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    const lines = buffer.split('\n')
    buffer = lines.pop() || ''
    for (const line of lines) {
      if (!line.startsWith('data: ')) continue
      try {
        const payload = JSON.parse(line.slice(6))
        // Surface not_configured errors that arrive mid-stream
        if (payload.error) {
          if (payload.error.includes('not_configured') || payload.error.includes('OPENAI_API_KEY')) {
            throw new Error('AI is not configured. Add your OPENAI_API_KEY to backend/.env and restart the server.')
          }
          throw new Error(payload.error)
        }
        yield payload
      } catch (parseErr) {
        if (parseErr instanceof SyntaxError) continue // malformed SSE line, skip
        throw parseErr
      }
    }
  }
}

// Speaking sessions
export const speaking = {
  start: (body) => api.post('/speaking/start', body),
  end:   (body) => api.post('/speaking/end', body),
  get:   (id) => api.get(`/speaking/${id}`),
}

// Role-play
export const roleplay = {
  scenarios: () => api.get('/roleplay/scenarios'),
  start:     (body) => api.post('/roleplay/start', body),
  message:   (body) => api.post('/roleplay/message', body),
  end:       (body) => api.post('/roleplay/end', body),
}

// Evaluation
export const evaluation = {
  analyze:  (body) => api.post('/evaluation/analyze', body),
  history:  () => api.get('/evaluation/history'),
  get:      (id) => api.get(`/evaluation/${id}`),
  delete:   (id) => api.delete(`/evaluation/${id}`),
}

// Vocabulary
export const vocabulary = {
  list:    (q) => api.get(`/vocabulary${q ? `?q=${encodeURIComponent(q)}` : ''}`),
  lookup:  (body) => api.post('/vocabulary/lookup', body),
  save:    (body) => api.post('/vocabulary', body),
  status:  (id, body) => api.patch(`/vocabulary/${id}`, body),
  delete:  (id) => api.delete(`/vocabulary/${id}`),
}

// Progress
export const progress = {
  overview:        () => api.get('/progress/overview'),
  history:         () => api.get('/progress/history'),
  recommendations: () => api.get('/progress/recommendations'),
}

// Challenges
export const challenges = {
  today:    () => api.get('/challenges/today'),
  history:  () => api.get('/challenges/history'),
  complete: (body) => api.post('/challenges/complete', body),
}

// Speech
export const speech = {
  synthesize: (body) => {
    const token = getToken()
    const headers = { 'Content-Type': 'application/json' }
    if (token) headers['Authorization'] = `Bearer ${token}`
    return fetch(`${BASE}/speech/speak`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    })
  },
}

// Pronunciation
export const pronunciation = {
  words:   () => api.get('/pronunciation/words'),
  attempts: (word) => api.get(`/pronunciation/attempts?word=${encodeURIComponent(word)}`),
  practice: (body) => api.post('/pronunciation/practice', body),
}

// Health
export const health = () => api.get('/health')

// WebSocket URL builder
export function wsUrl(path, params = {}) {
  const base = (import.meta.env.VITE_WS_URL || '').replace(/\/$/, '') || ''
  const url = new URL(`${base}${path}`, window.location.href)
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
  const token = getToken()
  if (token) url.searchParams.set('token', token)
  for (const [k, v] of Object.entries(params)) {
    if (v != null) url.searchParams.set(k, v)
  }
  return url.toString()
}
