import { useState, useEffect } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Mic2,
  Theater,
  GraduationCap,
  BarChart2,
  History,
  BookOpen,
  Zap,
  Settings,
  Plus,
  ChevronLeft,
  ChevronRight,
  LogOut,
  Menu,
  X,
  Mic,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'

const NAV_ITEMS = [
  { icon: Mic2,         label: 'Live Speaking',       to: '/live' },
  { icon: Theater,      label: 'AI Role-Play',         to: '/roleplay' },
  { icon: GraduationCap,label: 'Learning Levels',      to: '/levels' },
  { icon: BarChart2,    label: 'My Progress',          to: '/progress' },
  { icon: History,      label: 'Speaking History',     to: '/history' },
  { icon: BookOpen,     label: 'Vocabulary Builder',   to: '/vocabulary' },
  { icon: Mic,          label: 'Pronunciation',        to: '/pronunciation' },
  { icon: Zap,          label: 'Daily Challenges',     to: '/challenges' },
  { icon: Settings,     label: 'Settings',             to: '/settings' },
]

function UserAvatar({ name }) {
  const initials = name
    ? name.split(' ').slice(0, 2).map((n) => n[0]).join('').toUpperCase()
    : '?'
  return (
    <div className="w-8 h-8 rounded-full bg-gradient-to-br from-brand-500 to-purple-500 flex items-center justify-center shrink-0 text-white text-xs font-bold select-none">
      {initials}
    </div>
  )
}

