import { createContext, useCallback, useContext, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { X, CheckCircle2, AlertCircle, Info, AlertTriangle } from 'lucide-react'

const ToastContext = createContext(null)

const typeStyles = {
  success: {
    bar: 'bg-green-500',
    icon: <CheckCircle2 size={18} className="text-green-400 shrink-0" />,
    title: 'text-green-300',
  },
  error: {
    bar: 'bg-red-500',
    icon: <AlertCircle size={18} className="text-red-400 shrink-0" />,
    title: 'text-red-300',
  },
  info: {
    bar: 'bg-brand-500',
    icon: <Info size={18} className="text-brand-400 shrink-0" />,
    title: 'text-brand-300',
  },
  warning: {
    bar: 'bg-yellow-500',
    icon: <AlertTriangle size={18} className="text-yellow-400 shrink-0" />,
    title: 'text-yellow-300',
  },
}

function ToastItem({ toast, onDismiss }) {
  const style = typeStyles[toast.type] ?? typeStyles.info

  return (
    <motion.div
      layout
      initial={{ opacity: 0, x: 60, scale: 0.95 }}
      animate={{ opacity: 1, x: 0, scale: 1 }}
      exit={{ opacity: 0, x: 60, scale: 0.95 }}
      transition={{ type: 'spring', stiffness: 320, damping: 28 }}
      className="relative w-80 overflow-hidden rounded-xl bg-surface-700 border border-surface-600 shadow-2xl"
    >
      {/* colour bar */}
      <div className={`absolute left-0 top-0 h-full w-1 ${style.bar}`} />

      <div className="flex items-start gap-3 pl-4 pr-3 py-3.5">
        {style.icon}
        <div className="flex-1 min-w-0">
          {toast.title && (
            <p className={`text-sm font-semibold leading-snug ${style.title}`}>
              {toast.title}
            </p>
          )}
          {toast.message && (
            <p className="text-sm text-gray-300 mt-0.5 leading-snug">{toast.message}</p>
          )}
        </div>
        <button
          onClick={() => onDismiss(toast.id)}
          className="mt-0.5 text-gray-500 hover:text-gray-300 transition-colors"
        >
          <X size={15} />
        </button>
      </div>
    </motion.div>
  )
}

export function ToastContainer() {
  const { toasts, dismiss } = useToast()

  return (
    <div className="fixed bottom-5 right-5 z-[9999] flex flex-col gap-2.5 items-end">
      <AnimatePresence mode="popLayout">
        {toasts.map((t) => (
          <ToastItem key={t.id} toast={t} onDismiss={dismiss} />
        ))}
      </AnimatePresence>
    </div>
  )
}

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])

  const dismiss = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }, [])

  const toast = useCallback(
    ({ type = 'info', title, message, duration = 4000 }) => {
      const id = Date.now().toString(36) + Math.random().toString(36).slice(2)
      setToasts((prev) => [...prev, { id, type, title, message }])
      setTimeout(() => dismiss(id), duration)
      return id
    },
    [dismiss],
  )

  return (
    <ToastContext.Provider value={{ toasts, toast, dismiss }}>
      {children}
      <ToastContainer />
    </ToastContext.Provider>
  )
}

export function useToast() {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast must be used inside ToastProvider')
  return ctx
}
