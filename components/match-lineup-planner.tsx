'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRef } from 'react'
import { createPortal } from 'react-dom'
import { Armchair, CheckCircle2, ChevronRight, LoaderCircle, X } from 'lucide-react'
import { ClubCrest } from '@/components/club-crest'
import {
  getOfflineLineups,
  queuePendingLineup,
  removePendingLineup,
  saveOfflineLineups,
} from '@/lib/offline-storage'
import { PlayerCard } from '@/components/player-stats'
import { countCancelledCallupsForPlayer } from '@/lib/cancelled-match-callups'
import type { Convocation } from '@/lib/convocations'
import type { MatchSheetEntry } from '@/lib/match-results'
import type { PublicPlayer } from '@/lib/players'
import type { MatchLineup } from '@/lib/match-lineups'
import { buildSeasonPlayingTime, MIN_AVERAGE_MINUTES } from '@/lib/playing-time'
import type { TournamentLineupLimit } from '@/lib/tournaments-shared'
import type { PlayerStats } from '@/lib/stats'
import type { TrainingAttendanceSession } from '@/lib/training-attendance-shared'

type LineupRole = 'starter' | 'substitute'
type LineupAssignments = Record<number, LineupRole>

function JerseyIcon({ number }: { number: number }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 32 32" className="size-7">
      <path
        d="M11 3.5 6 6 2.5 14l5 2.5L10 12v16h12V12l2.5 4.5 5-2.5L26 6l-5-2.5c-1 2.4-2.5 3.5-5 3.5s-4-1.1-5-3.5Z"
        fill="#172554"
        stroke="#d4af37"
        strokeLinejoin="round"
        strokeWidth="1.5"
      />
      <path d="M11 4c.8 2.3 2.4 3.5 5 3.5S20.2 6.3 21 4" fill="none" stroke="#d4af37" strokeWidth="1.3" />
      {number > 0 && (
        <text
          x="16"
          y="21"
          fill="white"
          fontSize={number > 99 ? 5 : number > 9 ? 7 : 9}
          fontWeight="700"
          textAnchor="middle"
        >
          {number}
        </text>
      )}
    </svg>
  )
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isMatchLineup(value: unknown): value is MatchLineup {
  if (!isRecord(value)) return false
  return typeof value.date === 'string' &&
    (value.team === 'E1' || value.team === 'E2') &&
    typeof value.slotColumn === 'number' &&
    Number.isSafeInteger(value.slotColumn) &&
    Array.isArray(value.starters) &&
    value.starters.every((number) => typeof number === 'number' && Number.isSafeInteger(number)) &&
    Array.isArray(value.substitutes) &&
    value.substitutes.every((number) => typeof number === 'number' && Number.isSafeInteger(number))
}

function dateKey(value: string) {
  const iso = value.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)
  if (iso) return `${iso[1]}-${iso[2].padStart(2, '0')}-${iso[3].padStart(2, '0')}`
  const dayFirst = value.match(/^(\d{1,2})[/. -](\d{1,2})[/. -](\d{4})$/)
  if (dayFirst) return `${dayFirst[3]}-${dayFirst[2].padStart(2, '0')}-${dayFirst[1].padStart(2, '0')}`
  return ''
}

function localToday() {
  const now = new Date()
  now.setMinutes(now.getMinutes() - now.getTimezoneOffset())
  return now.toISOString().slice(0, 10)
}

function matchKey(match: Pick<MatchSheetEntry, 'date' | 'team' | 'slotColumn'>) {
  return `${dateKey(match.date)}-${match.team}-${match.slotColumn}`
}

function assignmentsFromLineup(lineup?: MatchLineup): LineupAssignments {
  if (!lineup) return {}
  return Object.fromEntries([
    ...lineup.starters.map((number) => [number, 'starter' as const]),
    ...lineup.substitutes.map((number) => [number, 'substitute' as const]),
  ])
}

