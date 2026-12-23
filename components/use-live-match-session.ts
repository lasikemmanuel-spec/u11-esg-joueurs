'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { MatchSheetEntry } from '@/lib/match-results'
import type { TournamentLiveContext, TournamentLiveTarget } from '@/lib/tournaments-shared'
import {
  getLiveBase,
  getOfflineLiveMatch,
  getUnsentLiveSession,
  liveMatchKey,
  LIVE_SYNCED_EVENT,
  saveLiveBase,
  type LiveSyncedDetail,
  queuePendingLiveMatch,
  removePendingLiveMatch,
  saveOfflineLiveMatch,
} from '@/lib/offline-storage'
import {
  areLiveSessionsEqual,
  canRefreshLiveMatchLineup,
  createLiveMatchSession,
  DEFAULT_LIVE_MATCH_FORMAT,
  getLiveMatchFormat,
  type LiveMatchSession,
} from '@/lib/live-match-shared'
import { DEFAULT_LIVE_MATCH_SETTINGS, isLiveMatchSettings } from '@/lib/live-match-settings'
import {
  isLiveMatchNetworkError,
  isOfficialLineup,
  isTournamentLiveContext,
} from '@/lib/live-match-console-helpers'

/**
 * Chargement, synchronisation entre appareils et sauvegarde (en ligne ou hors-ligne) d'un match en direct.
 */
