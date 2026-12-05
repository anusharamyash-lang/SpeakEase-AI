import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider, useAuth } from './context/AuthContext'
import { ToastProvider } from './components/ui/Toast'
import LoadingSpinner from './components/ui/LoadingSpinner'
import AppLayout from './layouts/AppLayout'

import LoginPage from './pages/LoginPage'
import RegisterPage from './pages/RegisterPage'
import ChatPage from './pages/ChatPage'
import LiveSpeakingPage from './pages/LiveSpeakingPage'
import RoleplayPage from './pages/RoleplayPage'
import RoleplaySessionPage from './pages/RoleplaySessionPage'
import LevelsPage from './pages/LevelsPage'
import ProgressPage from './pages/ProgressPage'
import HistoryPage from './pages/HistoryPage'
import VocabularyPage from './pages/VocabularyPage'
import ChallengesPage from './pages/ChallengesPage'
import SettingsPage from './pages/SettingsPage'
import PronunciationPage from './pages/PronunciationPage'

function RequireAuth({ children }) {
  const { user, loading } = useAuth()
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: '#0a0a0a' }}>
        <LoadingSpinner size="lg" />
      </div>
    )
  }
  return user ? children : <Navigate to="/login" replace />
}

function RedirectIfAuthed({ children }) {
  const { user, loading } = useAuth()
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: '#0a0a0a' }}>
        <LoadingSpinner size="lg" />
      </div>
    )
  }
  return user ? <Navigate to="/chat" replace /> : children
}

function RootRedirect() {
  const { user, loading } = useAuth()
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: '#0a0a0a' }}>
        <LoadingSpinner size="lg" />
      </div>
    )
  }
  return <Navigate to={user ? '/chat' : '/login'} replace />
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ToastProvider>
          <Routes>
            <Route path="/" element={<RootRedirect />} />

            <Route path="/login" element={<RedirectIfAuthed><LoginPage /></RedirectIfAuthed>} />
            <Route path="/register" element={<RedirectIfAuthed><RegisterPage /></RedirectIfAuthed>} />

            <Route element={<RequireAuth><AppLayout /></RequireAuth>}>
              <Route path="/chat" element={<ChatPage />} />
              <Route path="/chat/:id" element={<ChatPage />} />
              <Route path="/live" element={<LiveSpeakingPage />} />
              <Route path="/roleplay" element={<RoleplayPage />} />
              <Route path="/roleplay/:sessionId" element={<RoleplaySessionPage />} />
              <Route path="/levels" element={<LevelsPage />} />
              <Route path="/progress" element={<ProgressPage />} />
              <Route path="/history" element={<HistoryPage />} />
              <Route path="/vocabulary" element={<VocabularyPage />} />
              <Route path="/challenges" element={<ChallengesPage />} />
              <Route path="/pronunciation" element={<PronunciationPage />} />
              <Route path="/settings" element={<SettingsPage />} />
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </ToastProvider>
      </AuthProvider>
    </BrowserRouter>
  )
}