function isCalledForTeam(convocation: Convocation | undefined, date: string, team: 'E1' | 'E2') {
  const callup = convocation?.matches.find((item) => dateKey(item.date) === date)
  return Boolean(
    callup &&
    (callup.status === 'called' || callup.status === 'present') &&
    (callup.team === team || callup.team === 'E1+E2'),
  )
}

const LINEUP_UPDATED_EVENT = 'esg:lineup-updated'

function broadcastLineupUpdate(lineup: MatchLineup) {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent<MatchLineup>(LINEUP_UPDATED_EVENT, { detail: lineup }))
}

export function useMatchLineups(enabled: boolean) {
  const [lineups, setLineups] = useState<MatchLineup[]>([])
  const [tournamentLineupLimits, setTournamentLineupLimits] = useState<Record<string, TournamentLineupLimit>>({})
  const [loading, setLoading] = useState(true)
  const [pendingKeys, setPendingKeys] = useState<Set<string>>(() => new Set())
  const [savedKey, setSavedKey] = useState('')
  const [error, setError] = useState('')
  const saveQueues = useRef(new Map<string, Promise<void>>())

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return
    const onLineupUpdated = (event: Event) => {
      const updated = (event as CustomEvent<MatchLineup>).detail
      if (!isMatchLineup(updated)) return
      const key = matchKey(updated)
      setLineups((current) => [
        ...current.filter((item) => matchKey(item) !== key),
        updated,
      ])
    }
    window.addEventListener(LINEUP_UPDATED_EVENT, onLineupUpdated)
    return () => window.removeEventListener(LINEUP_UPDATED_EVENT, onLineupUpdated)
  }, [enabled])

  useEffect(() => {
    if (!enabled) {
      setLoading(false)
      return
    }

    let active = true
    const cachedLineups = getOfflineLineups()
    setLoading(true)

    fetch('/api/educators/match-lineups', { cache: 'no-store' })
      .then(async (response) => {
        const result = await response.json()
        if (!response.ok) throw new Error(result.error ?? 'Impossible de charger les feuilles de match.')
        const lineupsValue: unknown = result.lineups
        if (!Array.isArray(lineupsValue) || !lineupsValue.every(isMatchLineup)) {
          throw new Error('Les feuilles de match reçues sont invalides.')
        }
        if (active) {
          setLineups(lineupsValue)
          const limits: TournamentLineupLimit[] = Array.isArray(result.tournamentLineupLimits)
            ? (result.tournamentLineupLimits as unknown[]).filter((item: unknown): item is TournamentLineupLimit =>
                isRecord(item) && typeof item.date === 'string' &&
                (item.team === 'E1' || item.team === 'E2') &&
                typeof item.slotColumn === 'number' &&
                (item.playersOnPitch === 5 || item.playersOnPitch === 8) &&
                (item.maxSubstitutes === 3 || item.maxSubstitutes === 4),
              )
            : []
          setTournamentLineupLimits(Object.fromEntries(limits.map((item) => [matchKey(item), item])))
          saveOfflineLineups(lineupsValue)
        }
      })
      .catch((loadError) => {
        if (!active) return
        if (cachedLineups) {
          setLineups(cachedLineups)
        } else {
          setError(loadError instanceof Error ? loadError.message : 'Impossible de charger les feuilles de match.')
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [enabled])

  const saveLineup = useCallback((
    match: MatchSheetEntry & { date: string },
    starters: number[],
    substitutes: number[],
  ) => {
    const key = matchKey(match)
    const previousSave = saveQueues.current.get(key) ?? Promise.resolve()
    setPendingKeys((current) => new Set(current).add(key))
    setError('')
    setSavedKey('')

    const localLineup: MatchLineup = {
      date: match.date,
      team: match.team,
      slotColumn: match.slotColumn,
      starters,
      substitutes,
    }

    const task = previousSave.catch(() => undefined).then(async () => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        queuePendingLineup(localLineup)
        setLineups((current) => [
          ...current.filter((item) => matchKey(item) !== key),
          localLineup,
        ])
        broadcastLineupUpdate(localLineup)
        setSavedKey(key)
        return
      }
      try {
        const controller = new AbortController()
        const timeout = window.setTimeout(() => controller.abort(), 20000)
        let response: Response
        try {
          response = await fetch('/api/educators/match-lineups', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              date: match.date,
              team: match.team,
              slotColumn: match.slotColumn,
              starters,
              substitutes,
            }),
            signal: controller.signal,
          })
        } finally {
          window.clearTimeout(timeout)
        }
        const result = await response.json()
        if (!response.ok) throw new Error(result.error ?? 'Impossible d’enregistrer la feuille de match.')
        if (!isMatchLineup(result.lineup)) throw new Error('La feuille de match enregistrée est invalide.')
        removePendingLineup(`${match.date}_${match.team}_${match.slotColumn}`)
        setLineups((current) => [
          ...current.filter((lineup) => matchKey(lineup) !== key),
          result.lineup,
        ])
        broadcastLineupUpdate(result.lineup)
        setSavedKey(key)
      } catch (saveError) {
        const isNetwork =
          (typeof navigator !== 'undefined' && !navigator.onLine) ||
          saveError instanceof TypeError ||
          (saveError instanceof Error && saveError.name === 'AbortError') ||
          (saveError instanceof Error && (saveError.message.includes('fetch') || saveError.message.includes('NetworkError')))

        if (isNetwork) {
          queuePendingLineup(localLineup)
          setLineups((current) => [
            ...current.filter((item) => matchKey(item) !== key),
            localLineup,
          ])
          broadcastLineupUpdate(localLineup)
          setSavedKey(key)
        } else {
          setError(saveError instanceof Error ? saveError.message : 'Impossible d’enregistrer la feuille de match.')
        }
      }
    }).finally(() => {
      if (saveQueues.current.get(key) !== task) return
      saveQueues.current.delete(key)
      setPendingKeys((current) => {
        const next = new Set(current)
        next.delete(key)
        return next
      })
    })
    saveQueues.current.set(key, task)
    return task
  }, [])

  return { lineups, tournamentLineupLimits, loading, pendingKeys, savedKey, error, saveLineup }
}