export function useLiveMatchSession({
  match,
  starters,
  substitutes,
  tournamentTarget,
}: {
  match: MatchSheetEntry
  starters: number[]
  substitutes: number[]
  tournamentTarget: TournamentLiveTarget | null
}) {
  const [session, setSession] = useState<LiveMatchSession | null>(null)
  const [tournamentContext, setTournamentContext] = useState<TournamentLiveContext | null>(null)
  const [officialLineup, setOfficialLineup] = useState({ starters, substitutes })
  const [now, setNow] = useState(Date.now())
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [liveMatchSettings, setLiveMatchSettings] = useState(DEFAULT_LIVE_MATCH_SETTINGS)
  const [selectedFormatId, setSelectedFormatId] = useState('')
  const [offlineNotice, setOfflineNotice] = useState(false)
  const [remoteUpdateNotice, setRemoteUpdateNotice] = useState(false)
  const lastLocalMutationAt = useRef(0)
  const localReadyFormatRef = useRef(false)

  const persistSession = useCallback(async (rawNextSession: LiveMatchSession, action: 'save' | 'finalize' | 'reset' = 'save') => {
    const nextSession: LiveMatchSession = tournamentTarget
      ? {
          ...rawNextSession,
          tournamentId: tournamentTarget.tournamentId,
          tournamentMatchId: tournamentTarget.matchId,
          slotColumn: 0,
        }
      : rawNextSession
    lastLocalMutationAt.current = Date.now()
    setSaving(true)
    setError('')
    // Sauvegarder immédiatement dans le stockage local offline
    saveOfflineLiveMatch(nextSession)

    // Si le navigateur est explicitement hors ligne
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      queuePendingLiveMatch(nextSession, action)
      setSession(nextSession)
      setOfflineNotice(true)
      setNow(Date.now())
      setSaving(false)
      return nextSession
    }

    try {
      const base = getLiveBase(liveMatchKey(nextSession))
      const response = await fetch(
        tournamentTarget ? '/api/educators/tournaments/live' : '/api/educators/live-match',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(
            tournamentTarget
              ? {
                  action,
                  tournamentId: tournamentTarget.tournamentId,
                  matchId: tournamentTarget.matchId,
                  session: nextSession,
                  base,
                }
              : { action, session: nextSession, base },
          ),
        },
      )
      const result = await response.json() as { error?: string; session?: LiveMatchSession }
      // Validation refusée parce qu'un autre éducateur a saisi entre-temps : on affiche l'ensemble.
      if (response.status === 409 && result.session) {
        removePendingLiveMatch(liveMatchKey(result.session))
        saveLiveBase(result.session)
        saveOfflineLiveMatch(result.session)
        setSession(result.session)
      }
      if (!response.ok) throw new Error(result.error ?? 'Impossible de sauvegarder le match.')
      if (!result.session) throw new Error('La sauvegarde du match est invalide.')
      removePendingLiveMatch(liveMatchKey(nextSession))
      setSession(result.session)
      saveLiveBase(result.session)
      saveOfflineLiveMatch(result.session)
      setOfflineNotice(false)
      setNow(Date.now())
      return result.session
    } catch (saveError) {
      // Si une coupure réseau survient au bord du terrain, on stocke en attente
      const isNetworkError = isLiveMatchNetworkError(
        saveError,
        typeof navigator === 'undefined' || navigator.onLine,
      )

      if (isNetworkError) {
        queuePendingLiveMatch(nextSession, action)
        setSession(nextSession)
        setOfflineNotice(true)
        setNow(Date.now())
        return nextSession
      }
      setError(saveError instanceof Error ? saveError.message : 'Impossible de sauvegarder le match.')
      throw saveError
    } finally {
      setSaving(false)
    }
  }, [tournamentTarget])

  useEffect(() => {
    let active = true
    const offlineCached = getOfflineLiveMatch(
      match.date,
      match.team,
      match.slotColumn,
      tournamentTarget?.matchId,
    )

    const params = tournamentTarget
      ? new URLSearchParams({
          tournamentId: tournamentTarget.tournamentId,
          matchId: tournamentTarget.matchId,
        })
      : new URLSearchParams({
          date: match.date,
          team: match.team,
          slotColumn: String(match.slotColumn),
        })
    const liveEndpoint = tournamentTarget
      ? `/api/educators/tournaments/live?${params}`
      : `/api/educators/live-match?${params}`

    const load = async () => {
      try {
        let settings = DEFAULT_LIVE_MATCH_SETTINGS
        if (!tournamentTarget) {
          try {
            const settingsResponse = await fetch('/api/educators/live-match/settings')
            const settingsResult = await settingsResponse.json() as { error?: string; settings?: unknown }
            if (settingsResponse.ok && isLiveMatchSettings(settingsResult.settings)) {
              settings = settingsResult.settings
            }
          } catch (settingsLoadError) {
            console.warn('Impossible de charger les réglages distants, utilisation des formats par défaut:', settingsLoadError)
            if (typeof navigator !== 'undefined' && !navigator.onLine) {
              setOfflineNotice(true)
            }
          }
        }
        if (!active) return
        setLiveMatchSettings(settings)

        const response = await fetch(liveEndpoint, { cache: 'no-store' })
        const result = await response.json() as {
          error?: string
          session?: LiveMatchSession | null
          officialLineup?: unknown
          tournamentContext?: unknown
        }
        if (!response.ok) throw new Error(result.error ?? 'Impossible de charger le match.')
        const tournament = isTournamentLiveContext(result.tournamentContext) ? result.tournamentContext : null
        setTournamentContext(tournament)
        const latestLineup = isOfficialLineup(result.officialLineup)
          ? result.officialLineup
          : { starters, substitutes }
        if (isOfficialLineup(result.officialLineup)) setOfficialLineup(latestLineup)
        const tournamentFormat = tournament
          ? {
              periods: tournament.periods,
              minutesPerPeriod: tournament.minutesPerPeriod,
              playersOnPitch: tournament.playersOnPitch,
            }
          : null
        const unsent = getUnsentLiveSession(
          liveMatchKey({ ...match, tournamentMatchId: tournamentTarget?.matchId }),
          result.session,
        )
        if (unsent) setOfflineNotice(true)
        const saved = unsent ?? result.session ?? offlineCached
        const initial = saved
          ? {
              ...saved,
              ...(tournamentTarget ? {
                tournamentId: tournamentTarget.tournamentId,
                tournamentMatchId: tournamentTarget.matchId,
                slotColumn: 0,
              } : {}),
              ...(canRefreshLiveMatchLineup(saved)
                ? { ...latestLineup, ...(tournamentFormat ? { format: tournamentFormat } : {}) }
                : {}),
              format: canRefreshLiveMatchLineup(saved)
                ? tournamentFormat ?? saved.format ?? DEFAULT_LIVE_MATCH_FORMAT
                : saved.format ?? DEFAULT_LIVE_MATCH_FORMAT,
            }
          : createLiveMatchSession({
              date: match.date,
              team: match.team,
              slotColumn: tournamentTarget ? 0 : match.slotColumn,
              ...(tournamentTarget ? {
                tournamentId: tournamentTarget.tournamentId,
                tournamentMatchId: tournamentTarget.matchId,
              } : {}),
              starters: latestLineup.starters,
              substitutes: latestLineup.substitutes,
              format: tournamentFormat ?? settings.formats[0],
            })
        if (active) {
          setSession(initial)
          const matchingFormat = settings.formats.find((format) =>
            format.periods === getLiveMatchFormat(initial).periods &&
            format.minutesPerPeriod === getLiveMatchFormat(initial).minutesPerPeriod,
          )
          setSelectedFormatId(matchingFormat?.id ?? '')
          saveOfflineLiveMatch(initial)
          // Avec une saisie en attente, la base reste celle d'avant la coupure.
          if (!unsent) saveLiveBase(result.session ?? initial)
        }
      } catch (loadError) {
        if (!active) return
        if (offlineCached) {
          const cached = {
            ...offlineCached,
            format: offlineCached.format ?? DEFAULT_LIVE_MATCH_FORMAT,
          }
          setSession(cached)
          setSelectedFormatId('')
          setOfflineNotice(true)
        } else if (typeof navigator !== 'undefined' && !navigator.onLine) {
          const offlineFresh = createLiveMatchSession({
            date: match.date,
            team: match.team,
            slotColumn: tournamentTarget ? 0 : match.slotColumn,
            ...(tournamentTarget ? {
              tournamentId: tournamentTarget.tournamentId,
              tournamentMatchId: tournamentTarget.matchId,
            } : {}),
            starters,
            substitutes,
            format: tournamentTarget
              ? {
                  periods: tournamentTarget.periods,
                  minutesPerPeriod: tournamentTarget.minutesPerPeriod,
                  playersOnPitch: tournamentTarget.playersOnPitch,
                }
              : DEFAULT_LIVE_MATCH_FORMAT,
          })
          setSession(offlineFresh)
          setSelectedFormatId('')
          saveOfflineLiveMatch(offlineFresh)
          saveLiveBase(offlineFresh)
          setOfflineNotice(true)
        } else {
          setError(loadError instanceof Error ? loadError.message : 'Impossible de charger le match.')
        }
      } finally {
        if (active) setLoading(false)
      }
    }
    void load()
    return () => { active = false }
  }, [match.date, match.slotColumn, match.team, starters, substitutes, tournamentTarget])

  // Une saisie en attente vient de partir : on reprend la version fusionnée du serveur.
  useEffect(() => {
    const onSynced = (event: Event) => {
      const { key, session: synced, error: syncError } = (event as CustomEvent<LiveSyncedDetail>).detail
      if (key !== liveMatchKey({ ...match, tournamentMatchId: tournamentTarget?.matchId })) return
      setSession(synced)
      setOfflineNotice(false)
      if (syncError) setError(syncError)
    }
    window.addEventListener(LIVE_SYNCED_EVENT, onSynced)
    return () => window.removeEventListener(LIVE_SYNCED_EVENT, onSynced)
  }, [match, tournamentTarget])

  // Polling léger pour synchroniser les actions effectuées depuis un autre appareil (ex: deux éducateurs en direct)
  useEffect(() => {
    if (loading || !session || session.completed) return

    let cancelled = false
    const pollInterval = 6000

    const poll = async () => {
      // Ignorer si l'onglet est masqué, si l'appareil est hors-ligne,
      // si une sauvegarde locale est en cours, ou si une mutation locale a eu lieu il y a moins de 5 secondes
      if (
        document.visibilityState === 'hidden' ||
        (typeof navigator !== 'undefined' && !navigator.onLine) ||
        saving ||
        Date.now() - lastLocalMutationAt.current < 5000
      ) {
        return
      }

      // Tant qu'une saisie attend d'être envoyée, le serveur est en retard sur cet appareil.
      const matchKey = liveMatchKey({ ...match, tournamentMatchId: tournamentTarget?.matchId })
      const hadUnsent = getUnsentLiveSession(matchKey) !== null
      const startedAt = Date.now()

      try {
        const params = tournamentTarget
          ? new URLSearchParams({
              tournamentId: tournamentTarget.tournamentId,
              matchId: tournamentTarget.matchId,
            })
          : new URLSearchParams({
              date: match.date,
              team: match.team,
              slotColumn: String(match.slotColumn),
            })
        const response = await fetch(
          tournamentTarget ? `/api/educators/tournaments/live?${params}` : `/api/educators/live-match?${params}`,
          { cache: 'no-store' },
        )
        if (!response.ok) return
        const result = (await response.json()) as { session?: LiveMatchSession | null; tournamentContext?: unknown }
        if (cancelled || !result.session) return
        // Une saisie faite pendant la lecture rend cette réponse périmée.
        if (lastLocalMutationAt.current >= startedAt || getUnsentLiveSession(matchKey, result.session)) return
        if (hadUnsent && !result.session.completed) {
          // La saisie vient de partir : la prochaine lecture reflétera le serveur à jour.
          return
        }
        setOfflineNotice(false)
        if (isTournamentLiveContext(result.tournamentContext)) setTournamentContext(result.tournamentContext)

        const remote = result.session
        setSession((current) => {
          if (!current) return current
          const nextRemote = current.phase === 'ready' && remote.phase === 'ready' && localReadyFormatRef.current
            ? { ...remote, format: current.format }
            : remote
          saveLiveBase(remote)
          if (areLiveSessionsEqual(current, nextRemote)) return current

          // Si le direct a changé sur le serveur (action d'un autre éducateur)
          saveOfflineLiveMatch(nextRemote)
          setRemoteUpdateNotice(true)
          setTimeout(() => setRemoteUpdateNotice(false), 3000)
          return nextRemote
        })
      } catch {
        // Erreur réseau de polling ignorée pour ne pas perturber l'expérience
      }
    }

    const timer = window.setInterval(() => {
      void poll()
    }, pollInterval)

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void poll()
      }
    }
    document.addEventListener('visibilitychange', onVisibilityChange)

    return () => {
      cancelled = true
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [loading, match.date, match.slotColumn, match.team, saving, session?.completed, tournamentTarget])

  return {
    session,
    setSession,
    tournamentContext,
    setTournamentContext,
    officialLineup,
    setOfficialLineup,
    now,
    setNow,
    loading,
    saving,
    error,
    setError,
    liveMatchSettings,
    setLiveMatchSettings,
    selectedFormatId,
    setSelectedFormatId,
    offlineNotice,
    remoteUpdateNotice,
    localReadyFormatRef,
    persistSession,
  }
}
