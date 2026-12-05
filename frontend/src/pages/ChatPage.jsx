import { useState, useEffect, useRef, useCallback } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Send,
  Mic,
  Trash2,
  Pencil,
  Check,
  X,
  Zap,
  MessageSquare,
  BookOpen,
  Users,
  ArrowRight,
} from 'lucide-react'
import { chat, streamChat } from '../services/api'
import { useAuth } from '../context/AuthContext'

// ─── helpers ────────────────────────────────────────────────────────────────

const LEVEL_LABEL = { beginner: 'Beginner', intermediate: 'Intermediate', advanced: 'Advanced' }
const ACCENT_LABEL = { british: 'British', american: 'American' }

function levelBadgeClass(level) {
  if (level === 'beginner') return 'badge-green'
  if (level === 'intermediate') return 'badge-blue'
  return 'badge-purple'
}

function accentBadgeClass(accent) {
  return accent === 'british' ? 'badge-purple' : 'badge-blue'
}

const SUGGESTIONS = [
  {
    icon: <MessageSquare size={18} />,
    title: 'Practice small talk',
    prompt: "Let's practice casual small talk. Start a conversation with me.",
  },
  {
    icon: <BookOpen size={18} />,
    title: 'Correct my grammar',
    prompt: 'I want you to correct my grammar as we chat. Can we practice that?',
  },
  {
    icon: <Users size={18} />,
    title: 'Job interview prep',
    prompt: "Let's simulate a job interview. Play the interviewer and ask me questions.",
  },
]

// ─── Typing indicator ───────────────────────────────────────────────────────

function TypingIndicator() {
  return (
    <div className="flex items-start gap-3 message-enter">
      <div className="w-8 h-8 rounded-full bg-gradient-to-br from-brand-600 to-purple-500 flex items-center justify-center shrink-0 text-xs font-bold">
        S
      </div>
      <div className="bg-surface-800 border border-surface-600 rounded-2xl rounded-tl-sm px-4 py-3">
        <div className="flex gap-1.5 items-center h-5">
          <span className="typing-dot" />
          <span className="typing-dot" />
          <span className="typing-dot" />
        </div>
      </div>
    </div>
  )
}

// ─── Single message bubble ──────────────────────────────────────────────────

function MessageBubble({ message }) {
  const isUser = message.role === 'user'
  const isQuickNote =
    !isUser && typeof message.content === 'string' && message.content.startsWith('Quick note:')

  if (isUser) {
    return (
      <div className="flex justify-end message-enter">
        <div className="max-w-[75%] bg-brand-600/30 border border-brand-500/40 rounded-2xl rounded-tr-sm px-4 py-3 text-sm text-white whitespace-pre-wrap">
          {message.content}
        </div>
      </div>
    )
  }

  return (
    <div className="flex items-start gap-3 message-enter">
      <div className="w-8 h-8 rounded-full bg-gradient-to-br from-brand-600 to-purple-500 flex items-center justify-center shrink-0 text-xs font-bold">
        S
      </div>
      <div
        className={`max-w-[75%] rounded-2xl rounded-tl-sm px-4 py-3 text-sm text-gray-100 whitespace-pre-wrap ${
          isQuickNote
            ? 'bg-yellow-900/20 border border-yellow-500/40 text-yellow-200'
            : 'bg-surface-800 border border-surface-600'
        }`}
      >
        {message.content}
      </div>
    </div>
  )
}

// ─── Empty state ─────────────────────────────────────────────────────────────

