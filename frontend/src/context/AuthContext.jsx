import React, { createContext, useContext, useState, useEffect, useCallback } from 'react'
import { auth } from '../services/api'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)

  const loadProfile = useCallback(async () => {
    const token = localStorage.getItem('speakease_token')
    if (!token) { setLoading(false); return }
    try {
      const data = await auth.profile()
      setUser(data)
    } catch {
      localStorage.removeItem('speakease_token')
      setUser(null)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { loadProfile() }, [loadProfile])

  const login = useCallback(async (email, password) => {
    const data = await auth.login({ email, password })
    localStorage.setItem('speakease_token', data.access_token)
    setUser(data.user)
    return data.user
  }, [])

  const register = useCallback(async (full_name, email, password) => {
    const data = await auth.register({ full_name, email, password })
    localStorage.setItem('speakease_token', data.access_token)
    setUser(data.user)
    return data.user
  }, [])

  const logout = useCallback(() => {
    localStorage.removeItem('speakease_token')
    setUser(null)
  }, [])

  const updateUser = useCallback((updates) => {
    setUser(prev => prev ? { ...prev, ...updates } : prev)
  }, [])

  const refreshProfile = useCallback(async () => {
    try {
      const data = await auth.profile()
      setUser(data)
      return data
    } catch (err) {
      if (err.status === 401) logout()
      throw err
    }
  }, [logout])

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, updateUser, refreshProfile }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
