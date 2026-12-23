'use client'

import { useEffect, useState } from 'react'
import {
  isActiveLiveMatch,
  isActiveTournamentLiveMatch,
  isSameSheetMatch,
  type ActiveLiveMatch,
} from '@/lib/dashboard-live-matches'
import type { MatchSheetEntry } from '@/lib/match-results'
import type { ActiveTournamentLiveMatch, TournamentLiveTarget } from '@/lib/tournaments-shared'

const REFRESH_INTERVAL_MS = 30_000

/**
 * Directs lancés (matchs du calendrier et de tournoi), rechargés toutes les 30 secondes
 * pour un éducateur connecté, et direct actuellement ouvert à l'écran.
 */
export function useActiveLiveMatches(enabled: boolean) {
  const [sheetMatches, setSheetMatches] = useState<ActiveLiveMatch[]>([])
  const [tournamentMatches, setTournamentMatches] = useState<ActiveTournamentLiveMatch[]>([])
  const [error, setError] = useState('')
  const [sheetMatchToOpen, setSheetMatchToOpen] = useState<MatchSheetEntry | null>(null)
  const [tournamentToOpen, setTournamentToOpen] = useState<TournamentLiveTarget | null>(null)
  // Change quand un direct de tournoi se ferme : la liste et l'écran des tournois se rechargent.
  const [tournamentRefreshToken, setTournamentRefreshToken] = useState(0)

  useEffect(() => {
    if (!enabled) {
      setSheetMatches([])
      setTournamentMatches([])
      setError('')
      return
    }

    let active = true
    const load = () => {
      Promise.all([
        fetch('/api/educators/live-match?active=1', { cache: 'no-store' }).then(async (response) => {
          const result = await response.json() as { error?: string; matches?: unknown }
          if (!response.ok) throw new Error(result.error ?? 'Impossible de charger les matchs en direct.')
          if (!Array.isArray(result.matches) || !result.matches.every(isActiveLiveMatch)) {
            throw new Error('La liste des matchs en direct reçue est invalide.')
          }
          return result.matches
        }),
        fetch('/api/educators/tournaments/live?active=1', { cache: 'no-store' }).then(async (response) => {
          if (!response.ok) return [] as ActiveTournamentLiveMatch[]
          const result = await response.json() as { matches?: unknown }
          return Array.isArray(result.matches) ? result.matches.filter(isActiveTournamentLiveMatch) : []
        }),
      ])
        .then(([nextSheetMatches, nextTournamentMatches]) => {
          if (!active) return
          setSheetMatches(nextSheetMatches)
          setTournamentMatches(nextTournamentMatches)
          setError('')
        })
        .catch((loadError: unknown) => {
          if (!active) return
          setError(loadError instanceof Error ? loadError.message : 'Impossible de charger les matchs en direct.')
        })
    }

    load()
    const interval = window.setInterval(load, REFRESH_INTERVAL_MS)
    return () => {
      active = false
      window.clearInterval(interval)
    }
  }, [enabled, tournamentRefreshToken])

  const closeTournament = () => {
    setTournamentToOpen(null)
    setTournamentRefreshToken((token) => token + 1)
  }

  return {
    sheetMatches,
    tournamentMatches,
    error,
    sheetMatchToOpen,
    tournamentToOpen,
    tournamentRefreshToken,
    openSheetMatch: setSheetMatchToOpen,
    openTournament: setTournamentToOpen,
    closeSheetMatch: () => setSheetMatchToOpen(null),
    closeTournament,
    /** Direct validé : il disparaît tout de suite des raccourcis, sans attendre le prochain rechargement. */
    finalizeSheetMatch: (match: MatchSheetEntry) => {
      setSheetMatches((current) => current.filter((entry) => !isSameSheetMatch(entry.match, match)))
      setSheetMatchToOpen(null)
    },
    finalizeTournament: (matchId: string) => {
      setTournamentMatches((current) => current.filter((item) => item.matchId !== matchId))
      closeTournament()
    },
  }
}

export type ActiveLiveMatches = ReturnType<typeof useActiveLiveMatches>
