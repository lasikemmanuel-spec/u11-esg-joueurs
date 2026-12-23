'use client'

import { useCallback, useEffect, useState } from 'react'

export type MatchEntryStatus = {
  enabled: boolean
  role: 'educator' | 'admin' | 'reader' | null
  displayName: string | null
}

/** Droits de saisie du calendrier, rechargés à chaque connexion ou déconnexion. */
export function useMatchEntryStatus() {
  const [status, setStatus] = useState<MatchEntryStatus | null>(null)

  const refreshStatus = useCallback(() => {
    fetch('/api/match-results', { cache: 'no-store' })
      .then(async (response) => {
        const result = await response.json()
        if (!response.ok) throw new Error(result.error ?? 'Impossible de vérifier les droits.')
        setStatus(result as MatchEntryStatus)
      })
      .catch(() => setStatus({ enabled: false, role: null, displayName: null }))
  }, [])

  useEffect(() => {
    refreshStatus()
    const onSessionChange = () => refreshStatus()
    window.addEventListener('educator-session-changed', onSessionChange)
    return () => window.removeEventListener('educator-session-changed', onSessionChange)
  }, [refreshStatus])

  const canManage = Boolean(status?.enabled && (status.role === 'educator' || status.role === 'admin'))
  return { status, canManage }
}
