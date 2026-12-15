import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import * as api from './api'
import { loadCosmetics } from './cosmetics'
import { startEvents, stopEvents } from './events'
import { leaveVoice } from './voice'
import { forgetCurrentAccount, rememberAccount } from './accounts'
import type { User } from './api'

type Phase = 'loading' | 'out' | 'in' | 'unreachable'

type Ctx = {
  phase: Phase
  profile: User | null
  retry: () => void
  login: (username: string, password: string) => Promise<void>
  login2fa: (ticket: string, code: string) => Promise<void>
  register: (username: string, password: string, signupCode: string) => Promise<void>
  logout: () => Promise<void>
  update: (patch: Parameters<typeof api.updateMe>[0]) => Promise<void>
}

const AuthContext = createContext<Ctx>(null as unknown as Ctx)
export const useAuth = () => useContext(AuthContext)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [phase, setPhase] = useState<Phase>(api.getToken() && api.getServerAddress() ? 'loading' : 'out')
  const [profile, setProfile] = useState<User | null>(null)

  const load = useCallback(async () => {
    if (!api.getToken() || !api.getServerAddress()) return setPhase('out')
    setPhase('loading')
    try {
      setProfile(await api.getMe())
      setPhase('in')
    } catch (e) {
      if (e instanceof api.ApiError && e.status === 401) {
        api.setToken(null)
        setPhase('out')
      } else setPhase('unreachable')
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  // Signale notre présence toutes les 20 s (et récupère un éventuel changement de session)
  useEffect(() => {
    if (phase !== 'in') return
    const t = setInterval(() => {
      api.getMe().catch((e) => {
        if (e instanceof api.ApiError && e.status === 401) {
          api.setToken(null)
          setProfile(null)
          setPhase('out')
        }
      })
    }, 20000)
    return () => clearInterval(t)
  }, [phase])

  // Mémorise la session pour pouvoir basculer entre plusieurs comptes
  useEffect(() => { if (phase === 'in' && profile) rememberAccount(profile.username) }, [phase, profile?.username]) // eslint-disable-line react-hooks/exhaustive-deps

  // Cosmétiques de la boutique (feuille de style fournie par le serveur)
  useEffect(() => {
    if (phase === 'in') void loadCosmetics()
  }, [phase])

  // Flux d'événements en direct : actif tant qu'on est connecté
  useEffect(() => {
    if (phase !== 'in') return
    startEvents()
    return () => stopEvents()
  }, [phase])

  const login = useCallback(async (u: string, p: string) => {
    const user = await api.signIn(u, p)
    setProfile(await api.getMe().catch(() => user))
    setPhase('in')
  }, [])
  const login2fa = useCallback(async (ticket: string, code: string) => {
    const user = await api.signIn2fa(ticket, code)
    setProfile(await api.getMe().catch(() => user))
    setPhase('in')
  }, [])
  const register = useCallback(async (u: string, p: string, c: string) => {
    const user = await api.signUp(u, p, c)
    setProfile(await api.getMe().catch(() => user))
    setPhase('in')
  }, [])
  const logout = useCallback(async () => {
    await leaveVoice()
    forgetCurrentAccount()
    await api.signOut()
    setProfile(null)
    setPhase('out')
  }, [])
  const update = useCallback(async (patch: Parameters<typeof api.updateMe>[0]) => {
    setProfile(await api.updateMe(patch))
  }, [])

  return (
    <AuthContext.Provider value={{ phase, profile, retry: () => void load(), login, login2fa, register, logout, update }}>
      {children}
    </AuthContext.Provider>
  )
}
