'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  ArrowLeftRight,
  Check,
  CircleDot,
  Flag,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Save,
  Settings2,
  Timer,
  Trophy,
  Volume2,
  VolumeX,
  WifiOff,
  X,
} from 'lucide-react'
import type { MatchSheetEntry } from '@/lib/match-results'
import type { PublicPlayer } from '@/lib/players'
import {
  getTournamentMaxSubstitutes,
  type TournamentLiveContext,
  type TournamentLiveTarget,
} from '@/lib/tournaments-shared'
import { LiveMatchEventList } from '@/components/live-match-event-list'
import { LivePlayerPickerField } from '@/components/live-player-picker'
import {
  getOfflineLiveMatch,
  liveMatchKey,
  queuePendingLiveMatch,
  removePendingLiveMatch,
  saveOfflineLiveMatch,
} from '@/lib/offline-storage'
import {
  areLiveSessionsEqual,
  canRefreshLiveMatchLineup,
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
  reassignLiveMatchPlayer,
  swapLiveMatchStarterAndSubstitute,
  type LiveMatchEvent,
  type LiveMatchSession,
} from '@/lib/live-match-shared'
import {
  DEFAULT_LIVE_MATCH_SETTINGS,
  getLiveMatchFormatLabel,
  isLiveMatchSettings,
  type LiveMatchPreset,
  type LiveMatchSettings,
} from '@/lib/live-match-settings'

function playerName(players: PublicPlayer[], number: number) {
  const player = players.find((item) => item.number === number)
  return player ? `${player.firstName} ${player.lastName}` : `N° ${number}`
}

function isOfficialLineup(value: unknown): value is { starters: number[]; substitutes: number[] } {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  const lineup = value as Record<string, unknown>
  return Array.isArray(lineup.starters) && lineup.starters.length > 0 && lineup.starters.length <= 8 &&
    lineup.starters.every((number) => typeof number === 'number' && Number.isSafeInteger(number) && number > 0) &&
    Array.isArray(lineup.substitutes) &&
    lineup.substitutes.every((number) => typeof number === 'number' && Number.isSafeInteger(number) && number > 0) &&
    new Set([...lineup.starters, ...lineup.substitutes]).size === lineup.starters.length + lineup.substitutes.length
}

function sameNumberSet(left: number[], right: number[]) {
  return left.length === right.length && left.every((number) => right.includes(number))
}

function isTournamentLiveContext(value: unknown): value is TournamentLiveContext {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  const context = value as Record<string, unknown>
  return typeof context.id === 'string' && typeof context.name === 'string' &&
    (context.surface === 'indoor' || context.surface === 'outdoor') &&
    (context.playersOnPitch === 5 || context.playersOnPitch === 8) &&
    (context.periods === 1 || context.periods === 2 || context.periods === 3) &&
    typeof context.minutesPerPeriod === 'number' && Number.isSafeInteger(context.minutesPerPeriod) &&
    typeof context.matchNumber === 'number' && Number.isSafeInteger(context.matchNumber) &&
    Array.isArray(context.previousPlayerTotals)
}

function formatClock(totalSeconds: number) {
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}