export default function AppLayout() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  // Desktop: open by default; mobile: closed
  const [open, setOpen] = useState(() => window.innerWidth >= 768)
  const [mobileOpen, setMobileOpen] = useState(false)

  // Track desktop vs mobile
  useEffect(() => {
    const handler = () => {
      if (window.innerWidth >= 768) {
        setMobileOpen(false)
      }
    }
    window.addEventListener('resize', handler)
    return () => window.removeEventListener('resize', handler)
  }, [])

  function handleLogout() {
    logout()
    navigate('/login', { replace: true })
  }

  const sidebarContent = (
    <div className="flex flex-col h-full">
      {/* Logo + collapse toggle */}
      <div className="flex items-center justify-between px-4 py-4 border-b border-surface-600">
        <AnimatePresence initial={false}>
          {(open || mobileOpen) && (
            <motion.div
              key="logo-text"
              initial={{ opacity: 0, width: 0 }}
              animate={{ opacity: 1, width: 'auto' }}
              exit={{ opacity: 0, width: 0 }}
              transition={{ duration: 0.2 }}
              className="flex items-center gap-2.5 overflow-hidden"
            >
              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-brand-500 to-purple-500 flex items-center justify-center shrink-0">
                <Mic2 size={16} className="text-white" />
              </div>
              <span className="text-sm font-bold text-white whitespace-nowrap">SpeakEase AI</span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Collapsed: show icon only */}
        {!open && !mobileOpen && (
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-brand-500 to-purple-500 flex items-center justify-center mx-auto">
            <Mic2 size={16} className="text-white" />
          </div>
        )}

        {/* Collapse button — desktop only */}
        <button
          onClick={() => setOpen((v) => !v)}
          className="hidden md:flex items-center justify-center w-7 h-7 rounded-lg text-gray-400 hover:text-white hover:bg-surface-600 transition-colors shrink-0"
        >
          {open ? <ChevronLeft size={15} /> : <ChevronRight size={15} />}
        </button>
      </div>

      {/* New Chat */}
      <div className="px-3 py-3">
        <button
          onClick={() => { navigate('/chat'); setMobileOpen(false) }}
          className={`
            flex items-center gap-2.5 w-full rounded-xl py-2.5 px-3
            bg-brand-600 hover:bg-brand-500 text-white font-medium text-sm
            transition-colors shadow-lg shadow-brand-900/30
            ${!open && !mobileOpen ? 'justify-center' : ''}
          `}
        >
          <Plus size={17} className="shrink-0" />
          <AnimatePresence initial={false}>
            {(open || mobileOpen) && (
              <motion.span
                key="new-chat-label"
                initial={{ opacity: 0, width: 0 }}
                animate={{ opacity: 1, width: 'auto' }}
                exit={{ opacity: 0, width: 0 }}
                transition={{ duration: 0.18 }}
                className="whitespace-nowrap overflow-hidden"
              >
                New Chat
              </motion.span>
            )}
          </AnimatePresence>
        </button>
      </div>

      {/* Nav items */}
      <nav className="flex-1 overflow-y-auto px-2 py-1 space-y-0.5">
        {NAV_ITEMS.map(({ icon: Icon, label, to }) => (
          <NavLink
            key={to}
            to={to}
            onClick={() => setMobileOpen(false)}
            className={({ isActive }) =>
              `flex items-center gap-3 w-full rounded-xl py-2.5 px-3 text-sm font-medium transition-colors group
              ${isActive
                ? 'bg-brand-600/20 text-brand-400 border border-brand-500/25'
                : 'text-gray-400 hover:text-white hover:bg-surface-700'
              }
              ${!open && !mobileOpen ? 'justify-center' : ''}`
            }
          >
            {({ isActive }) => (
              <>
                <Icon
                  size={18}
                  className={`shrink-0 transition-colors ${isActive ? 'text-brand-400' : 'text-gray-500 group-hover:text-gray-300'}`}
                />
                <AnimatePresence initial={false}>
                  {(open || mobileOpen) && (
                    <motion.span
                      key={`label-${to}`}
                      initial={{ opacity: 0, width: 0 }}
                      animate={{ opacity: 1, width: 'auto' }}
                      exit={{ opacity: 0, width: 0 }}
                      transition={{ duration: 0.18 }}
                      className="whitespace-nowrap overflow-hidden"
                    >
                      {label}
                    </motion.span>
                  )}
                </AnimatePresence>
              </>
            )}
          </NavLink>
        ))}
      </nav>

      {/* Bottom: user info + logout */}
      <div className="border-t border-surface-600 px-3 py-3">
        <div className={`flex items-center gap-2.5 ${!open && !mobileOpen ? 'flex-col' : ''}`}>
          <UserAvatar name={user?.full_name || user?.email} />
          <AnimatePresence initial={false}>
            {(open || mobileOpen) && (
              <motion.div
                key="user-info"
                initial={{ opacity: 0, width: 0 }}
                animate={{ opacity: 1, width: 'auto' }}
                exit={{ opacity: 0, width: 0 }}
                transition={{ duration: 0.18 }}
                className="flex-1 min-w-0 overflow-hidden"
              >
                <p className="text-sm font-medium text-white truncate leading-tight">
                  {user?.full_name || 'User'}
                </p>
                <p className="text-xs text-gray-500 truncate leading-tight">{user?.email}</p>
              </motion.div>
            )}
          </AnimatePresence>
          <button
            onClick={handleLogout}
            title="Log out"
            className="p-1.5 rounded-lg text-gray-500 hover:text-red-400 hover:bg-surface-600 transition-colors shrink-0"
          >
            <LogOut size={16} />
          </button>
        </div>
      </div>
    </div>
  )

  return (
    <div className="flex h-screen bg-surface-900 overflow-hidden">
      {/* ── Desktop sidebar ── */}
      <motion.aside
        className="hidden md:flex flex-col bg-[#111111] border-r border-surface-600 overflow-hidden"
        animate={{ width: open ? 240 : 68 }}
        transition={{ type: 'spring', stiffness: 300, damping: 30 }}
      >
        {sidebarContent}
      </motion.aside>

      {/* ── Mobile sidebar overlay ── */}
      <AnimatePresence>
        {mobileOpen && (
          <>
            <motion.div
              className="fixed inset-0 z-40 bg-black/60 md:hidden"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileOpen(false)}
            />
            <motion.aside
              className="fixed inset-y-0 left-0 z-50 w-64 flex flex-col bg-[#111111] border-r border-surface-600 md:hidden"
              initial={{ x: -264 }}
              animate={{ x: 0 }}
              exit={{ x: -264 }}
              transition={{ type: 'spring', stiffness: 320, damping: 30 }}
            >
              {sidebarContent}
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* ── Main content ── */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Mobile top bar */}
        <div className="flex md:hidden items-center gap-3 px-4 py-3 border-b border-surface-600 bg-surface-800">
          <button
            onClick={() => setMobileOpen(true)}
            className="p-1.5 rounded-lg text-gray-400 hover:text-white hover:bg-surface-600 transition-colors"
          >
            <Menu size={20} />
          </button>
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded-lg bg-gradient-to-br from-brand-500 to-purple-500 flex items-center justify-center">
              <Mic2 size={12} className="text-white" />
            </div>
            <span className="text-sm font-bold text-white">SpeakEase AI</span>
          </div>
        </div>

        <main className="flex-1 overflow-auto">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
