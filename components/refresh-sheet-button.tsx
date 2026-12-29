'use client'

import { useCallback, useEffect, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { RefreshCw } from 'lucide-react'

export function RefreshSheetButton({ compact = false }: { compact?: boolean }) {
  const router = useRouter()
  const [canRefresh, setCanRefresh] = useState(false)
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)

  const refreshPermission = useCallback(async () => {
    try {
      const response = await fetch('/api/educators/session', { cache: 'no-store' })
      setCanRefresh(response.ok)
    } catch (cause) {
      console.error('Impossible de vérifier les droits d’actualisation:', cause)
      setCanRefresh(false)
    }
  }, [])

  useEffect(() => {
    void refreshPermission()
    window.addEventListener('educator-session-changed', refreshPermission)
    return () => window.removeEventListener('educator-session-changed', refreshPermission)
  }, [refreshPermission])

  function refresh() {
    setError(null)
    startTransition(async () => {
      try {
        const response = await fetch('/api/refresh-sheet', { method: 'POST' })
        const result = await response.json() as { error?: string }
        if (!response.ok) throw new Error(result.error ?? 'Impossible d’actualiser les données du Sheet.')
        router.refresh()
      } catch (cause) {
        const message = cause instanceof Error ? cause.message : 'Impossible d’actualiser les données du Sheet.'
        if (/server action|action.*not found/i.test(message)) {
          window.location.reload()
          return
        }
        setError(message)
      }
    })
  }

  if (!canRefresh) return null

  return (
    <div className="relative flex items-center">
      <button
        type="button"
        onClick={refresh}
        disabled={isPending}
        aria-busy={isPending}
        aria-label={isPending ? 'Actualisation…' : 'Actualiser les données'}
        title="Actualiser les données"
        className={`inline-flex h-9 min-w-9 items-center justify-center gap-2 rounded-lg px-2 text-sm font-bold text-white transition hover:bg-white/10 disabled:cursor-wait disabled:opacity-70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d4af37] ${compact ? '' : 'border border-white/25 bg-white/10 px-4'}`}
      >
        <RefreshCw aria-hidden="true" className={`size-4 text-amber-300 ${isPending ? 'animate-spin' : ''}`} />
        {!compact && <span>{isPending ? 'Actualisation…' : 'Actualiser les données'}</span>}
      </button>
      {error && <p role="alert" className="absolute top-full right-0 z-30 w-56 rounded-lg bg-red-950 p-2 text-right text-xs text-red-100">{error}</p>}
    </div>
  )
}
