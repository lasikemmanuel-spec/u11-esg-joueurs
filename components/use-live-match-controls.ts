'use client'

import { useState } from 'react'
import type { useLiveMatchSession } from '@/components/use-live-match-session'
import { sameNumberSet } from '@/lib/live-match-console-helpers'
import {
  endLivePeriod,
  finishLiveSession,
  isSameLiveFormat,
  pauseLiveSession,
  startLiveSession,
} from '@/lib/live-match-controls'
import { verifyLiveMatchLineup } from '@/lib/live-match-lineup-verification'
import { createLiveMatchSession, getLiveMatchFormat, type LiveMatchSession } from '@/lib/live-match-shared'
import type { MatchSheetEntry } from '@/lib/match-results'
import { saveOfflineLiveMatch } from '@/lib/offline-storage'
import type { TournamentLiveTarget } from '@/lib/tournaments-shared'

type LiveSessionState = ReturnType<typeof useLiveMatchSession>

/**
 * Commandes du chronomètre : coup d'envoi (après vérification de la composition), pause,
 * fin de période, fin du match, réinitialisation et validation du récapitulatif.
 */
export function useLiveMatchControls({
  live,
  match,
  tournamentTarget,
  unlockAudio,
  onReset,
  onFinalized,
}: {
  live: LiveSessionState
  match: MatchSheetEntry
  tournamentTarget: TournamentLiveTarget | null
  unlockAudio: () => void
  /** Vide les saisies en cours (minute, buteur, remplacement) après une réinitialisation. */
  onReset: () => void
  onFinalized: () => void
}) {
  const { session, setSession, now, persistSession, setError, localReadyFormatRef } = live
  const [lineupRefreshNotice, setLineupRefreshNotice] = useState('')

  /**
   * Avant le coup d'envoi, la composition et le format sont revérifiés auprès du serveur.
   * S'ils ont changé, l'écran se met à jour et l'éducateur doit appuyer de nouveau sur Démarrer.
   */
  /** Enregistre un geste sur le chronomètre, avec son heure. */
  const persistClock = (nextSession: LiveMatchSession) =>
    persistSession({ ...nextSession, clockChangedAt: new Date().toISOString() })

  const startOrResume = async () => {
    if (!session) return
    unlockAudio()
    const hadLocalReadyFormat = localReadyFormatRef.current
    localReadyFormatRef.current = false
    let sessionToStart = session
    if (session.phase === 'ready' && typeof navigator !== 'undefined' && !navigator.onLine) {
      setError('Connexion nécessaire pour vérifier la composition avant de démarrer le direct.')
      return
    }
    if (session.phase === 'ready') {
      const verification = await verifyLiveMatchLineup({
        session,
        match,
        tournamentTarget,
        keepLocalFormat: hadLocalReadyFormat,
      })
      if (verification.tournamentContext !== undefined) live.setTournamentContext(verification.tournamentContext)
      if ('error' in verification) {
        setError(verification.error)
        return
      }
      const { lineup, format } = verification
      setError('')
      live.setOfficialLineup(lineup)
      const verifiedSession = { ...session, starters: lineup.starters, substitutes: lineup.substitutes, format }
      if (
        !sameNumberSet(session.starters, lineup.starters) ||
        !sameNumberSet(session.substitutes, lineup.substitutes) ||
        (!tournamentTarget && !isSameLiveFormat(getLiveMatchFormat(session), format))
      ) {
        setSession(verifiedSession)
        saveOfflineLiveMatch(verifiedSession)
        setLineupRefreshNotice('La feuille ou le format du tournoi a changé : vérifie la composition actualisée, puis appuie de nouveau sur Démarrer.')
        return
      }
      setLineupRefreshNotice('')
      sessionToStart = verifiedSession
      setSession(sessionToStart)
      saveOfflineLiveMatch(sessionToStart)
    }
    await persistClock(startLiveSession(sessionToStart, now, new Date().toISOString()))
  }

  const pause = async () => {
    if (!session) return
    await persistClock(pauseLiveSession(session, now))
  }

  const endPeriod = async () => {
    if (!session) return
    const nextSession = endLivePeriod(session, now)
    if (nextSession) await persistClock(nextSession)
  }

  const finishMatch = async () => {
    if (!session) return
    await persistClock(finishLiveSession(session, now))
  }

  const resetMatch = async () => {
    if (!session || !window.confirm('Réinitialiser ce match ? Le score, le chronomètre, les buts, les passes et les minutes jouées seront effacés de la feuille. Les convocations et la composition resteront en place.')) return
    const resetSession = createLiveMatchSession({
      date: session.date,
      team: session.team,
      slotColumn: session.slotColumn,
      ...(tournamentTarget ? {
        tournamentId: tournamentTarget.tournamentId,
        tournamentMatchId: tournamentTarget.matchId,
      } : {}),
      starters: session.starters,
      substitutes: session.substitutes,
      format: getLiveMatchFormat(session),
    })
    await persistSession(resetSession, 'reset')
    localReadyFormatRef.current = false
    onReset()
  }

  const finalize = async () => {
    if (!session || session.phase !== 'finished') return
    const completed = await persistSession(session, 'finalize')
    if (completed.completed) onFinalized()
  }

  return { lineupRefreshNotice, startOrResume, pause, endPeriod, finishMatch, resetMatch, finalize }
}
