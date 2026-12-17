'use client'

import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { Flag, Pause, Play, RotateCcw, Settings2, Volume2, VolumeX, WifiOff } from 'lucide-react'
import type { MatchSheetEntry } from '@/lib/match-results'
import type { PublicPlayer } from '@/lib/players'
import { getTournamentMaxSubstitutes, type TournamentLiveTarget } from '@/lib/tournaments-shared'
import { LiveMatchEventList } from '@/components/live-match-event-list'
import { LiveMatchHeader } from '@/components/live-match-header'
import { LiveMatchFormatSettings } from '@/components/live-match-format-settings'
import { TournamentFormatEditor } from '@/components/live-match-tournament-format'
import { LiveMatchPlayingTime } from '@/components/live-match-playing-time'
import { LiveMatchLineupCorrection } from '@/components/live-match-lineup-correction'
import { LiveGoalEntrySection, LiveMobileGoalDialog } from '@/components/live-match-goal-entry'
import { SubstitutionEntryForm } from '@/components/live-match-substitution-form'
import { LiveMatchFinalReview } from '@/components/live-match-final-review'
import { LiveMatchMobileActions } from '@/components/live-match-mobile-actions'
import { LiveMatchForgottenSubstitutionDialog } from '@/components/live-match-forgotten-substitution'
import { useLiveMatchSession } from '@/components/use-live-match-session'
import { useLiveMatchClock } from '@/components/use-live-match-clock'
import { saveOfflineLiveMatch } from '@/lib/offline-storage'
import {
  calculateLiveMatchSummary,
  createLiveMatchSession,
  DEFAULT_LIVE_MATCH_FORMAT,
  getLiveElapsedSeconds,
  getLiveMatchFormat,
  getLiveMinute,
  getLivePlayersAtMinute,
  getLivePeriodTargetSeconds,
  getLivePlayersOnPitch,
  insertLiveMatchEvent,
  type LiveMatchEvent,
  type LiveMatchFormat,
  type LiveMatchSession,
} from '@/lib/live-match-shared'
import {
  getLiveMatchFormatLabel,
  isLiveMatchSettings,
  type LiveMatchSettings,
} from '@/lib/live-match-settings'
import {
  formatClock,
  isOfficialLineup,
  isTournamentLiveContext,
  playerName,
  sameNumberSet,
} from '@/lib/live-match-console-helpers'