function SubstitutionEntryForm({
  title,
  badge,
  buttonLabel,
  currentMatchMinute,
  minuteValue,
  saving,
  playerOut,
  playerIn,
  pitchPlayers,
  benchPlayers,
  onMinuteChange,
  onPlayerOutChange,
  onPlayerInChange,
  onSave,
  openRequest,
}: {
  title?: string
  badge?: string
  buttonLabel: string
  currentMatchMinute: number
  minuteValue: string | number
  saving: boolean
  playerOut: string
  playerIn: string
  pitchPlayers: PublicPlayer[]
  benchPlayers: PublicPlayer[]
  onMinuteChange: (minute: string) => void
  onPlayerOutChange: (number: string) => void
  onPlayerInChange: (number: string) => void
  onSave: () => void | Promise<void>
  openRequest?: number
}) {
  const [open, setOpen] = useState(false)
  const closeButtonRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    const frame = window.requestAnimationFrame(() => closeButtonRef.current?.focus())
    window.addEventListener('keydown', closeOnEscape)
    return () => {
      window.cancelAnimationFrame(frame)
      window.removeEventListener('keydown', closeOnEscape)
      document.body.style.overflow = previousOverflow
    }
  }, [open])

  useEffect(() => {
    if (openRequest) setOpen(true)
  }, [openRequest])

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        disabled={saving}
        className="flex min-h-14 w-full items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.05] px-4 text-left text-sm font-black text-white transition hover:bg-white/[0.08] disabled:opacity-50"
      >
        <span className="inline-flex items-center gap-2">
          <ArrowLeftRight aria-hidden="true" className="size-5 text-amber-300" />
          {title ?? 'Remplacement'}
        </span>
        <span className="text-xs text-white/55">{badge ?? 'Entrées libres'}</span>
      </button>

      {open && typeof document !== 'undefined' && createPortal(
        <div
          role="dialog"
          aria-modal="true"
          aria-label={title ?? 'Remplacement'}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setOpen(false)
          }}
          className="fixed inset-0 z-[150] flex items-end justify-center bg-[#07102a]/80 p-2 backdrop-blur-sm sm:items-center sm:p-5"
        >
          <section className="flex max-h-[92dvh] w-full max-w-xl flex-col overflow-hidden rounded-3xl border-2 border-white/15 bg-[#101c41] text-white shadow-2xl">
            <header className="flex shrink-0 items-center justify-between gap-3 border-b border-white/10 bg-[#14234e] px-4 py-3 sm:px-5 sm:py-4">
              <div>
                <p className="text-[10px] font-black uppercase tracking-[0.18em] text-amber-300">{badge ?? 'Entrées libres'}</p>
                <h3 className="mt-1 text-xl font-black">{title ?? 'Remplacement'}</h3>
              </div>
              <button
                ref={closeButtonRef}
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Fermer le remplacement"
                className="grid size-11 shrink-0 place-items-center rounded-full border border-white/20 bg-white/10 text-white transition hover:bg-white/20"
              >
                <X aria-hidden="true" className="size-5" />
              </button>
            </header>

            <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
              <label className="flex items-center gap-3 text-sm font-black text-white/80">
                Minute
                <input
                  type="number"
                  min={1}
                  max={currentMatchMinute}
                  value={minuteValue}
                  disabled={saving}
                  onChange={(event) => onMinuteChange(event.target.value)}
                  className="h-12 w-20 rounded-xl border border-white/15 bg-[#09142f] px-3 text-center text-base font-black text-white"
                />
              </label>
              <p className="mt-3 text-sm leading-relaxed text-white/60">
                Les joueurs proposés correspondent à la situation sur le terrain à cette minute.
              </p>

              <div className="mt-4 space-y-5">
                <div>
                  <div className="mb-2 flex items-center justify-between gap-3">
                    <span className="text-base font-black">1. Joueur sortant</span>
                    {playerOut && (
                      <button type="button" disabled={saving} onClick={() => onPlayerOutChange('')} className="min-h-9 rounded-lg px-2 text-xs font-bold text-amber-300 underline">
                        Effacer
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {pitchPlayers.map((player) => {
                      const isSelected = playerOut === String(player.number)
                      return (
                <button
                  key={player.number}
                  type="button"
                  disabled={saving}
                  onClick={() => onPlayerOutChange(isSelected ? '' : String(player.number))}
                  className={`min-h-12 rounded-xl border px-3 py-2 text-sm font-black leading-tight transition disabled:opacity-50 ${
                    isSelected
                      ? 'border-rose-300 bg-rose-500/35 text-white ring-2 ring-rose-300'
                      : 'border-white/15 bg-white/[0.06] text-white/85 hover:bg-white/10'
                  }`}
                >
                  ↓ {player.firstName} {player.lastName[0]}.
                </button>
                      )
                    })}
                  </div>
                </div>

                <div>
                  <div className="mb-2 flex items-center justify-between gap-3">
                    <span className="text-base font-black">2. Joueur entrant</span>
                    {playerIn && (
                      <button type="button" disabled={saving} onClick={() => onPlayerInChange('')} className="min-h-9 rounded-lg px-2 text-xs font-bold text-amber-300 underline">
                        Effacer
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {benchPlayers.length === 0 ? (
                      <p className="col-span-full rounded-xl border border-white/10 bg-white/[0.04] px-3 py-4 text-center text-sm text-white/50">
                        Aucun remplaçant sur le banc
                      </p>
                    ) : benchPlayers.map((player) => {
                const isSelected = playerIn === String(player.number)
                return (
                  <button
                    key={player.number}
                    type="button"
                    disabled={saving}
                    onClick={() => onPlayerInChange(isSelected ? '' : String(player.number))}
                    className={`min-h-12 rounded-xl border px-3 py-2 text-sm font-black leading-tight transition disabled:opacity-50 ${
                      isSelected
                        ? 'border-emerald-300 bg-emerald-500/35 text-white ring-2 ring-emerald-300'
                        : 'border-white/15 bg-white/[0.06] text-white/85 hover:bg-white/10'
                    }`}
                  >
                    ↑ {player.firstName} {player.lastName[0]}.
                  </button>
                )
                    })}
                  </div>
                </div>
              </div>
            </div>

            <footer className="shrink-0 border-t border-white/10 bg-[#14234e] p-3 sm:p-4">
              <button
                type="button"
                disabled={saving || !playerOut || !playerIn}
                onClick={() => {
                  void Promise.resolve(onSave()).finally(() => setOpen(false))
                }}
                className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-400 px-4 text-base font-black text-emerald-950 shadow-lg disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Save aria-hidden="true" className="size-5" />
                Enregistrer le remplacement
              </button>
            </footer>
          </section>
        </div>,
        document.body,
      )}
    </>
  )
}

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
  const [session, setSession] = useState<LiveMatchSession | null>(null)
  const [tournamentContext, setTournamentContext] = useState<TournamentLiveContext | null>(null)
  const [officialLineup, setOfficialLineup] = useState({ starters, substitutes })
  const [lineupRefreshNotice, setLineupRefreshNotice] = useState('')
  const [mounted, setMounted] = useState(false)
  const [now, setNow] = useState(Date.now())
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [liveMatchSettings, setLiveMatchSettings] = useState(DEFAULT_LIVE_MATCH_SETTINGS)
  const [draftFormats, setDraftFormats] = useState<LiveMatchSettings['formats']>(
    DEFAULT_LIVE_MATCH_SETTINGS.formats.map((format) => ({ ...format })) as LiveMatchSettings['formats'],
  )
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [settingsSaving, setSettingsSaving] = useState(false)
  const [settingsError, setSettingsError] = useState('')
  const [selectedFormatId, setSelectedFormatId] = useState('')
  const [offlineNotice, setOfflineNotice] = useState(false)
  const [remoteUpdateNotice, setRemoteUpdateNotice] = useState(false)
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
  const [lineupCorrectionOpen, setLineupCorrectionOpen] = useState(false)
  const [correctionStarterNumber, setCorrectionStarterNumber] = useState('')
  const [correctionSubstituteNumber, setCorrectionSubstituteNumber] = useState('')
  const [correctionAbsentPlayerNumber, setCorrectionAbsentPlayerNumber] = useState('')
  const [correctionOfficialPlayerNumber, setCorrectionOfficialPlayerNumber] = useState('')
  const [soundEnabled, setSoundEnabled] = useState(true)
  const audioContextRef = useRef<AudioContext | null>(null)
  const lastAlertKeyRef = useRef<string>('')
  const lastLocalMutationAt = useRef(0)
  const localReadyFormatRef = useRef(false)

  const unlockAudio = useCallback(() => {
    if (typeof window === 'undefined') return
    const AudioCtx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AudioCtx) return
    if (!audioContextRef.current) {
      audioContextRef.current = new AudioCtx()
    }
    if (audioContextRef.current.state === 'suspended') {
      void audioContextRef.current.resume().catch(() => undefined)
    }
  }, [])

  const triggerPeriodAlert = useCallback(() => {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate([250, 120, 250])
    }
    if (!soundEnabled || typeof window === 'undefined') return
    const AudioCtx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AudioCtx) return
    if (!audioContextRef.current) {
      audioContextRef.current = new AudioCtx()
    }
    const ctx = audioContextRef.current
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => undefined)
    }
    try {
      const nowTime = ctx.currentTime
      ;[0, 0.22].forEach((offset, index) => {
        const osc = ctx.createOscillator()
        const gain = ctx.createGain()
        osc.type = 'sine'
        osc.frequency.setValueAtTime(index === 0 ? 880 : 1046.5, nowTime + offset)
        gain.gain.setValueAtTime(0.001, nowTime + offset)
        gain.gain.exponentialRampToValueAtTime(0.35, nowTime + offset + 0.02)
        gain.gain.exponentialRampToValueAtTime(0.001, nowTime + offset + 0.17)
        osc.connect(gain)
        gain.connect(ctx.destination)
        osc.start(nowTime + offset)
        osc.stop(nowTime + offset + 0.18)
      })
    } catch {
      // Ignorer si l'audio est bloqué par le navigateur
    }
  }, [soundEnabled])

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
                }
              : { action, session: nextSession },
          ),
        },
      )
      const result = await response.json() as { error?: string; session?: LiveMatchSession }
      if (!response.ok) throw new Error(result.error ?? 'Impossible de sauvegarder le match.')
      if (!result.session) throw new Error('La sauvegarde du match est invalide.')
      removePendingLiveMatch(liveMatchKey(nextSession))
      setSession(result.session)
      saveOfflineLiveMatch(result.session)
      setOfflineNotice(false)
      setNow(Date.now())
      return result.session
    } catch (saveError) {
      // Si une coupure réseau survient au bord du terrain, on stocke en attente
      const isNetworkError =
        (typeof navigator !== 'undefined' && !navigator.onLine) ||
        (saveError instanceof TypeError) ||
        (saveError instanceof Error && (saveError.message.includes('fetch') || saveError.message.includes('NetworkError')))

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
        setDraftFormats(settings.formats.map((format) => ({ ...format })) as LiveMatchSettings['formats'])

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
        const saved = result.session ?? offlineCached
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
        if (isTournamentLiveContext(result.tournamentContext)) setTournamentContext(result.tournamentContext)

        const remote = result.session
        setSession((current) => {
          if (!current) return current
          const nextRemote = current.phase === 'ready' && remote.phase === 'ready' && localReadyFormatRef.current
            ? { ...remote, format: current.format }
            : remote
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
  const officialPlayerNumbers = new Set([...officialLineup.starters, ...officialLineup.substitutes])
  const livePlayerNumbers = session ? [...session.starters, ...session.substitutes] : []
  const absentLivePlayerNumbers = livePlayerNumbers.filter((number) => !officialPlayerNumbers.has(number))
  const likelyOfficialTargets = session
    ? officialLineup.starters.filter((number) => !session.starters.includes(number) || !livePlayerNumbers.includes(number))
    : []
  const resolvedAbsentPlayerNumber = correctionAbsentPlayerNumber ||
    (absentLivePlayerNumbers.length === 1 ? String(absentLivePlayerNumbers[0]) : '')
  const resolvedOfficialPlayerNumber = correctionOfficialPlayerNumber ||
    (likelyOfficialTargets.length === 1 ? String(likelyOfficialTargets[0]) : '')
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

  const correctStarterSubstituteSwap = async () => {
    if (!session || !correctionStarterNumber || !correctionSubstituteNumber) return
    const starterNumber = Number(correctionStarterNumber)
    const substituteNumber = Number(correctionSubstituteNumber)
    const starterName = playerName(players, starterNumber)
    const substituteName = playerName(players, substituteNumber)
    if (!window.confirm(
      `Permuter ${starterName} et ${substituteName} dans la composition et toutes les actions enregistrées (buts, passes et remplacements) ?`,
    )) return

    try {
      const correctedSession = swapLiveMatchStarterAndSubstitute(session, starterNumber, substituteNumber)
      calculateLiveMatchSummary(correctedSession, now)
      await persistSession(correctedSession)
      setLineupCorrectionOpen(false)
      setCorrectionStarterNumber('')
      setCorrectionSubstituteNumber('')
    } catch (correctionError) {
      setError(correctionError instanceof Error ? correctionError.message : 'Impossible de corriger la composition.')
    }
  }

  const correctAbsentLivePlayer = async () => {
    if (!session || !resolvedAbsentPlayerNumber || !resolvedOfficialPlayerNumber) return
    const absentPlayerNumber = Number(resolvedAbsentPlayerNumber)
    const officialPlayerNumber = Number(resolvedOfficialPlayerNumber)
    const absentName = playerName(players, absentPlayerNumber)
    const officialName = playerName(players, officialPlayerNumber)
    if (!window.confirm(
      `Retirer ${absentName} de la composition live et lui attribuer les actions et minutes à ${officialName}, conformément à la feuille officielle ?`,
    )) return

    try {
      const correctedSession = reassignLiveMatchPlayer(
        session,
        absentPlayerNumber,
        officialPlayerNumber,
        officialLineup.starters,
        officialLineup.substitutes,
      )
      calculateLiveMatchSummary(correctedSession, now)
      await persistSession(correctedSession)
      setLineupCorrectionOpen(false)
      setCorrectionAbsentPlayerNumber('')
      setCorrectionOfficialPlayerNumber('')
    } catch (correctionError) {
      setError(correctionError instanceof Error ? correctionError.message : 'Impossible de réattribuer ce joueur.')
    }
  }

  useEffect(() => {
    if (!session?.runningSince || session.phase === 'finished') {
      lastAlertKeyRef.current = ''
      return
    }
    const tick = () => {
      const currentNow = Date.now()
      const elapsed = getLiveElapsedSeconds(session, currentNow)
      setNow(currentNow)
      const target = getLivePeriodTargetSeconds(session)
      if (target !== null && elapsed >= target) {
        const alertSlot = Math.floor((elapsed - target) / 30)
        const alertKey = `${session.phase}:${alertSlot}`
        if (lastAlertKeyRef.current !== alertKey) {
          lastAlertKeyRef.current = alertKey
          triggerPeriodAlert()
        }
      }
    }
    tick()
    const timer = window.setInterval(tick, 500)
    return () => window.clearInterval(timer)
  }, [session, triggerPeriodAlert])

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

  const updateDraftFormat = (formatId: LiveMatchPreset['id'], field: 'periods' | 'minutesPerPeriod', value: number) => {
    setDraftFormats((current) => current.map((format) => format.id === formatId
      ? { ...format, [field]: value }
      : format) as LiveMatchSettings['formats'])
  }

  const saveSettings = async () => {
    const settings = { formats: draftFormats }
    if (!isLiveMatchSettings(settings)) {
      setSettingsError('Chaque format doit comporter 2 ou 3 périodes de 1 à 60 minutes.')
      return
    }
    setSettingsSaving(true)
    setSettingsError('')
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
      setDraftFormats(result.settings.formats.map((format) => ({ ...format })) as LiveMatchSettings['formats'])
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
    } catch (saveError) {
      setSettingsError(saveError instanceof Error ? saveError.message : 'Impossible d’enregistrer les formats.')
    } finally {
      setSettingsSaving(false)
    }
  }

  if (!mounted) return null

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="live-match-title"
      className="fixed inset-0 z-[90] overflow-y-auto bg-[#101c41] text-white"
    >
      <header className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-white/10 bg-[#101c41]/95 px-4 py-3 backdrop-blur">
        <div className="flex min-w-0 items-center gap-3">
          <span className={`flex size-10 shrink-0 items-center justify-center rounded-full ${match.team === 'E1' ? 'bg-sky-300/15 text-sky-200' : 'bg-amber-300/15 text-amber-200'}`}>
            <Trophy aria-hidden="true" className="size-5" />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 id="live-match-title" className="truncate text-base font-black">
                Direct · Équipe {match.team === 'E1' ? '1' : '2'}
              </h2>
              {offlineNotice ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                  <WifiOff className="size-2.5" />
                  Hors-ligne
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                  <span className="size-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  Synchro
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <p className="truncate text-xs text-white/65">
                {tournamentTarget
                  ? `${tournamentTarget.tournamentName}${tournamentTarget.stage ? ` · ${tournamentTarget.stage}` : ''} · ${match.opponent || 'Adversaire à préciser'}`
                  : match.opponent || 'Adversaire à préciser'}
              </p>
              {remoteUpdateNotice && (
                <span className="inline-flex items-center gap-1 rounded-full bg-sky-400/30 px-2 py-0.5 text-[10px] font-bold text-sky-200 animate-in fade-in duration-200">
                  ↻ Mis à jour par un autre éducateur
                </span>
              )}
            </div>
          </div>
        </div>
        <button type="button" onClick={onClose} disabled={saving} aria-label="Fermer le direct" className="flex size-10 shrink-0 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-50">
          <X aria-hidden="true" className="size-5" />
        </button>
      </header>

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
                <div className="mx-auto mt-3 flex max-w-xl flex-wrap items-end justify-center gap-3 rounded-2xl border border-white/10 bg-[#101c41]/70 p-3 text-left">
                  <div>
                    <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-white/65">Périodes de ce match</p>
                    <div className="grid grid-cols-3 gap-1 rounded-xl bg-black/25 p-1">
                      {([1, 2, 3] as const).map((periods) => (
                        <button
                          key={periods}
                          type="button"
                          disabled={saving}
                          aria-pressed={sessionFormat.periods === periods}
                          onClick={() => {
                            localReadyFormatRef.current = true
                            setSession({
                              ...session,
                              format: {
                                periods,
                                minutesPerPeriod: sessionFormat.minutesPerPeriod,
                                playersOnPitch: tournamentTarget.playersOnPitch,
                              },
                            })
                          }}
                          className={`min-h-9 rounded-lg px-2.5 text-xs font-black transition ${
                            sessionFormat.periods === periods
                              ? 'bg-emerald-400 text-emerald-950'
                              : 'text-white/75 hover:bg-white/10'
                          }`}
                        >
                          {periods}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label htmlFor="tournament-live-minutes" className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-white/65">
                      Min / période
                    </label>
                    <div className="flex h-11 items-center gap-1 rounded-xl border border-white/10 bg-black/25 px-1">
                      <button
                        type="button"
                        disabled={saving || sessionFormat.minutesPerPeriod <= 1}
                        onClick={() => {
                          localReadyFormatRef.current = true
                          setSession({
                            ...session,
                            format: {
                              periods: sessionFormat.periods,
                              minutesPerPeriod: Math.max(1, sessionFormat.minutesPerPeriod - 1),
                              playersOnPitch: tournamentTarget.playersOnPitch,
                            },
                          })
                        }}
                        aria-label="Diminuer les minutes par période"
                        className="grid size-8 place-items-center rounded-lg text-white/80 hover:bg-white/10 disabled:opacity-30"
                      >
                        <Minus aria-hidden="true" className="size-4" />
                      </button>
                      <input
                        id="tournament-live-minutes"
                        type="number"
                        min={1}
                        max={60}
                        value={sessionFormat.minutesPerPeriod}
                        disabled={saving}
                        onChange={(event) => {
                          const minutes = Math.min(60, Math.max(1, Number(event.target.value) || 1))
                          localReadyFormatRef.current = true
                          setSession({
                            ...session,
                            format: {
                              periods: sessionFormat.periods,
                              minutesPerPeriod: minutes,
                              playersOnPitch: tournamentTarget.playersOnPitch,
                            },
                          })
                        }}
                        className="h-full w-12 bg-transparent text-center font-mono text-base font-black text-white outline-none"
                      />
                      <button
                        type="button"
                        disabled={saving || sessionFormat.minutesPerPeriod >= 60}
                        onClick={() => {
                          localReadyFormatRef.current = true
                          setSession({
                            ...session,
                            format: {
                              periods: sessionFormat.periods,
                              minutesPerPeriod: Math.min(60, sessionFormat.minutesPerPeriod + 1),
                              playersOnPitch: tournamentTarget.playersOnPitch,
                            },
                          })
                        }}
                        aria-label="Augmenter les minutes par période"
                        className="grid size-8 place-items-center rounded-lg text-white/80 hover:bg-white/10 disabled:opacity-30"
                      >
                        <Plus aria-hidden="true" className="size-4" />
                      </button>
                    </div>
                  </div>
                </div>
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
                    onClick={() => {
                      setDraftFormats(liveMatchSettings.formats.map((format) => ({ ...format })) as LiveMatchSettings['formats'])
                      setSettingsError('')
                      setSettingsOpen((open) => !open)
                    }}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3 text-xs font-bold disabled:opacity-40"
                  >
                    <Settings2 aria-hidden="true" className="size-4" />
                    Régler les formats
                  </button>
                </div>
              )}
              {!tournamentTarget && settingsOpen && session.phase === 'ready' && (
                <div className="mx-auto mt-3 max-w-2xl overflow-hidden rounded-3xl border border-emerald-200/30 bg-gradient-to-br from-[#10224a] via-[#172b59] to-[#103d3b] p-3 text-left shadow-2xl sm:p-4">
                  <div className="mb-3 flex items-start gap-3 rounded-2xl border border-white/10 bg-white/[0.06] p-3">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-emerald-300 text-emerald-950 shadow-lg shadow-emerald-950/30">
                      <CircleDot aria-hidden="true" className="size-6" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[10px] font-black uppercase tracking-[0.18em] text-emerald-200">Coup d’envoi</p>
                      <h3 className="text-sm font-black sm:text-base">Prépare tes formats de match</h3>
                      <p className="mt-0.5 text-xs leading-relaxed text-white/65">Les changements seront partagés avec tous les éducateurs.</p>
                    </div>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-3">
                    {draftFormats.map((format, index) => (
                      <fieldset key={format.id} className="min-w-0 rounded-2xl border border-white/15 bg-[#0b1838]/65 p-3 shadow-inner">
                        <legend className="sr-only">Format {index + 1}</legend>
                        <div className="mb-2 flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-300 px-2.5 py-1 text-[10px] font-black uppercase tracking-wide text-[#172554]">
                            <CircleDot aria-hidden="true" className="size-3" />
                            Format {index + 1}
                          </span>
                          <span className="text-[10px] font-bold text-white/50">SUR 3</span>
                        </div>
                        <div className="flex flex-col gap-2.5">
                          <div>
                            <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-white/55">Périodes</p>
                            <div className="grid grid-cols-2 gap-1 rounded-xl bg-black/20 p-1">
                              {([2, 3] as const).map((periods) => (
                                <button
                                  key={periods}
                                  type="button"
                                  disabled={settingsSaving}
                                  aria-pressed={format.periods === periods}
                                  onClick={() => updateDraftFormat(format.id, 'periods', periods)}
                                  className={[
                                    'min-h-9 rounded-lg px-1 text-[11px] font-black transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200 disabled:opacity-50',
                                    format.periods === periods
                                      ? 'bg-emerald-300 text-emerald-950 shadow'
                                      : 'text-white/70 hover:bg-white/10',
                                  ].join(' ')}
                                >
                                  {periods === 2 ? '2 périodes' : '3 périodes'}
                                </button>
                              ))}
                            </div>
                          </div>
                          <div>
                            <label htmlFor={`format-minutes-${format.id}`} className="mb-1 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-white/55">
                              <Timer aria-hidden="true" className="size-3.5" />
                              Minutes / période
                            </label>
                            <div className="flex h-10 items-center justify-between rounded-xl border border-white/10 bg-black/20 p-1">
                              <button
                                type="button"
                                disabled={settingsSaving || format.minutesPerPeriod <= 1}
                                onClick={() => updateDraftFormat(format.id, 'minutesPerPeriod', Math.max(1, format.minutesPerPeriod - 1))}
                                aria-label={`Diminuer la durée du format ${index + 1}`}
                                className="flex size-11 shrink-0 items-center justify-center rounded-lg text-white/75 transition hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200 disabled:opacity-30 sm:size-8"
                              >
                                <Minus aria-hidden="true" className="size-4" />
                              </button>
                              <input
                                id={`format-minutes-${format.id}`}
                                type="number"
                                min={1}
                                max={60}
                                step={1}
                                value={format.minutesPerPeriod}
                                disabled={settingsSaving}
                                onChange={(event) => updateDraftFormat(format.id, 'minutesPerPeriod', Number(event.target.value))}
                                aria-label={`Minutes par période pour le format ${index + 1}`}
                                className="h-full min-w-0 w-14 border-0 bg-transparent text-center font-mono text-lg font-black tabular-nums text-white outline-none focus-visible:ring-0"
                              />
                              <button
                                type="button"
                                disabled={settingsSaving || format.minutesPerPeriod >= 60}
                                onClick={() => updateDraftFormat(format.id, 'minutesPerPeriod', Math.min(60, format.minutesPerPeriod + 1))}
                                aria-label={`Augmenter la durée du format ${index + 1}`}
                                className="flex size-11 shrink-0 items-center justify-center rounded-lg text-white/75 transition hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200 disabled:opacity-30 sm:size-8"
                              >
                                <Plus aria-hidden="true" className="size-4" />
                              </button>
                            </div>
                          </div>
                          <p className="flex min-h-8 items-center justify-center gap-1.5 rounded-xl border border-amber-200/25 bg-amber-300/10 px-2 text-center text-xs font-black text-amber-200">
                            <Timer aria-hidden="true" className="size-3.5 shrink-0" />
                            {getLiveMatchFormatLabel(format)}
                            <span className="text-white/45">·</span>
                            {format.periods * format.minutesPerPeriod} min au total
                          </p>
                        </div>
                      </fieldset>
                    ))}
                  </div>
                  {settingsError && <p role="alert" className="mt-2 text-xs font-bold text-rose-200">{settingsError}</p>}
                  <div className="mt-3 flex justify-end gap-2">
                    <button type="button" disabled={settingsSaving} onClick={() => setSettingsOpen(false)} className="min-h-9 rounded-lg px-3 text-xs font-bold text-white/70 hover:bg-white/10 disabled:opacity-50">
                      Annuler
                    </button>
                    <button type="button" disabled={settingsSaving} onClick={() => void saveSettings()} className="min-h-9 rounded-lg bg-emerald-400 px-3 text-xs font-black text-emerald-950 disabled:opacity-50">
                      {settingsSaving ? 'Enregistrement…' : 'Enregistrer les formats'}
                    </button>
                  </div>
                </div>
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
              {session.phase === 'ready' && tournamentTarget && (
                <div className="mx-auto mt-3 flex max-w-xl flex-wrap items-end justify-center gap-3 rounded-2xl border border-white/10 bg-[#101c41]/70 p-3 text-left">
                  <div>
                    <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-white/65">Périodes de ce match</p>
                    <div className="grid grid-cols-3 gap-1 rounded-xl bg-black/25 p-1">
                      {([1, 2, 3] as const).map((periods) => (
                        <button
                          key={periods}
                          type="button"
                          disabled={saving}
                          aria-pressed={sessionFormat.periods === periods}
                          onClick={() => {
                            localReadyFormatRef.current = true
                            setSession({
                              ...session,
                              format: {
                                periods,
                                minutesPerPeriod: sessionFormat.minutesPerPeriod,
                                playersOnPitch: tournamentTarget.playersOnPitch,
                              },
                            })
                          }}
                          className={`min-h-9 rounded-lg px-2.5 text-xs font-black transition ${
                            sessionFormat.periods === periods
                              ? 'bg-emerald-400 text-emerald-950'
                              : 'text-white/75 hover:bg-white/10'
                          }`}
                        >
                          {periods}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label htmlFor="tournament-live-minutes" className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-white/65">
                      Min / période
                    </label>
                    <div className="flex h-11 items-center gap-1 rounded-xl border border-white/10 bg-black/25 px-1">
                      <button
                        type="button"
                        disabled={saving || sessionFormat.minutesPerPeriod <= 1}
                        onClick={() => {
                          localReadyFormatRef.current = true
                          setSession({
                            ...session,
                            format: {
                              periods: sessionFormat.periods,
                              minutesPerPeriod: Math.max(1, sessionFormat.minutesPerPeriod - 1),
                              playersOnPitch: tournamentTarget.playersOnPitch,
                            },
                          })
                        }}
                        aria-label="Diminuer les minutes par période"
                        className="grid size-8 place-items-center rounded-lg text-white/80 hover:bg-white/10 disabled:opacity-30"
                      >
                        <Minus aria-hidden="true" className="size-4" />
                      </button>
                      <input
                        id="tournament-live-minutes"
                        type="number"
                        min={1}
                        max={60}
                        value={sessionFormat.minutesPerPeriod}
                        disabled={saving}
                        onChange={(event) => {
                          const minutes = Math.min(60, Math.max(1, Number(event.target.value) || 1))
                          localReadyFormatRef.current = true
                          setSession({
                            ...session,
                            format: {
                              periods: sessionFormat.periods,
                              minutesPerPeriod: minutes,
                              playersOnPitch: tournamentTarget.playersOnPitch,
                            },
                          })
                        }}
                        className="h-full w-12 bg-transparent text-center font-mono text-base font-black text-white outline-none"
                      />
                      <button
                        type="button"
                        disabled={saving || sessionFormat.minutesPerPeriod >= 60}
                        onClick={() => {
                          localReadyFormatRef.current = true
                          setSession({
                            ...session,
                            format: {
                              periods: sessionFormat.periods,
                              minutesPerPeriod: Math.min(60, sessionFormat.minutesPerPeriod + 1),
                              playersOnPitch: tournamentTarget.playersOnPitch,
                            },
                          })
                        }}
                        aria-label="Augmenter les minutes par période"
                        className="grid size-8 place-items-center rounded-lg text-white/80 hover:bg-white/10 disabled:opacity-30"
                      >
                        <Plus aria-hidden="true" className="size-4" />
                      </button>
                    </div>
                  </div>
                </div>
              )}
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
                <div className="mt-3 rounded-xl border border-white/10 bg-black/20 p-2.5 text-left">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-1 text-[11px] font-bold text-white/70">
                    <span className="flex items-center gap-1.5">
                      <Timer aria-hidden="true" className="size-3.5 text-amber-300" />
                      {tournamentContext ? `Tournoi · match ${tournamentContext.matchNumber}` : 'Temps de jeu en direct'}
                    </span>
                    <span className="text-[10px] text-white/50">
                      {tournamentContext
                        ? `${tournamentContext.name} · objectif cumulé ~${Math.round(summary.players.reduce((sum, item) => sum + (tournamentContext.previousPlayerTotals.find((total) => total.number === item.number)?.targetMinutes ?? 0), 0) / summary.players.length + summary.elapsedSeconds / 60 * tournamentContext.playersOnPitch / summary.players.length)} min / joueur`
                        : `Objectif équité : ~${Math.round((maximumMatchMinute * (sessionFormat.playersOnPitch ?? 8)) / summary.players.length)} min / joueur`}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 md:grid-cols-4">
                    {summary.players.map((item) => {
                      const isOnPitch = onPitch.has(item.number)
                      const player = players.find((p) => p.number === item.number)
                      const displayName = player ? `${player.firstName} ${player.lastName[0]}.` : `N°${item.number}`
                      const previous = tournamentContext?.previousPlayerTotals.find((total) => total.number === item.number)
                      const actualMinutes = item.minutes + (previous?.minutes ?? 0)
                      const targetShareMinutes = tournamentContext
                        ? (previous?.targetMinutes ?? 0) + (summary.elapsedSeconds / 60 * tournamentContext.playersOnPitch) / summary.players.length
                        : (maximumMatchMinute * (sessionFormat.playersOnPitch ?? 8)) / summary.players.length
                      const ratio = targetShareMinutes > 0 ? actualMinutes / targetShareMinutes : 0
                      const badgeColor =
                        ratio < 0.6
                          ? 'border-amber-400/30 bg-amber-400/10 text-amber-200'
                          : ratio <= 1.2
                            ? 'border-emerald-400/30 bg-emerald-400/10 text-emerald-200'
                            : 'border-sky-400/30 bg-sky-400/10 text-sky-200'

                      return (
                        <div
                          key={item.number}
                          className={`flex items-center justify-between gap-1.5 rounded-lg border px-2 py-1 text-xs transition ${badgeColor}`}
                        >
                          <div className="flex min-w-0 items-center gap-1.5">
                            <span
                              className={`size-2 shrink-0 rounded-full ${isOnPitch ? 'bg-emerald-400 ring-2 ring-emerald-400/30' : 'bg-white/20'}`}
                              title={isOnPitch ? 'Sur le terrain' : 'Sur le banc'}
                            />
                            <span className="truncate font-semibold text-white/90" title={player ? `${player.firstName} ${player.lastName}` : undefined}>
                              {displayName}
                            </span>
                          </div>
                          <span className="shrink-0 font-mono font-black tabular-nums">
                            {Math.round(actualMinutes)}&apos;
                          </span>
                        </div>
                      )
                    })}
                  </div>
                  <div className="mt-2 flex items-center justify-between text-[10px] text-white/50">
                    <span className="flex items-center gap-1">
                      <span className="size-1.5 rounded-full bg-emerald-400" /> Terrain
                      <span className="ml-2 size-1.5 rounded-full bg-white/20" /> Banc
                    </span>
                    <span>Temps écoulé : {Math.round(elapsedSeconds / 60)} min</span>
                  </div>
                  {session.phase !== 'ready' && !session.completed && (
                    <details
                      className="mt-3 rounded-xl border border-amber-200/20 bg-white/[0.04] p-3 text-left"
                      open={lineupCorrectionOpen}
                      onToggle={(event) => setLineupCorrectionOpen(event.currentTarget.open)}
                    >
                      <summary className="cursor-pointer text-xs font-bold text-amber-100">
                        Corriger une inversion titulaire / remplaçant
                      </summary>
                      <p className="mt-2 text-[11px] leading-relaxed text-white/60">
                        Permute les deux joueurs dans la composition et dans toute la chronologie. La correction est acceptée seulement si elle correspond à la feuille officielle.
                      </p>
                      <div className="mt-3 grid gap-2 sm:grid-cols-2">
                        <label className="text-xs font-semibold text-white/70">
                          Joueur enregistré titulaire
                          <select
                            value={correctionStarterNumber}
                            onChange={(event) => setCorrectionStarterNumber(event.target.value)}
                            disabled={saving}
                            className="mt-1 h-10 w-full rounded-lg border border-white/15 bg-[#101c41] px-2 text-sm text-white"
                          >
                            <option value="">Choisir un joueur</option>
                            {session.starters.map((number) => (
                              <option key={number} value={number}>{playerName(players, number)}</option>
                            ))}
                          </select>
                        </label>
                        <label className="text-xs font-semibold text-white/70">
                          Joueur enregistré remplaçant
                          <select
                            value={correctionSubstituteNumber}
                            onChange={(event) => setCorrectionSubstituteNumber(event.target.value)}
                            disabled={saving}
                            className="mt-1 h-10 w-full rounded-lg border border-white/15 bg-[#101c41] px-2 text-sm text-white"
                          >
                            <option value="">Choisir un joueur</option>
                            {session.substitutes.map((number) => (
                              <option key={number} value={number}>{playerName(players, number)}</option>
                            ))}
                          </select>
                        </label>
                      </div>
                      <button
                        type="button"
                        disabled={saving || !correctionStarterNumber || !correctionSubstituteNumber}
                        onClick={() => void correctStarterSubstituteSwap().catch(() => undefined)}
                        className="mt-3 inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-amber-300 px-3 text-xs font-black text-blue-950 disabled:opacity-40"
                      >
                        <ArrowLeftRight aria-hidden="true" className="size-4" />
                        Permuter et recalculer
                      </button>
                      {absentLivePlayerNumbers.length > 0 && (
                        <div className="mt-4 rounded-lg border border-rose-300/25 bg-rose-400/5 p-3">
                          <p className="text-[11px] font-bold text-rose-100">
                            Joueur présent dans le direct mais absent de la feuille officielle
                          </p>
                          <p className="mt-1 text-[10px] leading-relaxed text-white/60">
                            Réattribue ses minutes et ses actions au joueur officiel. La composition corrigée sera reprise de la feuille.
                          </p>
                          <div className="mt-3 grid gap-2 sm:grid-cols-2">
                            <label className="text-xs font-semibold text-white/70">
                              Joueur à retirer du direct
                              <select
                                value={resolvedAbsentPlayerNumber}
                                onChange={(event) => setCorrectionAbsentPlayerNumber(event.target.value)}
                                disabled={saving}
                                className="mt-1 h-10 w-full rounded-lg border border-white/15 bg-[#101c41] px-2 text-sm text-white"
                              >
                                <option value="">Choisir un joueur</option>
                                {absentLivePlayerNumbers.map((number) => (
                                  <option key={number} value={number}>{playerName(players, number)}</option>
                                ))}
                              </select>
                            </label>
                            <label className="text-xs font-semibold text-white/70">
                              Joueur titulaire officiel à créditer
                              <select
                                value={resolvedOfficialPlayerNumber}
                                onChange={(event) => setCorrectionOfficialPlayerNumber(event.target.value)}
                                disabled={saving}
                                className="mt-1 h-10 w-full rounded-lg border border-white/15 bg-[#101c41] px-2 text-sm text-white"
                              >
                                <option value="">Choisir le joueur officiel</option>
                                {officialLineup.starters.map((number) => (
                                  <option key={number} value={number}>{playerName(players, number)} · titulaire</option>
                                ))}
                              </select>
                            </label>
                          </div>
                          <button
                            type="button"
                            disabled={saving || !resolvedAbsentPlayerNumber || !resolvedOfficialPlayerNumber}
                            onClick={() => void correctAbsentLivePlayer().catch(() => undefined)}
                            className="mt-3 inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-rose-200 px-3 text-xs font-black text-blue-950 disabled:opacity-40"
                          >
                            Réattribuer et recalculer
                          </button>
                        </div>
                      )}
                    </details>
                  )}
                </div>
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
                  <section className="hidden rounded-2xl border border-white/10 bg-white/[0.05] p-4 sm:block">
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <h3 className="font-black">Ajouter un but</h3>
                    <label className="flex items-center gap-2 text-xs font-bold text-white/70">
                      Minute
                      <input
                        type="number"
                        min={1}
                        max={currentMatchMinute}
                        value={eventMinuteOverride ?? currentMatchMinute}
                        onChange={(event) => setEventMinuteOverride(event.target.value)}
                        className="h-9 w-16 rounded-lg border border-white/15 bg-[#101c41] px-2 text-center text-sm text-white"
                      />
                    </label>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <LivePlayerPickerField
                      label="Buteur ESG (facultatif)"
                      dialogTitle="Choisir le buteur"
                      dialogSubtitle={`${activePlayerOptions.length} joueur${activePlayerOptions.length > 1 ? 's' : ''} sur le terrain`}
                      emptyLabel="Choisir le buteur"
                      emptyOptionLabel="Non renseigné (buteur inconnu)"
                      value={scorerNumber}
                      options={activePlayerOptions}
                      disabled={saving}
                      onChange={(nextScorer) => {
                        setScorerNumber(nextScorer)
                        if (nextScorer && nextScorer === assistNumber) {
                          setAssistNumber('')
                        }
                      }}
                    />
                    <LivePlayerPickerField
                      label="Passeur (facultatif)"
                      dialogTitle="Choisir le passeur"
                      dialogSubtitle={`${assistPlayerOptions.length} joueur${assistPlayerOptions.length > 1 ? 's' : ''} sur le terrain`}
                      emptyLabel="Sans passe décisive"
                      value={assistNumber}
                      options={assistPlayerOptions}
                      disabled={saving}
                      onChange={setAssistNumber}
                    />
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <button type="button" disabled={saving} onClick={() => void addGoal('for').catch(() => undefined)} className="min-h-11 rounded-xl bg-emerald-400 px-3 text-sm font-black text-emerald-950 disabled:opacity-50">+ But ESG</button>
                    <button type="button" disabled={saving} onClick={() => void addGoal('against').catch(() => undefined)} className="min-h-11 rounded-xl bg-rose-400/15 px-3 text-sm font-black text-rose-100 disabled:opacity-50">+ But adverse</button>
                  </div>
                  </section>
                )}

                {session.phase !== 'finished' && (
                  <div className="hidden sm:block">
                    <SubstitutionEntryForm
                      title="Remplacement"
                      badge="Entrées libres"
                      buttonLabel="Valider le remplacement"
                      currentMatchMinute={currentMatchMinute}
                      minuteValue={eventMinuteOverride ?? currentMatchMinute}
                      saving={saving}
                      playerOut={playerOut}
                      playerIn={playerIn}
                      pitchPlayers={substitutionPitchPlayers}
                      benchPlayers={benchPlayers}
                      onMinuteChange={(minute) => {
                        setEventMinuteOverride(minute)
                        setPlayerOut('')
                        setPlayerIn('')
                      }}
                      onPlayerOutChange={setPlayerOut}
                      onPlayerInChange={setPlayerIn}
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
              <section className="rounded-2xl border border-amber-300/30 bg-amber-300/[0.08] p-4">
                <h3 className="text-lg font-black">Récapitulatif à valider</h3>
                <p className="mt-1 text-sm text-white/70">Score final : {summary.goalsFor} – {summary.goalsAgainst} · temps arrondi à la minute.</p>
                <div className="mt-3 overflow-hidden rounded-xl border border-white/10">
                  <div className="grid grid-cols-[1fr_auto_auto_auto] gap-2 bg-white/10 px-3 py-2 text-[10px] font-black uppercase text-white/65">
                    <span>Joueur</span><span>MN</span><span>BUT</span><span>PASSE</span>
                  </div>
                  {summary.players.map((player) => (
                    <div key={player.number} className="grid grid-cols-[1fr_auto_auto_auto] gap-2 border-t border-white/10 px-3 py-2 text-sm">
                      <span className="min-w-0 truncate">{playerName(players, player.number)}</span>
                      <span className="w-10 text-right font-bold tabular-nums">{player.minutes}</span>
                      <span className="w-10 text-right font-bold tabular-nums">{player.goals}</span>
                      <span className="w-10 text-right font-bold tabular-nums">{player.assists}</span>
                    </div>
                  ))}
                </div>
                {session.completed ? (
                  <p role="status" className="mt-3 flex items-center gap-2 font-bold text-emerald-300"><Check aria-hidden="true" className="size-4" />Résultat et statistiques enregistrés dans la feuille.</p>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        const nextShowReview = !showReview
                        setShowReview(nextShowReview)
                        if (!nextShowReview) setForgottenSubstitutionOpen(false)
                      }}
                      className="mt-3 min-h-10 text-xs font-bold text-amber-200 underline underline-offset-2"
                    >
                      {showReview ? 'Masquer la confirmation' : 'Je vérifie le récapitulatif'}
                    </button>
                    {showReview && (
                      <>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => setForgottenSubstitutionOpen(true)}
                          className="mt-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/10 px-4 text-sm font-bold text-white disabled:opacity-50"
                        >
                          <ArrowLeftRight aria-hidden="true" className="size-4" />
                          Ajouter un remplacement oublié
                        </button>
                        <button type="button" disabled={saving} onClick={() => void finalize().catch(() => undefined)} className="mt-2 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-amber-300 px-4 text-sm font-black text-amber-950 disabled:opacity-50">
                          <Save aria-hidden="true" className="size-4" />
                          {saving ? 'Enregistrement…' : tournamentTarget ? 'Valider et enregistrer dans le tournoi' : 'Valider et remplir la feuille'}
                        </button>
                      </>
                    )}
                    {summaryState.error && (
                      <p role="alert" className="rounded-xl border border-rose-300/30 bg-rose-400/10 px-3 py-2 text-sm text-rose-100">
                        {summaryState.error}
                      </p>
                    )}
                  </>
                )}
              </section>
            )}
          </>
        )}

        {error && !forgottenSubstitutionOpen && <p role="alert" className="rounded-xl border border-rose-300/30 bg-rose-400/10 px-3 py-2 text-sm text-rose-100">{error}</p>}
        {saving && <p role="status" className="text-center text-xs font-semibold text-white/60">Sauvegarde…</p>}
      </main>
      {session && session.phase !== 'ready' && !session.completed && (
        <div className="fixed inset-x-0 bottom-0 z-[95] border-t border-white/10 bg-[#101c41]/95 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2 backdrop-blur-xl sm:hidden">
          <div className="mx-auto grid max-w-md grid-cols-3 gap-1.5">
            {session.phase !== 'finished' && (
              <>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setMobileGoalOpen(true)}
                  className="min-h-11 rounded-xl bg-emerald-400 px-1.5 text-xs font-black text-emerald-950 shadow-lg disabled:opacity-50"
                >
                  + But ESG
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void addGoal('against').catch(() => undefined)}
                  className="min-h-11 rounded-xl border border-rose-300/40 bg-rose-500/20 px-1.5 text-xs font-black text-rose-100 disabled:opacity-50"
                >
                  + Adverse
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setMobileSubstitutionRequest(Date.now())}
                  className="inline-flex min-h-11 items-center justify-center gap-1 rounded-xl border border-amber-300/40 bg-amber-400/15 px-1.5 text-xs font-black text-amber-100 disabled:opacity-50"
                >
                  <ArrowLeftRight aria-hidden="true" className="size-4" />
                  Changement
                </button>
              </>
            )}
          </div>
        </div>
      )}
      {mobileGoalOpen && session && typeof document !== 'undefined' && createPortal(
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Ajouter un but ESG"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !saving) setMobileGoalOpen(false)
          }}
          className="fixed inset-0 z-[150] flex items-end justify-center bg-[#07102a]/80 p-2 backdrop-blur-sm sm:hidden"
        >
          <section className="flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-3xl border-2 border-white/15 bg-[#101c41] text-white shadow-2xl">
            <header className="flex shrink-0 items-center justify-between gap-3 border-b border-white/10 bg-[#14234e] px-4 py-3">
              <div>
                <p className="text-[10px] font-black uppercase tracking-[0.18em] text-emerald-300">But ESG</p>
                <h3 className="mt-1 text-xl font-black">Ajouter un but</h3>
              </div>
              <button
                type="button"
                onClick={() => setMobileGoalOpen(false)}
                disabled={saving}
                aria-label="Fermer"
                className="grid size-11 shrink-0 place-items-center rounded-full border border-white/20 bg-white/10 text-white transition hover:bg-white/20 disabled:opacity-50"
              >
                <X aria-hidden="true" className="size-5" />
              </button>
            </header>

            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
              <label className="flex items-center gap-3 text-sm font-black text-white/80">
                Minute
                <input
                  type="number"
                  min={1}
                  max={currentMatchMinute}
                  value={eventMinuteOverride ?? currentMatchMinute}
                  onChange={(event) => setEventMinuteOverride(event.target.value)}
                  disabled={saving}
                  className="h-12 w-20 rounded-xl border border-white/15 bg-[#09142f] px-3 text-center text-base font-black text-white"
                />
              </label>

              <LivePlayerPickerField
                label="Buteur ESG"
                dialogTitle="Choisir le buteur"
                dialogSubtitle={`${activePlayerOptions.length} joueur${activePlayerOptions.length > 1 ? 's' : ''} sur le terrain`}
                emptyLabel="Choisir le buteur"
                emptyOptionLabel="Buteur inconnu"
                value={scorerNumber}
                options={activePlayerOptions}
                disabled={saving}
                onChange={(nextScorer) => {
                  setScorerNumber(nextScorer)
                  if (nextScorer && nextScorer === assistNumber) setAssistNumber('')
                }}
              />
              <LivePlayerPickerField
                label="Passeur décisif"
                dialogTitle="Choisir le passeur"
                dialogSubtitle={`${assistPlayerOptions.length} joueur${assistPlayerOptions.length > 1 ? 's' : ''} disponible${assistPlayerOptions.length > 1 ? 's' : ''}`}
                emptyLabel="Sans passe décisive"
                value={assistNumber}
                options={assistPlayerOptions}
                disabled={saving}
                onChange={setAssistNumber}
              />
            </div>

            <footer className="shrink-0 border-t border-white/10 bg-[#14234e] p-3">
              <button
                type="button"
                disabled={saving}
                onClick={() => {
                  void addGoal('for')
                    .then((added) => {
                      if (added) setMobileGoalOpen(false)
                    })
                    .catch((saveError) => setError(saveError instanceof Error ? saveError.message : 'Impossible d’enregistrer le but.'))
                }}
                className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-400 px-4 text-base font-black text-emerald-950 shadow-lg disabled:opacity-50"
              >
                <Save aria-hidden="true" className="size-5" />
                Enregistrer le but
              </button>
            </footer>
          </section>
        </div>,
        document.body,
      )}
      {session && showReview && forgottenSubstitutionOpen && session.phase === 'finished' && !session.completed && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-[#07102a]/85 p-2 backdrop-blur-sm sm:p-5"
          onClick={(event) => {
            if (event.target === event.currentTarget && !saving) {
              setForgottenSubstitutionOpen(false)
            }
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="forgotten-substitution-title"
            className="flex max-h-[94dvh] w-full max-w-xl flex-col overflow-hidden rounded-3xl border border-white/15 bg-[#101c41] shadow-2xl"
          >
            <header className="flex items-start justify-between gap-4 border-b border-white/10 px-4 py-4 sm:px-6">
              <div>
                <h2 id="forgotten-substitution-title" className="text-lg font-black">
                  Ajouter un remplacement oublié
                </h2>
                <p className="mt-1 text-xs text-white/55">Avant de valider la feuille de match</p>
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={() => setForgottenSubstitutionOpen(false)}
                aria-label="Fermer"
                className="grid size-10 shrink-0 place-items-center rounded-full border border-white/15 bg-white/10 text-white disabled:opacity-50"
              >
                <X aria-hidden="true" className="size-5" />
              </button>
            </header>
            <div className="overflow-y-auto p-4 sm:p-6">
              <SubstitutionEntryForm
                buttonLabel="Ajouter ce changement"
                currentMatchMinute={currentMatchMinute}
                minuteValue={eventMinuteOverride ?? currentMatchMinute}
                saving={saving}
                playerOut={playerOut}
                playerIn={playerIn}
                pitchPlayers={substitutionPitchPlayers}
                benchPlayers={benchPlayers}
                onMinuteChange={(minute) => {
                  setEventMinuteOverride(minute)
                  setPlayerOut('')
                  setPlayerIn('')
                }}
                onPlayerOutChange={setPlayerOut}
                onPlayerInChange={setPlayerIn}
                onSave={() => {
                  void addSubstitution().then((added) => {
                    if (added) setForgottenSubstitutionOpen(false)
                  }).catch(() => undefined)
                }}
              />
              {error && <p role="alert" className="mt-3 rounded-xl border border-rose-300/30 bg-rose-400/10 px-3 py-2 text-sm text-rose-100">{error}</p>}
            </div>
          </section>
        </div>
      )}
    </div>,
    document.body,
  )
}
