'use client'

import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { getLegacyPendingOfflineCount, getTotalPendingOfflineCount, setOfflineStorageAccount } from '@/lib/offline-storage'

export type EducatorAccess = 'checking' | 'unauthenticated' | 'authenticated' | 'unavailable'
export type ApplicationSession = 'checking' | 'unauthenticated' | 'authenticated' | 'unavailable'
export type AccountRole = 'educator' | 'admin' | 'reader'
export type EducatorIdentity = { username: string; displayName: string; role: AccountRole }

/** Un éducateur ou un admin peut gérer ; un lecteur ne fait que consulter. */
export function canManage(identity: EducatorIdentity | null) {
  return identity?.role === 'admin' || identity?.role === 'educator'
}

/**
 * Session de l'application : vérification au chargement, formulaire de connexion,
 * déconnexion et suivi du compte connecté depuis l'annuaire.
 */
export function useEducatorSession({ onLoggedIn }: { onLoggedIn: (identity: EducatorIdentity) => void }) {
  const router = useRouter()
  const [educatorAccess, setEducatorAccess] = useState<EducatorAccess>('checking')
  const [educatorIdentity, setEducatorIdentity] = useState<EducatorIdentity | null>(null)
  const [applicationSession, setApplicationSession] = useState<ApplicationSession>('checking')
  const [loginUsername, setLoginUsername] = useState('')
  const [loginPassword, setLoginPassword] = useState('')
  const [rememberMe, setRememberMe] = useState(true)
  const [loginError, setLoginError] = useState('')
  const [loginRetryAvailable, setLoginRetryAvailable] = useState(false)
  const [loginPending, setLoginPending] = useState(false)
  const [logoutPending, setLogoutPending] = useState(false)
  const [logoutError, setLogoutError] = useState('')

  const applyIdentity = (identity: EducatorIdentity) => {
    setOfflineStorageAccount(identity.username)
    setEducatorIdentity(identity)
    setEducatorAccess(identity.role === 'reader' ? 'unauthenticated' : 'authenticated')
    setApplicationSession('authenticated')
  }

  useEffect(() => {
    let active = true
    fetch('/api/educators/session', { cache: 'no-store' })
      .then(async (response) => {
        const result = await response.json()
        if (response.status === 401) {
          if (active) {
            setOfflineStorageAccount(null)
            setEducatorAccess('unauthenticated')
            setApplicationSession('unauthenticated')
          }
          return
        }
        if (!response.ok) throw new Error(result.error ?? 'Impossible de vérifier la connexion.')
        if (!active) return
        applyIdentity(result.educator as EducatorIdentity)
      })
      .catch(() => {
        if (active) {
          setEducatorAccess('unavailable')
          setApplicationSession('unavailable')
        }
      })
    return () => { active = false }
  }, [])

  const handleLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setLoginPending(true)
    setLoginError('')
    setLoginRetryAvailable(false)
    let serviceUnavailable = false
    try {
      const response = await fetch('/api/educators/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: loginUsername, password: loginPassword, rememberMe }),
      })
      const result = await response.json()
      serviceUnavailable = response.status >= 500
      if (!response.ok) throw new Error(result.error ?? 'Connexion impossible.')
      const identity = result.educator as EducatorIdentity
      applyIdentity(identity)
      setLoginPassword('')
      onLoggedIn(identity)
      window.dispatchEvent(new Event('educator-session-changed'))
      router.refresh()
    } catch (error) {
      setLoginError(error instanceof Error ? error.message : 'Connexion impossible.')
      setLoginRetryAvailable(serviceUnavailable || error instanceof TypeError)
    } finally {
      setLoginPending(false)
    }
  }

  const handleLogout = async () => {
    const pendingOfflineCount = getTotalPendingOfflineCount()
    const legacyPendingCount = getLegacyPendingOfflineCount()
    const pendingMessage = legacyPendingCount > 0
      ? `${legacyPendingCount} ancienne(s) saisie(s) ne sont pas encore associées à un compte. Il faudra les associer au bon compte avant de les envoyer.`
      : 'Les saisies resteront associées à ce compte sur cet appareil jusqu’à leur envoi.'
    if (
      pendingOfflineCount > 0 &&
      !window.confirm(
        `${pendingOfflineCount} saisie(s) hors-ligne n’ont pas encore été envoyées. ${pendingMessage} Veux-tu te déconnecter quand même ?`,
      )
    ) return

    setLogoutPending(true)
    setLogoutError('')
    try {
      const response = await fetch('/api/educators/session', { method: 'DELETE' })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error ?? 'Déconnexion impossible.')
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.controller?.postMessage({ type: 'CLEAR_CACHE' })
      }
      setEducatorIdentity(null)
      setApplicationSession('unauthenticated')
      setEducatorAccess('unauthenticated')
      setOfflineStorageAccount(null)
      window.dispatchEvent(new Event('educator-session-changed'))
      // Le rechargement repart d'un écran vierge.
      window.location.assign('/')
    } catch (error) {
      setLogoutError(error instanceof Error ? error.message : 'Déconnexion impossible.')
    } finally {
      setLogoutPending(false)
    }
  }

  /** Compte connecté ou déconnecté depuis l'annuaire des éducateurs. */
  const handleEducatorChange = useCallback((identity: EducatorIdentity | null) => {
    setOfflineStorageAccount(identity?.username ?? null)
    setEducatorIdentity((current) => {
      if (
        current?.username === identity?.username &&
        current?.displayName === identity?.displayName &&
        current?.role === identity?.role
      ) return current
      return identity
    })
    if (!identity) setApplicationSession('unauthenticated')
  }, [])

  const handleEducatorAccessChange = useCallback((status: EducatorAccess) => {
    setEducatorAccess(status)
    if (status === 'unauthenticated') setApplicationSession('unauthenticated')
  }, [])

  return {
    educatorAccess,
    educatorIdentity,
    applicationSession,
    login: {
      username: loginUsername,
      setUsername: setLoginUsername,
      password: loginPassword,
      setPassword: setLoginPassword,
      rememberMe,
      setRememberMe,
      error: loginError,
      retryAvailable: loginRetryAvailable,
      pending: loginPending,
      submit: handleLogin,
    },
    logout: {
      pending: logoutPending,
      error: logoutError,
      submit: handleLogout,
    },
    handleEducatorChange,
    handleEducatorAccessChange,
  }
}

export type EducatorLoginForm = ReturnType<typeof useEducatorSession>['login']