export function LiveMatchConsole({
  match,
  players,
  starters,
  substitutes,
  tournamentTarget = null,
  onClose,
  onFinalized,
}: {
  match: MatchSheetEntry
  players: PublicPlayer[]
  starters: number[]
  substitutes: number[]
  tournamentTarget?: TournamentLiveTarget | null
  onClose: () => void
  onFinalized: () => void
}) {
  const {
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
  } = useLiveMatchSession({ match, starters, substitutes, tournamentTarget })
  const { soundEnabled, setSoundEnabled, unlockAudio } = useLiveMatchClock(session, setNow)
  const [lineupRefreshNotice, setLineupRefreshNotice] = useState('')
  const [mounted, setMounted] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [settingsSaving, setSettingsSaving] = useState(false)
  const [eventMinuteOverride, setEventMinuteOverride] = useState<string | null>(null)
  const [scorerNumber, setScorerNumber] = useState('')
  const [assistNumber, setAssistNumber] = useState('')
  const [playerOut, setPlayerOut] = useState('')
  const [playerIn, setPlayerIn] = useState('')
  const [showReview, setShowReview] = useState(false)
  const [forgottenSubstitutionOpen, setForgottenSubstitutionOpen] = useState(false)
  const [mobileSubstitutionRequest, setMobileSubstitutionRequest] = useState(0)
  const [mobileGoalOpen, setMobileGoalOpen] = useState(false)
  const [editingEventId, setEditingEventId] = useState<string | null>(null)
  const [editingEventMinute, setEditingEventMinute] = useState('')
  const [editingEventScorerNumber, setEditingEventScorerNumber] = useState('')
  const [editingEventAssistNumber, setEditingEventAssistNumber] = useState('')

  useEffect(() => {
    setMounted(true)
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || saving) return
      if (forgottenSubstitutionOpen) {
        setForgottenSubstitutionOpen(false)
        return
      }
      onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [forgottenSubstitutionOpen, onClose, saving])

  const elapsedSeconds = session ? getLiveElapsedSeconds(session, now) : 0
  const sessionFormat = session ? getLiveMatchFormat(session) : DEFAULT_LIVE_MATCH_FORMAT
  const maximumMatchMinute = sessionFormat.periods * sessionFormat.minutesPerPeriod
  const currentMatchMinute = session ? getLiveMinute(session, now) : 1
  const periodTargetSeconds = session ? getLivePeriodTargetSeconds(session) : null
  const isPeriodOvertime = Boolean(
    session &&
      session.phase !== 'ready' &&
      session.phase !== 'halftime' &&
      session.phase !== 'secondHalftime' &&
      session.phase !== 'finished' &&
      periodTargetSeconds !== null &&
      elapsedSeconds >= periodTargetSeconds,
  )
  const overtimeSeconds = isPeriodOvertime && periodTargetSeconds !== null
    ? elapsedSeconds - periodTargetSeconds
    : 0
  const canEndCurrentPeriod = Boolean(
    session &&
      ((session.phase === 'firstHalf' && sessionFormat.periods >= 2) ||
        (session.phase === 'secondHalf' && sessionFormat.periods === 3)),
  )
  const periodTitle = !session
    ? ''
    : session.phase === 'finished'
      ? 'Fin du match'
      : session.phase === 'halftime' || session.phase === 'secondHalftime'
        ? `Pause après la période ${session.phase === 'halftime' ? 1 : 2}`
        : isPeriodOvertime
          ? `Période ${session.phase === 'thirdPeriod' ? 3 : session.phase === 'secondHalf' ? 2 : 1} · Temps additionnel`
          : `Période ${session.phase === 'thirdPeriod' ? 3 : session.phase === 'secondHalf' ? 2 : 1}`
  const summaryState = useMemo(() => {
    if (!session) return { summary: null, error: '' }
    try {
      return { summary: calculateLiveMatchSummary(session, now), error: '' }
    } catch (summaryError) {
      return {
        summary: null,
        error: summaryError instanceof Error ? summaryError.message : 'Impossible de calculer le récapitulatif du match.',
      }
    }
  }, [now, session])
  const summary = summaryState.summary
  const eventMinute = session
    ? eventMinuteOverride === null ? currentMatchMinute : Number(eventMinuteOverride)
    : 1
  const eventMinuteForLineup = Number.isSafeInteger(eventMinute) && eventMinute >= 1
    ? eventMinute
    : currentMatchMinute
  const onPitch = useMemo(
    () => session ? getLivePlayersOnPitch(session) : new Set<number>(),
    [session],
  )
  const activePlayers = useMemo(
    () => players.filter((player) => onPitch.has(player.number)),
    [onPitch, players],
  )
  const activePlayerOptions = useMemo(
    () => activePlayers.map((player) => ({
      value: String(player.number),
      label: `${player.firstName} ${player.lastName}`,
      secondary: player.position,
    })),
    [activePlayers],
  )
  const assistPlayerOptions = useMemo(
    () => activePlayerOptions.filter((option) => option.value !== scorerNumber),
    [activePlayerOptions, scorerNumber],
  )
  const playersAtEventMinute = useMemo(
    () => session ? getLivePlayersAtMinute(session, eventMinuteForLineup) : new Set<number>(),
    [eventMinuteForLineup, session],
  )
  const benchPlayers = useMemo(
    () => players.filter((player) => session &&
      [...session.starters, ...session.substitutes].includes(player.number) &&
      !playersAtEventMinute.has(player.number),
    ),
    [playersAtEventMinute, players, session],
  )
  const substitutionPitchPlayers = useMemo(
    () => players.filter((player) => playersAtEventMinute.has(player.number),
    ),
    [playersAtEventMinute, players],
  )

  const saveEvent = async (event: LiveMatchEvent) => {
    if (!session) return
    const nextSession = insertLiveMatchEvent(session, event)
    try {
      calculateLiveMatchSummary(nextSession, now)
    } catch (eventError) {
      setError(eventError instanceof Error ? eventError.message : 'Ce changement ne correspond pas à la chronologie du match.')
      throw eventError
    }
    await persistSession(nextSession)
    setEventMinuteOverride(null)
  }

  const removeEvent = async (eventId: string) => {
    if (!session) return
    const nextSession = { ...session, events: session.events.filter((event) => event.id !== eventId) }
    try {
      calculateLiveMatchSummary(nextSession, now)
    } catch (eventError) {
      setError(eventError instanceof Error ? eventError.message : 'Cette suppression rend la chronologie du match invalide.')
      return
    }
    await persistSession(nextSession)
  }

  const saveEventMinute = async (eventId: string) => {
    if (!session) return
    const minute = Number(editingEventMinute)
    if (!Number.isSafeInteger(minute) || minute < 1 || minute > getLiveMinute(session, now)) {
      setError(`Saisis une minute entre 1 et ${getLiveMinute(session, now)}.`)
      return
    }
    if (
      editingEventScorerNumber &&
      editingEventAssistNumber &&
      editingEventScorerNumber === editingEventAssistNumber
    ) {
      setError('Le buteur et le passeur doivent être deux joueurs différents.')
      return
    }
    const events = session.events
      .map((event) => {
        if (event.id !== eventId) return event
        if (event.kind !== 'goal' || event.side !== 'for') return { ...event, minute }
        return {
          ...event,
          minute,
          scorerNumber: editingEventScorerNumber ? Number(editingEventScorerNumber) : undefined,
          assistNumber: editingEventAssistNumber ? Number(editingEventAssistNumber) : undefined,
        }
      })
      .sort((left, right) => left.minute - right.minute)
    const nextSession = { ...session, events }
    try {
      calculateLiveMatchSummary(nextSession, now)
    } catch (eventError) {
      setError(eventError instanceof Error ? eventError.message : 'Cette modification rend la chronologie du match invalide.')
      return
    }
    await persistSession(nextSession)
    setEditingEventId(null)
    setEditingEventMinute('')
    setEditingEventScorerNumber('')
    setEditingEventAssistNumber('')
  }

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
      let verifiedLineup: { starters: number[]; substitutes: number[] }
      let verifiedFormat = session.format ?? DEFAULT_LIVE_MATCH_FORMAT
      try {
        if (tournamentTarget) {
          const params = new URLSearchParams({
            tournamentId: tournamentTarget.tournamentId,
            matchId: tournamentTarget.matchId,
          })
          const response = await fetch(`/api/educators/tournaments/live?${params}`, { cache: 'no-store' })
          const result = await response.json() as { error?: string; officialLineup?: unknown; tournamentContext?: unknown }
          if (!response.ok) throw new Error(result.error ?? 'Impossible de vérifier le match de tournoi.')
          const latestTournament = isTournamentLiveContext(result.tournamentContext) ? result.tournamentContext : null
          setTournamentContext(latestTournament)
          verifiedLineup = isOfficialLineup(result.officialLineup)
            ? result.officialLineup
            : { starters: session.starters, substitutes: session.substitutes }
          if (verifiedLineup.starters.length === 0) {
            throw new Error('Sélectionne au moins 1 titulaire avant de démarrer le direct.')
          }
          if (latestTournament && verifiedLineup.starters.length > latestTournament.playersOnPitch) {
            throw new Error(`Ce tournoi autorise ${latestTournament.playersOnPitch} titulaires maximum sur le terrain.`)
          }
          verifiedFormat = hadLocalReadyFormat && session.format
            ? session.format
            : latestTournament
              ? { periods: latestTournament.periods, minutesPerPeriod: latestTournament.minutesPerPeriod, playersOnPitch: latestTournament.playersOnPitch }
              : session.format ?? DEFAULT_LIVE_MATCH_FORMAT
        } else {
          const params = new URLSearchParams({
            date: match.date,
            team: match.team,
            slotColumn: String(match.slotColumn),
          })
          const response = await fetch(`/api/educators/live-match?${params}`, { cache: 'no-store' })
          const result = await response.json() as { error?: string; officialLineup?: unknown; tournamentContext?: unknown }
          if (!response.ok) throw new Error(result.error ?? 'Impossible de vérifier la feuille officielle.')
          if (!isOfficialLineup(result.officialLineup)) {
            throw new Error('Enregistre d’abord les titulaires et remplaçants sur la feuille officielle.')
          }
          verifiedLineup = result.officialLineup
          const latestTournament = isTournamentLiveContext(result.tournamentContext) ? result.tournamentContext : null
          setTournamentContext(latestTournament)
          if (latestTournament && verifiedLineup.starters.length !== latestTournament.playersOnPitch) {
            throw new Error(`Le tournoi se joue à ${latestTournament.playersOnPitch} sur le terrain : corrige le nombre de titulaires sur la feuille avant de démarrer.`)
          }
          if (latestTournament && verifiedLineup.substitutes.length > getTournamentMaxSubstitutes(latestTournament.surface)) {
            throw new Error(`Ce tournoi accepte ${getTournamentMaxSubstitutes(latestTournament.surface)} remplaçants maximum : corrige la feuille avant de démarrer.`)
          }
          verifiedFormat = latestTournament
            ? { periods: latestTournament.periods, minutesPerPeriod: latestTournament.minutesPerPeriod, playersOnPitch: latestTournament.playersOnPitch }
            : session.format ?? DEFAULT_LIVE_MATCH_FORMAT
        }
      } catch (verificationError) {
        setError(verificationError instanceof Error ? verificationError.message : 'Impossible de vérifier la feuille officielle.')
        return
      }
      setError('')
      setOfficialLineup(verifiedLineup)
      const currentFormat = getLiveMatchFormat(session)
      const formatChanged = currentFormat.periods !== verifiedFormat.periods ||
        currentFormat.minutesPerPeriod !== verifiedFormat.minutesPerPeriod ||
        (currentFormat.playersOnPitch ?? 8) !== (verifiedFormat.playersOnPitch ?? 8)
      if (
        !sameNumberSet(session.starters, verifiedLineup.starters) ||
        !sameNumberSet(session.substitutes, verifiedLineup.substitutes) ||
        (!tournamentTarget && formatChanged)
      ) {
        const refreshedSession = {
          ...session,
          starters: verifiedLineup.starters,
          substitutes: verifiedLineup.substitutes,
          format: verifiedFormat,
        }
        setSession(refreshedSession)
        saveOfflineLiveMatch(refreshedSession)
        setLineupRefreshNotice('La feuille ou le format du tournoi a changé : vérifie la composition actualisée, puis appuie de nouveau sur Démarrer.')
        return
      }
      setLineupRefreshNotice('')
      sessionToStart = {
        ...session,
        starters: verifiedLineup.starters,
        substitutes: verifiedLineup.substitutes,
        format: verifiedFormat,
      }
      setSession(sessionToStart)
      saveOfflineLiveMatch(sessionToStart)
    }
    const phase = sessionToStart.phase === 'ready'
      ? 'firstHalf'
      : sessionToStart.phase === 'halftime'
        ? 'secondHalf'
        : sessionToStart.phase === 'secondHalftime'
          ? 'thirdPeriod'
          : sessionToStart.phase
    const startedAt = sessionToStart.startedAt ?? (
      sessionToStart.phase === 'ready' ? new Date().toISOString() : undefined
    )
    const historyStartedAt = sessionToStart.historyStartedAt ?? (
      sessionToStart.phase === 'ready' ? startedAt : undefined
    )
    await persistSession({
      ...sessionToStart,
      ...(startedAt ? { startedAt } : {}),
      ...(historyStartedAt ? { historyStartedAt } : {}),
      phase,
      elapsedSeconds: getLiveElapsedSeconds(sessionToStart, now),
      runningSince: new Date().toISOString(),
    })
  }

  const pause = async () => {
    if (!session) return
    const elapsed = getLiveElapsedSeconds(session, now)
    await persistSession({ ...session, elapsedSeconds: elapsed, runningSince: null })
  }

  const endPeriod = async () => {
    if (!session) return
    const format = getLiveMatchFormat(session)
    const elapsed = getLiveElapsedSeconds(session, now)
    if (session.phase === 'firstHalf') {
      await persistSession({
        ...session,
        elapsedSeconds: elapsed,
        runningSince: null,
        phase: 'halftime',
        periodEndSeconds: [elapsed],
      })
      return
    }
    if (session.phase === 'secondHalf' && format.periods === 3) {
      const firstEnd = session.periodEndSeconds?.[0] ?? format.minutesPerPeriod * 60
      await persistSession({
        ...session,
        elapsedSeconds: elapsed,
        runningSince: null,
        phase: 'secondHalftime',
        periodEndSeconds: [firstEnd, elapsed],
      })
    }
  }

  const finishMatch = async () => {
    if (!session) return
    await persistSession({
      ...session,
      elapsedSeconds: getLiveElapsedSeconds(session, now),
      runningSince: null,
      phase: 'finished',
    })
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
    setEventMinuteOverride(null)
    setScorerNumber('')
    setAssistNumber('')
    setPlayerOut('')
    setPlayerIn('')
  }

  const addGoal = async (side: 'for' | 'against') => {
    if (!session) return false
    if (!Number.isSafeInteger(eventMinute) || eventMinute < 1 || eventMinute > currentMatchMinute) {
      setError(`Saisis une minute entre 1 et ${currentMatchMinute}.`)
      return false
    }
    const minute = eventMinute
    const event: LiveMatchEvent = side === 'against'
      ? { id: crypto.randomUUID(), kind: 'goal', side, minute }
      : {
          id: crypto.randomUUID(),
          kind: 'goal',
          side,
          minute,
          ...(scorerNumber ? { scorerNumber: Number(scorerNumber) } : {}),
          ...(assistNumber ? { assistNumber: Number(assistNumber) } : {}),
        }
    await saveEvent(event)
    setScorerNumber('')
    setAssistNumber('')
    return true
  }

  const addSubstitution = async () => {
    if (!session || !playerOut || !playerIn) return false
    if (!Number.isSafeInteger(eventMinute) || eventMinute < 1 || eventMinute > currentMatchMinute) {
      setError(`Saisis une minute entre 1 et ${currentMatchMinute}.`)
      return false
    }
    await saveEvent({
      id: crypto.randomUUID(),
      kind: 'substitution',
      minute: Number(eventMinute),
      playerOut: Number(playerOut),
      playerIn: Number(playerIn),
    })
    setPlayerOut('')
    setPlayerIn('')
    return true
  }

  const finalize = async () => {
    if (!session || session.phase !== 'finished') return
    const completed = await persistSession(session, 'finalize')
    if (completed.completed) onFinalized()
  }

  const setFormatForMatch = (formatId: string) => {
    if (!session) return
    const format = liveMatchSettings.formats.find((item) => item.id === formatId)
    if (!format) return
    localReadyFormatRef.current = true
    setSelectedFormatId(format.id)
    setSession({
      ...session,
      format: { periods: format.periods, minutesPerPeriod: format.minutesPerPeriod },
    })
  }

  const saveSettings = async (settings: LiveMatchSettings) => {
    setSettingsSaving(true)
    try {
      const response = await fetch('/api/educators/live-match/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ settings }),
      })
      const result = await response.json() as { error?: string; settings?: unknown }
      if (!response.ok) throw new Error(result.error ?? 'Impossible d’enregistrer les formats.')
      if (!isLiveMatchSettings(result.settings)) throw new Error('Les formats enregistrés sont invalides.')
      setLiveMatchSettings(result.settings)
      if (session?.phase === 'ready' && selectedFormatId) {
        const selectedFormat = result.settings.formats.find((format) => format.id === selectedFormatId)
        if (selectedFormat) {
          setSession({
            ...session,
            format: { periods: selectedFormat.periods, minutesPerPeriod: selectedFormat.minutesPerPeriod },
          })
        }
      }
      setSettingsOpen(false)
    } finally {
      setSettingsSaving(false)
    }
  }

  const setTournamentFormatForMatch = (format: LiveMatchFormat) => {
    if (!session) return
    localReadyFormatRef.current = true
    setSession({ ...session, format })
  }

  const applyLineupCorrection = async (correctedSession: LiveMatchSession) => {
    calculateLiveMatchSummary(correctedSession, now)
    await persistSession(correctedSession)
  }

  const changeScorer = (nextScorer: string) => {
    setScorerNumber(nextScorer)
    if (nextScorer && nextScorer === assistNumber) setAssistNumber('')
  }

  const changeSubstitutionMinute = (minute: string) => {
    setEventMinuteOverride(minute)
    setPlayerOut('')
    setPlayerIn('')
  }

  const goalEntryProps = {
    currentMatchMinute,
    minuteValue: eventMinuteOverride ?? currentMatchMinute,
    saving,
    scorerNumber,
    assistNumber,
    activePlayerOptions,
    assistPlayerOptions,
    onMinuteChange: setEventMinuteOverride,
    onScorerChange: changeScorer,
    onAssistChange: setAssistNumber,
  }

  const substitutionFormProps = {
    currentMatchMinute,
    minuteValue: eventMinuteOverride ?? currentMatchMinute,
    saving,
    playerOut,
    playerIn,
    pitchPlayers: substitutionPitchPlayers,
    benchPlayers,
    onMinuteChange: changeSubstitutionMinute,
    onPlayerOutChange: setPlayerOut,
    onPlayerInChange: setPlayerIn,
  }

  if (!mounted) return null

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="live-match-title"
      className="fixed inset-0 z-[90] overflow-y-auto bg-[#101c41] text-white"
    >
      <LiveMatchHeader
        match={match}
        tournamentTarget={tournamentTarget}
        offlineNotice={offlineNotice}
        remoteUpdateNotice={remoteUpdateNotice}
        saving={saving}
        onClose={onClose}
      />

      <main className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-4 pb-28 sm:pb-10">
        {loading ? (
          <p role="status" className="rounded-2xl bg-white/5 p-6 text-center text-sm text-white/70">Chargement du match…</p>
        ) : !session ? (
          <p role="alert" className="rounded-2xl border border-red-300/30 bg-red-500/10 p-4 text-sm">{error || 'Le match ne peut pas être chargé.'}</p>
        ) : (
          <>
            <section className="rounded-3xl border border-white/10 bg-gradient-to-br from-[#1e3a8a] to-[#172554] p-5 text-center shadow-xl">
              <p className="text-[10px] font-black uppercase tracking-[0.2em] text-amber-300">
                {periodTitle}
              </p>
              {session.phase === 'ready' && tournamentTarget && (
                <TournamentFormatEditor
                  format={sessionFormat}
                  playersOnPitch={tournamentTarget.playersOnPitch}
                  saving={saving}
                  onChange={setTournamentFormatForMatch}
                />
              )}
              {session.phase === 'ready' && !tournamentTarget && (
                <div className="mx-auto mt-3 flex max-w-xl flex-wrap items-end justify-center gap-2 text-left">
                  <label className="min-w-52 flex-1 text-xs font-bold text-white/75">
                    Format de ce match
                    <select
                      value={selectedFormatId}
                      disabled={saving || settingsSaving}
                      onChange={(event) => setFormatForMatch(event.target.value)}
                      className="mt-1 h-10 w-full rounded-lg border border-white/15 bg-[#101c41] px-3 text-sm text-white"
                    >
                      {!selectedFormatId && <option value="">Format actuel · {getLiveMatchFormatLabel(sessionFormat)}</option>}
                      {liveMatchSettings.formats.map((format) => (
                        <option key={format.id} value={format.id}>{getLiveMatchFormatLabel(format)}</option>
                      ))}
                    </select>
                  </label>
                  <button
                    type="button"
                    disabled={saving || settingsSaving || offlineNotice}
                    onClick={() => setSettingsOpen((open) => !open)}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3 text-xs font-bold disabled:opacity-40"
                  >
                    <Settings2 aria-hidden="true" className="size-4" />
                    Régler les formats
                  </button>
                </div>
              )}
              {!tournamentTarget && settingsOpen && session.phase === 'ready' && (
                <LiveMatchFormatSettings
                  settings={liveMatchSettings}
                  saving={settingsSaving}
                  onCancel={() => setSettingsOpen(false)}
                  onSave={saveSettings}
                />
              )}
              <div className="mt-2 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-start gap-2">
                <div className="min-w-0 text-center">
                  <p className="min-h-8 text-xs font-bold leading-tight text-white/65">ESG</p>
                  <p className="text-5xl font-black tabular-nums">{summary?.goalsFor ?? 0}</p>
                </div>
                <span className="pt-8 text-2xl font-black text-white/35">–</span>
                <div className="min-w-0 text-center">
                  <p className="min-h-8 break-words text-xs font-bold leading-tight text-white/65">{match.opponent || 'Adversaire'}</p>
                  <p className="text-5xl font-black tabular-nums">{summary?.goalsAgainst ?? 0}</p>
                </div>
              </div>
              {session.phase === 'ready' && !tournamentTarget && (
                <section className="mt-4 rounded-xl border border-emerald-300/25 bg-emerald-300/5 p-3 text-left" aria-label="Composition vérifiée avant le direct">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-black text-emerald-100">Titulaires et remplaçants</h3>
                    <span className="text-[10px] font-semibold text-white/55">
                      {tournamentTarget ? 'Composition du tournoi' : 'Feuille officielle du match'}
                    </span>
                  </div>
                  {lineupRefreshNotice && (
                    <p role="status" className="mb-2 rounded-lg bg-amber-300/15 px-2.5 py-2 text-[11px] font-bold text-amber-100">
                      {lineupRefreshNotice}
                    </p>
                  )}
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <p className="mb-1 text-[10px] font-black uppercase tracking-wide text-sky-200">Titulaires ({session.starters.length})</p>
                      <p className="text-[11px] leading-relaxed text-white/85">
                        {session.starters.map((number) => playerName(players, number)).join(' · ')}
                      </p>
                    </div>
                    <div>
                      <p className="mb-1 text-[10px] font-black uppercase tracking-wide text-amber-200">Remplaçants ({session.substitutes.length})</p>
                      <p className="text-[11px] leading-relaxed text-white/85">
                        {session.substitutes.length > 0
                          ? session.substitutes.map((number) => playerName(players, number)).join(' · ')
                          : 'Aucun remplaçant enregistré'}
                      </p>
                    </div>
                  </div>
                </section>
              )}
              <div className="mt-3 flex flex-col items-center gap-1.5">
                <div className="flex items-center justify-center gap-2">
                  <p className={`font-mono text-4xl font-black tabular-nums ${isPeriodOvertime ? 'text-rose-300' : 'text-amber-300'}`}>
                    {formatClock(elapsedSeconds)}
                  </p>
                  {session.phase !== 'finished' && (
                    <button
                      type="button"
                      onClick={() => {
                        unlockAudio()
                        setSoundEnabled((enabled) => !enabled)
                      }}
                      title={soundEnabled ? 'Couper le bip toutes les 30 s' : 'Activer le bip toutes les 30 s'}
                      aria-label={soundEnabled ? 'Couper le bip toutes les 30 secondes' : 'Activer le bip toutes les 30 secondes'}
                      className={`inline-flex size-8 items-center justify-center rounded-full border text-xs transition ${
                        soundEnabled
                          ? 'border-amber-300/35 bg-amber-400/15 text-amber-200'
                          : 'border-white/15 bg-white/5 text-white/45'
                      }`}
                    >
                      {soundEnabled ? <Volume2 aria-hidden="true" className="size-4" /> : <VolumeX aria-hidden="true" className="size-4" />}
                    </button>
                  )}
                </div>
                {isPeriodOvertime && (
                  <p role="status" className="rounded-full border border-rose-300/40 bg-rose-500/20 px-3 py-1 text-[11px] font-bold text-rose-100">
                    Temps réglementaire atteint (+{formatClock(overtimeSeconds)}) · Arrêt manuel
                  </p>
                )}
              </div>

              {/* Jauge d'équité et temps de jeu en direct */}
              {summary && summary.players.length > 0 && (
                <LiveMatchPlayingTime
                  summary={summary}
                  players={players}
                  onPitch={onPitch}
                  tournamentContext={tournamentContext}
                  maximumMatchMinute={maximumMatchMinute}
                  playersOnPitch={sessionFormat.playersOnPitch}
                  elapsedSeconds={elapsedSeconds}
                >
                  {session.phase !== 'ready' && !session.completed && (
                    <LiveMatchLineupCorrection
                      session={session}
                      players={players}
                      officialLineup={officialLineup}
                      saving={saving}
                      onApply={applyLineupCorrection}
                      onError={setError}
                    />
                  )}
                </LiveMatchPlayingTime>
              )}
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                {session.phase === 'ready' || session.phase === 'halftime' || session.runningSince === null && session.phase !== 'finished' ? (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void startOrResume().catch(() => undefined)}
                    className="inline-flex min-h-11 items-center gap-2 rounded-full bg-emerald-400 px-5 text-sm font-black text-emerald-950 disabled:opacity-50"
                  >
                    <Play aria-hidden="true" className="size-4" />
                    {session.phase === 'ready'
                      ? (sessionFormat.periods === 1 ? 'Démarrer le match' : 'Démarrer la période 1')
                      : session.phase === 'halftime'
                        ? 'Démarrer la période 2'
                        : session.phase === 'secondHalftime'
                          ? 'Démarrer la période 3'
                          : 'Reprendre'}
                  </button>
                ) : session.runningSince ? (
                  <button type="button" disabled={saving} onClick={() => void pause().catch(() => undefined)} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-amber-300 px-5 text-sm font-black text-amber-950 disabled:opacity-50">
                    <Pause aria-hidden="true" className="size-4" />
                    Pause
                  </button>
                ) : null}
                {canEndCurrentPeriod && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void endPeriod().catch(() => undefined)}
                    className={`inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-black disabled:opacity-50 ${
                      isPeriodOvertime
                        ? 'animate-pulse bg-rose-500 text-white shadow-lg shadow-rose-500/30'
                        : 'border border-amber-300/35 bg-amber-400/15 text-amber-100'
                    }`}
                  >
                    <Flag aria-hidden="true" className="size-4" />
                    {session.phase === 'firstHalf' ? 'Fin de période 1' : 'Fin de période 2'}
                  </button>
                )}
                {!['ready', 'finished'].includes(session.phase) && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void finishMatch().catch(() => undefined)}
                    className={`inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-bold disabled:opacity-50 ${
                      isPeriodOvertime && !canEndCurrentPeriod
                        ? 'animate-pulse bg-rose-500 font-black text-white shadow-lg shadow-rose-500/30'
                        : 'border border-white/20 bg-white/10'
                    }`}
                  >
                    <Flag aria-hidden="true" className="size-4" />
                    Terminer
                  </button>
                )}
                {(session.completed || session.phase !== 'ready') && (
                  <button type="button" disabled={saving} onClick={() => void resetMatch().catch(() => undefined)} className="inline-flex min-h-11 items-center gap-2 rounded-full border border-rose-200/25 bg-rose-300/10 px-4 text-sm font-bold text-rose-100 disabled:opacity-50">
                    <RotateCcw aria-hidden="true" className="size-4" />
                    Réinitialiser
                  </button>
                )}
              </div>
              <p className="mt-3 text-[11px] text-white/55">
                {sessionFormat.periods === 1
                  ? `1 période de ${sessionFormat.minutesPerPeriod} min · sauvegarde automatique`
                  : `${sessionFormat.periods} périodes de ${sessionFormat.minutesPerPeriod} min · ${maximumMatchMinute} min au total · sauvegarde automatique`}
              </p>
              {offlineNotice && (
                <div className="mt-3 flex items-center justify-center gap-1.5 rounded-full border border-amber-300/40 bg-amber-400/10 px-3 py-1.5 text-[11px] font-bold text-amber-200">
                  <WifiOff className="size-3.5 shrink-0" />
                  <span>Mode hors-ligne · sauvegardé sur l’appareil (sync auto dès connexion)</span>
                </div>
              )}
            </section>

            {session.phase !== 'ready' && !session.completed && (
              <>
                {session.phase !== 'finished' && (
                  <LiveGoalEntrySection
                    {...goalEntryProps}
                    onAddGoal={(side) => void addGoal(side).catch(() => undefined)}
                  />
                )}

                {session.phase !== 'finished' && (
                  <div className="hidden sm:block">
                    <SubstitutionEntryForm
                      title="Remplacement"
                      badge="Entrées libres"
                      buttonLabel="Valider le remplacement"
                      {...substitutionFormProps}
                      onSave={() => void addSubstitution().catch(() => undefined)}
                      openRequest={mobileSubstitutionRequest}
                    />
                  </div>
                )}
              </>
            )}

            <LiveMatchEventList
              session={session}
              players={players}
              opponent={match.opponent || ''}
              currentMinute={getLiveMinute(session, now)}
              saving={saving}
              editingEventId={editingEventId}
              editingEventMinute={editingEventMinute}
              editingEventScorerNumber={editingEventScorerNumber}
              editingEventAssistNumber={editingEventAssistNumber}
              onEditingMinuteChange={setEditingEventMinute}
              onEditingScorerChange={(number) => {
                setEditingEventScorerNumber(number)
                if (number === editingEventAssistNumber) setEditingEventAssistNumber('')
              }}
              onEditingAssistChange={setEditingEventAssistNumber}
              onEdit={(event) => {
                setEditingEventId(event.id)
                setEditingEventMinute(String(event.minute))
                setEditingEventScorerNumber(event.kind === 'goal' && event.side === 'for' && event.scorerNumber ? String(event.scorerNumber) : '')
                setEditingEventAssistNumber(event.kind === 'goal' && event.side === 'for' && event.assistNumber ? String(event.assistNumber) : '')
                setError('')
              }}
              onCancelEdit={() => {
                setEditingEventId(null)
                setEditingEventMinute('')
                setEditingEventScorerNumber('')
                setEditingEventAssistNumber('')
              }}
              onSaveMinute={(eventId) => void saveEventMinute(eventId).catch(() => undefined)}
              onRemove={(eventId) => void removeEvent(eventId).catch(() => undefined)}
            />

            {session.phase === 'finished' && summary && (
              <LiveMatchFinalReview
                summary={summary}
                summaryError={summaryState.error}
                players={players}
                completed={Boolean(session.completed)}
                showReview={showReview}
                saving={saving}
                isTournament={Boolean(tournamentTarget)}
                onToggleReview={() => {
                  const nextShowReview = !showReview
                  setShowReview(nextShowReview)
                  if (!nextShowReview) setForgottenSubstitutionOpen(false)
                }}
                onOpenForgottenSubstitution={() => setForgottenSubstitutionOpen(true)}
                onFinalize={() => void finalize().catch(() => undefined)}
              />
            )}
          </>
        )}

        {error && !forgottenSubstitutionOpen && <p role="alert" className="rounded-xl border border-rose-300/30 bg-rose-400/10 px-3 py-2 text-sm text-rose-100">{error}</p>}
        {saving && <p role="status" className="text-center text-xs font-semibold text-white/60">Sauvegarde…</p>}
      </main>
      {session && session.phase !== 'ready' && !session.completed && (
        <LiveMatchMobileActions
          showActions={session.phase !== 'finished'}
          saving={saving}
          onGoalFor={() => setMobileGoalOpen(true)}
          onGoalAgainst={() => void addGoal('against').catch(() => undefined)}
          onSubstitution={() => setMobileSubstitutionRequest(Date.now())}
        />
      )}
      {mobileGoalOpen && session && typeof document !== 'undefined' && (
        <LiveMobileGoalDialog
          {...goalEntryProps}
          onClose={() => setMobileGoalOpen(false)}
          onSave={() => {
            void addGoal('for')
              .then((added) => {
                if (added) setMobileGoalOpen(false)
              })
              .catch((saveError) => setError(saveError instanceof Error ? saveError.message : 'Impossible d’enregistrer le but.'))
          }}
        />
      )}
      {session && showReview && forgottenSubstitutionOpen && session.phase === 'finished' && !session.completed && (
        <LiveMatchForgottenSubstitutionDialog saving={saving} onClose={() => setForgottenSubstitutionOpen(false)}>
          <SubstitutionEntryForm
            buttonLabel="Ajouter ce changement"
            {...substitutionFormProps}
            onSave={() => {
              void addSubstitution().then((added) => {
                if (added) setForgottenSubstitutionOpen(false)
              }).catch(() => undefined)
            }}
          />
          {error && <p role="alert" className="mt-3 rounded-xl border border-rose-300/30 bg-rose-400/10 px-3 py-2 text-sm text-rose-100">{error}</p>}
        </LiveMatchForgottenSubstitutionDialog>
      )}
    </div>,
    document.body,
  )
}