function EmptyState({ onSuggest }) {
  return (
    <div className="flex flex-col items-center justify-center h-full px-4 text-center gap-8">
      <div>
        <div className="w-16 h-16 rounded-full bg-gradient-to-br from-brand-600 to-purple-500 flex items-center justify-center text-2xl font-bold mx-auto mb-4">
          S
        </div>
        <h2 className="text-xl font-semibold text-white mb-1">SpeakEase AI</h2>
        <p className="text-gray-400 text-sm">Your AI English speaking coach</p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 w-full max-w-2xl">
        {SUGGESTIONS.map((s) => (
          <button
            key={s.title}
            onClick={() => onSuggest(s.prompt)}
            className="card-hover flex flex-col items-start gap-2 text-left group"
          >
            <span className="text-brand-400 group-hover:text-brand-300 transition-colors">
              {s.icon}
            </span>
            <span className="text-sm font-medium text-white">{s.title}</span>
            <span className="text-xs text-gray-500 leading-relaxed">{s.prompt}</span>
            <ArrowRight size={14} className="text-brand-500 mt-auto self-end opacity-0 group-hover:opacity-100 transition-opacity" />
          </button>
        ))}
      </div>
    </div>
  )
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function ChatPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { user } = useAuth()

  const [messages, setMessages] = useState([])
  const [conversationId, setConversationId] = useState(id || null)
  const [title, setTitle] = useState('New conversation')
  const [editingTitle, setEditingTitle] = useState(false)
  const [draftTitle, setDraftTitle] = useState('')
  const [input, setInput] = useState('')
  const [streaming, setStreaming] = useState(false)
  const [typing, setTyping] = useState(false)
  const [error, setError] = useState(null)
  const [micNote, setMicNote] = useState(false)

  const bottomRef = useRef(null)
  const textareaRef = useRef(null)
  const abortRef = useRef(null)

  const level = user?.preferences?.level || user?.level || 'beginner'
  const accent = user?.preferences?.accent || user?.accent || 'american'

  // ── Load existing conversation ──────────────────────────────────────────

  useEffect(() => {
    if (!id) {
      setMessages([])
      setConversationId(null)
      setTitle('New conversation')
      return
    }

    let cancelled = false
    chat.get(id).then((data) => {
      if (cancelled) return
      setConversationId(data.id)
      setTitle(data.title || 'Conversation')
      setMessages(
        (data.messages || []).map((m) => ({
          id: m.id || Math.random().toString(36).slice(2),
          role: m.role,
          content: m.content,
        }))
      )
    }).catch((err) => {
      if (!cancelled) setError(err.message)
    })
    return () => { cancelled = true }
  }, [id])

  // ── Auto-scroll ─────────────────────────────────────────────────────────

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, typing])

  // ── Auto-resize textarea ────────────────────────────────────────────────

  useEffect(() => {
    const el = textareaRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = Math.min(el.scrollHeight, 160) + 'px'
  }, [input])

  // ── Send message ─────────────────────────────────────────────────────────

  const sendMessage = useCallback(async (text) => {
    const trimmed = (text || input).trim()
    if (!trimmed || streaming) return

    setInput('')
    setError(null)

    const userMsg = { id: Date.now().toString(), role: 'user', content: trimmed }
    setMessages((prev) => [...prev, userMsg])
    setTyping(true)
    setStreaming(true)

    const assistantId = (Date.now() + 1).toString()
    let accumulated = ''

    try {
      const body = {
        message: trimmed,
        ...(conversationId ? { conversation_id: conversationId } : {}),
      }

      const gen = streamChat(body)
      let firstChunk = true

      for await (const chunk of gen) {
        // token chunk — stream the text in real time
        if (chunk.token) {
          if (firstChunk) {
            setTyping(false)
            firstChunk = false
            setMessages((prev) => [
              ...prev,
              { id: assistantId, role: 'assistant', content: '' },
            ])
          }
          accumulated += chunk.token
          setMessages((prev) =>
            prev.map((m) => (m.id === assistantId ? { ...m, content: accumulated } : m))
          )
        }

        // done chunk — backend sends { done: true, conversation: { id, title, ... }, message: { ... } }
        if (chunk.done) {
          const convId = chunk.conversation?.id
          const convTitle = chunk.conversation?.title
          if (convId && !conversationId) {
            setConversationId(convId)
            navigate(`/chat/${convId}`, { replace: true })
          }
          if (convTitle) setTitle(convTitle)
          // If the backend returned the full message content, use it (handles edge-case empty stream)
          if (chunk.message?.content && !accumulated) {
            if (firstChunk) {
              setTyping(false)
              firstChunk = false
              setMessages((prev) => [...prev, { id: assistantId, role: 'assistant', content: chunk.message.content }])
            } else {
              setMessages((prev) => prev.map((m) => m.id === assistantId ? { ...m, content: chunk.message.content } : m))
            }
          }
        }

        if (chunk.error) {
          throw new Error(chunk.error)
        }
      }

      if (firstChunk) {
        setTyping(false)
      }
    } catch (err) {
      setTyping(false)
      setMessages((prev) => prev.filter((m) => m.id !== assistantId))
      setError(err.message || 'Failed to send message')
    } finally {
      setStreaming(false)
    }
  }, [input, streaming, conversationId, level, accent, navigate])

  // ── Delete conversation ──────────────────────────────────────────────────

  const handleDelete = useCallback(async () => {
    if (!conversationId) return
    if (!window.confirm('Delete this conversation?')) return
    try {
      await chat.delete(conversationId)
      navigate('/chat', { replace: true })
    } catch (err) {
      setError(err.message)
    }
  }, [conversationId, navigate])

  // ── Title editing ────────────────────────────────────────────────────────

  const startEditTitle = () => {
    setDraftTitle(title)
    setEditingTitle(true)
  }
  const commitTitle = () => {
    if (draftTitle.trim()) setTitle(draftTitle.trim())
    setEditingTitle(false)
  }
  const cancelTitle = () => setEditingTitle(false)

  // ── Keyboard handler for textarea ────────────────────────────────────────

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      sendMessage()
    }
  }

  // ─── Render ──────────────────────────────────────────────────────────────

  return (
    <div className="flex flex-col h-full bg-surface-900">
      {/* Top bar */}
      <div className="flex items-center justify-between px-5 py-3 border-b border-surface-700 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          {editingTitle ? (
            <div className="flex items-center gap-2">
              <input
                autoFocus
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') commitTitle(); if (e.key === 'Escape') cancelTitle() }}
                className="bg-surface-700 border border-surface-500 rounded-lg px-3 py-1 text-sm text-white focus:outline-none focus:border-brand-500 w-56"
              />
              <button onClick={commitTitle} className="text-brand-400 hover:text-brand-300"><Check size={15} /></button>
              <button onClick={cancelTitle} className="text-gray-500 hover:text-gray-300"><X size={15} /></button>
            </div>
          ) : (
            <button
              onClick={startEditTitle}
              className="flex items-center gap-2 group min-w-0"
            >
              <span className="text-sm font-semibold text-white truncate max-w-xs">{title}</span>
              <Pencil size={13} className="text-gray-600 group-hover:text-gray-400 transition-colors shrink-0" />
            </button>
          )}
          <span className={`badge ${levelBadgeClass(level)}`}>
            {LEVEL_LABEL[level] || level}
          </span>
          <span className={`badge ${accentBadgeClass(accent)} hidden sm:inline-flex`}>
            {ACCENT_LABEL[accent] || accent}
          </span>
        </div>
        {conversationId && (
          <button
            onClick={handleDelete}
            className="p-2 rounded-lg text-gray-500 hover:text-red-400 hover:bg-red-900/20 transition-all"
            title="Delete conversation"
          >
            <Trash2 size={16} />
          </button>
        )}
      </div>

      {/* Error banner */}
      <AnimatePresence>
        {error && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            <div className={`mx-4 mt-3 px-4 py-3 rounded-xl text-sm flex items-start justify-between gap-3
              ${error.includes('OPENAI_API_KEY') || error.includes('not configured')
                ? 'bg-yellow-900/30 border border-yellow-700/50 text-yellow-300'
                : 'bg-red-900/30 border border-red-700/50 text-red-300'}`}>
              <div className="flex-1">
                <p className="font-medium mb-0.5">
                  {error.includes('OPENAI_API_KEY') || error.includes('not configured')
                    ? '⚙️ AI not configured'
                    : '⚠️ Error'}
                </p>
                <p className="text-xs opacity-80">{error}</p>
                {(error.includes('OPENAI_API_KEY') || error.includes('not configured')) && (
                  <p className="text-xs mt-1 opacity-70">
                    Open <code className="bg-black/30 px-1 rounded">backend/.env</code> → set <code className="bg-black/30 px-1 rounded">OPENAI_API_KEY=sk-...</code> → save (server reloads automatically).
                  </p>
                )}
              </div>
              <button onClick={() => setError(null)} className="shrink-0 opacity-60 hover:opacity-100 mt-0.5">
                <X size={14} />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Message list */}
      <div className="flex-1 overflow-y-auto px-4 py-5 space-y-4">
        {messages.length === 0 && !streaming && !typing ? (
          <EmptyState onSuggest={(prompt) => sendMessage(prompt)} />
        ) : (
          <>
            {messages.map((msg) => (
              <MessageBubble key={msg.id} message={msg} />
            ))}
            {typing && <TypingIndicator />}
          </>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Mic note tooltip */}
      <AnimatePresence>
        {micNote && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            className="mx-4 mb-2 px-4 py-3 bg-surface-700 border border-surface-500 rounded-xl text-sm text-gray-300 flex items-center justify-between"
          >
            <span>
              🎙️ For live voice practice, go to{' '}
              <span className="text-brand-400 font-medium">Speaking Practice</span> in the sidebar.
            </span>
            <button onClick={() => setMicNote(false)} className="text-gray-500 hover:text-gray-300 ml-3">
              <X size={14} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Input area */}
      <div className="px-4 pb-4 shrink-0">
        <div className="flex items-end gap-2 bg-surface-800 border border-surface-600 rounded-2xl px-3 py-2.5 focus-within:border-brand-500/60 focus-within:ring-1 focus-within:ring-brand-500/20 transition-all">
          <textarea
            ref={textareaRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Type your message… (Enter to send, Shift+Enter for new line)"
            rows={1}
            disabled={streaming}
            className="flex-1 bg-transparent text-white text-sm placeholder-gray-500 resize-none focus:outline-none leading-relaxed py-0.5 max-h-40 disabled:opacity-60"
          />
          <div className="flex items-center gap-1 pb-0.5">
            <button
              onClick={() => setMicNote((v) => !v)}
              className="p-2 rounded-xl text-gray-500 hover:text-brand-400 hover:bg-surface-700 transition-all"
              title="Voice input"
            >
              <Mic size={18} />
            </button>
            <button
              onClick={() => sendMessage()}
              disabled={!input.trim() || streaming}
              className="p-2 rounded-xl bg-brand-600 hover:bg-brand-500 text-white disabled:opacity-40 disabled:cursor-not-allowed transition-all"
              title="Send"
            >
              <Send size={18} />
            </button>
          </div>
        </div>
        <p className="text-center text-xs text-gray-600 mt-2">
          SpeakEase AI may make mistakes. Practice and check important information.
        </p>
      </div>
    </div>
  )
}