export function MatchLineupEntry({
  match,
  matchEntries,
  players,
  playerStats,
  matchesPlayed,
  trainingAttendance,
  convocations,
  lineups,
  tournamentLineupLimits,
  pendingKeys,
  savedKey,
  saveLineup,
  openRequest,
  hideTrigger = false,
}: {
  match: MatchSheetEntry
  matchEntries: MatchSheetEntry[]
  players: PublicPlayer[]
  playerStats: PlayerStats[]
  matchesPlayed: number
  trainingAttendance: TrainingAttendanceSession[]
  convocations: Convocation[]
  lineups: MatchLineup[]
  tournamentLineupLimits?: Record<string, TournamentLineupLimit>
  pendingKeys: Set<string>
  savedKey: string
  saveLineup: (
    match: MatchSheetEntry & { date: string },
    starters: number[],
    substitutes: number[],
  ) => Promise<void>
  openRequest?: { key: string; requestId: number } | null
  hideTrigger?: boolean
}) {
  const triggerRef = useRef<HTMLButtonElement>(null)
  const closeButtonRef = useRef<HTMLButtonElement>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [selectedPlayerNumber, setSelectedPlayerNumber] = useState<number | null>(null)
  const key = matchKey(match)
  const savedAssignments = assignmentsFromLineup(lineups.find((item) => matchKey(item) === key))
  const [localAssignments, setLocalAssignments] = useState<LineupAssignments>(savedAssignments)
  const localAssignmentsRef = useRef(localAssignments)
  const pending = pendingKeys.has(key)
  const lineupLimit = tournamentLineupLimits?.[key]
  const maxStarters = lineupLimit?.playersOnPitch ?? 8
  const maxSubstitutes = lineupLimit?.maxSubstitutes ?? Number.POSITIVE_INFINITY
  const [limitNotice, setLimitNotice] = useState('')
  useEffect(() => {
    if (pending) return
    const next = assignmentsFromLineup(lineups.find((item) => matchKey(item) === key))
    localAssignmentsRef.current = next
    setLocalAssignments(next)
  }, [key, lineups, pending])
  const assignments = localAssignments
  const calledPlayers = players.filter((player) => isCalledForTeam(
    convocations.find((convocation) => convocation.number === player.number),
    dateKey(match.date),
    match.team,
  ))
  // Repère de la saison : les convoqués sous la moyenne de temps de jeu visée.
  const underPlayed = new Map(buildSeasonPlayingTime(matchEntries).players
    .filter((item) => item.status === 'under')
    .map((item) => [item.number, Math.floor(item.average)]))
  const starters = calledPlayers.filter((player) => assignments[player.number] === 'starter')
  const substitutes = calledPlayers.filter((player) => assignments[player.number] === 'substitute')
  const selectedPlayer = players.find((player) => player.number === selectedPlayerNumber) ?? null
  const selectedPlayerStats = selectedPlayer
    ? playerStats.find((stats) => stats.number === selectedPlayer.number) ?? {
        number: selectedPlayer.number,
        name: selectedPlayer.firstName,
        trainingRate: null,
        matchesCalled: null,
        callUpRate: null,
        starts: null,
        subs: null,
        minutes: null,
        goals: null,
        assists: null,
        ire: null,
      }
    : null
  const playerDialogRef = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = playerDialogRef.current
    if (!dialog) return
    if (selectedPlayer && !dialog.open) dialog.showModal()
    if (!selectedPlayer && dialog.open) dialog.close()
  }, [selectedPlayer])

  useEffect(() => {
    if (!dialogOpen) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setDialogOpen(false)
    }
    const focusFrame = window.requestAnimationFrame(() => closeButtonRef.current?.focus())
    window.addEventListener('keydown', closeOnEscape)
    return () => {
      window.cancelAnimationFrame(focusFrame)
      window.removeEventListener('keydown', closeOnEscape)
      document.body.style.overflow = previousOverflow
      triggerRef.current?.focus()
    }
  }, [dialogOpen])

  useEffect(() => {
    if (openRequest?.key === key) setDialogOpen(true)
  }, [openRequest, key])

  const updateRole = (playerNumber: number, role: LineupRole | null) => {
    const nextAssignments = { ...localAssignmentsRef.current }
    if (role === nextAssignments[playerNumber] || role === null) delete nextAssignments[playerNumber]
    else nextAssignments[playerNumber] = role
    localAssignmentsRef.current = nextAssignments
    setLocalAssignments(nextAssignments)
    const nextStarters = Object.entries(nextAssignments)
      .filter(([, assignment]) => assignment === 'starter')
      .map(([number]) => Number(number))
    const nextSubstitutes = Object.entries(nextAssignments)
      .filter(([, assignment]) => assignment === 'substitute')
      .map(([number]) => Number(number))
    if (nextStarters.length > maxStarters || nextSubstitutes.length > maxSubstitutes) {
      setLimitNotice(nextStarters.length > maxStarters
        ? `Ce match accepte ${maxStarters} titulaires maximum.`
        : `Ce match accepte ${maxSubstitutes} remplaçants maximum.`)
      return
    }
    setLimitNotice('')
    void saveLineup({ ...match, date: dateKey(match.date) }, nextStarters, nextSubstitutes)
  }

  return (
    <>
    {!hideTrigger && (
      <button
        ref={triggerRef}
        id={`match-sheet-${dateKey(match.date)}-${match.team}-${match.slotColumn}`}
        type="button"
        onClick={() => setDialogOpen(true)}
        aria-haspopup="dialog"
        className={`group mt-2 flex min-h-[4.5rem] w-full items-center justify-between gap-3 rounded-2xl border px-3 py-2.5 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${match.team === 'E1' ? 'border-[#172554]/15 border-l-4 border-l-[#172554] bg-white text-[#172554]' : 'border-amber-400/40 border-l-4 border-l-amber-400 bg-amber-50 text-amber-950'}`}
      >
        <span className="flex min-w-0 items-center gap-3">
          <ClubCrest className="size-10 shrink-0 ring-2 ring-[#d4af37]/80" />
          <span className="min-w-0">
            <span className="block text-sm font-black">Feuille de match</span>
            <span className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
              <span className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-black ${match.team === 'E1' ? 'bg-[#172554] text-white dark:bg-amber-300 dark:text-[#172554]' : 'bg-amber-400 text-blue-950'}`}>
                ES Genech {match.team === 'E1' ? '1' : '2'}
              </span>
              <span className="text-xs font-semibold opacity-80">{match.opponent || 'Adversaire à préciser'}</span>
            </span>
            <span className="mt-1 block text-xs font-bold opacity-80">
              {calledPlayers.length} convoqué{calledPlayers.length === 1 ? '' : 's'}
            </span>
          </span>
        </span>
        <ChevronRight aria-hidden="true" className="size-5 shrink-0 opacity-60 transition group-hover:translate-x-0.5 group-hover:opacity-100" />
      </button>
    )}

    {dialogOpen && createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={`match-sheet-title-${dateKey(match.date)}-${match.team}-${match.slotColumn}`}
      onClick={(event) => {
        if (event.target === event.currentTarget) setDialogOpen(false)
      }}
      className="fixed inset-0 z-[100] grid place-items-center bg-[#07102a]/80 p-2 backdrop-blur-sm sm:p-5"
    >
      <section className="flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border-2 border-[#d4af37] bg-[#eef2ff] text-[#172554] shadow-2xl dark:bg-[#111b3b] dark:text-white">
      <header className="flex shrink-0 items-center justify-between gap-3 border-b-4 border-[#d4af37] bg-gradient-to-r from-[#172554] via-[#1e3a8a] to-[#172554] px-4 py-3 text-white sm:px-6 sm:py-4">
        <div className="flex min-w-0 items-center gap-3">
          <ClubCrest className="size-11 ring-2 ring-[#d4af37] sm:size-12" />
          <div className="min-w-0">
            <p className="text-[10px] font-black uppercase tracking-[0.2em] text-[#f4ce45]">ES Genech · U11</p>
            <h2 id={`match-sheet-title-${dateKey(match.date)}-${match.team}-${match.slotColumn}`} className="truncate text-base font-black sm:text-lg">
              Feuille de match · ES Genech {match.team === 'E1' ? '1' : '2'}
            </h2>
            <p className="truncate text-xs font-medium text-white/70">{match.opponent || 'Adversaire à préciser'}</p>
          </div>
        </div>
        <button
          ref={closeButtonRef}
          type="button"
          onClick={() => setDialogOpen(false)}
          aria-label="Fermer la feuille de match"
          className="inline-flex size-10 shrink-0 items-center justify-center rounded-full border border-white/20 bg-white/10 transition hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
        >
          <X aria-hidden="true" className="size-5" />
        </button>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-gradient-to-b from-[#e6edff] to-[#f5f7ff] p-3 sm:p-5">
        {calledPlayers.length === 0 ? (
          <p className="rounded-xl bg-muted px-3 py-5 text-center text-sm text-muted-foreground">
            Enregistre d’abord les convocations de cette équipe.
          </p>
        ) : (
          <>
            <div className="mb-3 rounded-2xl border border-[#172554]/10 bg-white/85 p-3 shadow-sm sm:p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-black text-[#172554]">Composition de l’équipe</p>
                  <p className="mt-0.5 text-[11px] font-medium text-slate-600">Choisis un rôle pour chaque joueur convoqué.</p>
                </div>
                {pending ? (
                  <span role="status" className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-blue-50 px-2.5 py-1 text-[10px] font-bold text-blue-800">
                    <LoaderCircle aria-hidden="true" className="size-3.5 animate-spin" /> Enregistrement
                  </span>
                ) : savedKey === key ? (
                  <span role="status" className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-bold text-emerald-800">
                    <CheckCircle2 aria-hidden="true" className="size-3.5" /> Enregistré
                  </span>
                ) : null}
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <div className="rounded-xl bg-blue-50 px-3 py-2">
                  <div className="flex items-center justify-between gap-2 text-xs font-black text-[#172554]">
                    <span className="inline-flex items-center gap-1.5"><JerseyIcon number={0} /> Titulaires</span>
                    <span>{starters.length}<span className="font-semibold text-slate-500">/{maxStarters}</span></span>
                  </div>
                  <div
                    role="progressbar"
                    aria-label="Nombre de titulaires sélectionnés"
                    aria-valuemin={0}
                    aria-valuemax={maxStarters}
                    aria-valuenow={Math.min(starters.length, maxStarters)}
                    className="mt-2 h-1.5 overflow-hidden rounded-full bg-blue-200"
                  >
                    <div className="h-full rounded-full bg-[#1e3a8a] transition-[width] duration-300" style={{ width: `${Math.min(starters.length / maxStarters, 1) * 100}%` }} />
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2 rounded-xl bg-amber-50 px-3 py-2 text-xs font-black text-amber-950">
                  <span className="inline-flex items-center gap-1.5"><Armchair aria-hidden="true" className="size-4" /> Remplaçants</span>
                  <span>{substitutes.length}{Number.isFinite(maxSubstitutes) ? `/${maxSubstitutes}` : ''}</span>
                </div>
              </div>
              {lineupLimit && <p className="mt-2 text-[10px] font-bold text-indigo-800">Format tournoi : {maxStarters} titulaires et {maxSubstitutes} remplaçants maximum.</p>}
              {limitNotice && <p role="alert" className="mt-2 text-[10px] font-bold text-rose-700">{limitNotice}</p>}
              <p className="mt-2 text-[10px] font-medium text-slate-500">Appuie sur un nom pour ouvrir sa fiche. Tu peux retirer un rôle avec ×.</p>
              {calledPlayers.some((player) => underPlayed.has(player.number)) && (
                <p className="mt-1 text-[10px] font-medium text-amber-800">« À faire jouer » : moins de {MIN_AVERAGE_MINUTES} min de jeu en moyenne par match cette saison.</p>
              )}
            </div>
            <ul className="grid gap-2">
              {calledPlayers.map((player) => {
                const currentRole = assignments[player.number]
                const buttonClass = 'inline-flex size-11 items-center justify-center rounded-lg border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 sm:size-9'
                return (
                  <li key={player.number} className="flex min-h-14 min-w-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-[#172554]/10 bg-white px-2.5 py-2 shadow-sm sm:flex-nowrap sm:px-3">
                    <button
                      type="button"
                      onClick={() => setSelectedPlayerNumber(player.number)}
                      aria-label={`Voir la fiche de ${player.firstName}${underPlayed.has(player.number) ? ', à faire jouer' : ''}`}
                      className="flex min-w-0 basis-full items-center gap-1 rounded-md text-left text-sm font-medium text-[#172554] underline-offset-2 hover:text-blue-800 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d4af37] sm:basis-auto sm:flex-1"
                    >
                      <span className="min-w-0 whitespace-normal break-words leading-snug">{player.firstName}</span>
                      <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-slate-400" />
                      {underPlayed.has(player.number) && (
                        <span className="ml-1 shrink-0 rounded-full border border-amber-500/60 bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-950">
                          À faire jouer · {underPlayed.get(player.number)} min
                        </span>
                      )}
                    </button>
                    <div role="group" aria-label={`Action pour ${player.firstName}`} className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        title="Commence le match"
                        aria-label={`${currentRole === 'starter' ? 'Retirer : ' : 'Choisir : '}commence le match pour ${player.firstName}`}
                        aria-pressed={currentRole === 'starter'}
                        disabled={currentRole !== 'starter' && starters.length >= maxStarters}
                        onClick={() => updateRole(player.number, 'starter')}
                        className={`${buttonClass} !h-10 !w-auto gap-1.5 px-2 text-[10px] font-extrabold sm:!h-9 sm:px-2.5 ${currentRole === 'starter' ? 'border-[#172554] bg-[#172554] text-white ring-2 ring-[#d4af37]/70' : 'border-[#172554]/20 bg-white text-[#172554] hover:bg-blue-50'}`}
                      >
                        <JerseyIcon number={player.number} />
                        <span>Titulaire</span>
                      </button>
                      <button
                        type="button"
                        title="Peut entrer en cours de jeu"
                        aria-label={`${currentRole === 'substitute' ? 'Retirer : ' : 'Choisir : '}peut entrer en cours de jeu pour ${player.firstName}`}
                        aria-pressed={currentRole === 'substitute'}
                        disabled={currentRole !== 'substitute' && substitutes.length >= maxSubstitutes}
                        onClick={() => updateRole(player.number, 'substitute')}
                        className={`${buttonClass} !h-10 !w-auto gap-1.5 px-2 text-[10px] font-extrabold sm:!h-9 sm:px-2.5 ${currentRole === 'substitute' ? 'border-amber-500 bg-amber-100 text-amber-950 ring-2 ring-amber-300' : 'border-[#172554]/20 bg-white text-[#172554] hover:bg-amber-50'}`}
                      >
                        <Armchair aria-hidden="true" className="size-4" />
                        <span>Remplaçant</span>
                      </button>
                      {currentRole && (
                        <button
                          type="button"
                          title="Retirer ce choix"
                          aria-label={`Retirer le choix pour ${player.firstName}`}
                          onClick={() => updateRole(player.number, null)}
                          className={`${buttonClass} border-accent/50 bg-background text-muted-foreground hover:bg-muted`}
                        >
                          <X aria-hidden="true" className="size-5" />
                        </button>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
            {starters.length >= maxStarters && (
              <p role="status" className="mt-1 text-xs font-medium text-amber-800">
                Les {maxStarters} places de titulaires sont prises. Retire d’abord un titulaire avec le bouton × pour en choisir un autre.
              </p>
            )}
          </>
        )}
      </div>
      </section>
    </div>,
    document.body,
    )}
    {selectedPlayer && selectedPlayerStats && createPortal(
      <dialog
        ref={playerDialogRef}
        aria-labelledby="selected-player-card-title"
        onClose={() => setSelectedPlayerNumber(null)}
        onClick={(event) => {
          if (event.target === event.currentTarget) event.currentTarget.close()
        }}
        className="fixed inset-0 z-[110] m-auto max-h-[calc(100dvh-1.5rem)] w-[min(42rem,calc(100vw-1.5rem))] overflow-y-auto overscroll-contain rounded-2xl border-0 bg-transparent p-0 shadow-2xl backdrop:bg-[#07102a]/75"
      >
        <PlayerCard
          stats={selectedPlayerStats}
          player={selectedPlayer}
          trainingAttendance={trainingAttendance}
          convocation={convocations.find((convocation) => convocation.number === selectedPlayer.number)}
          matchesPlayed={matchesPlayed}
          cancelledMatchesForPlayer={countCancelledCallupsForPlayer(selectedPlayer.number, convocations, matchEntries)}
          onClose={() => playerDialogRef.current?.close()}
        />
      </dialog>,
      document.body,
    )}
    </>
  )
}
