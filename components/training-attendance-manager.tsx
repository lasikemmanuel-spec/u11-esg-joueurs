'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  CalendarClock,
  CircleCheck,
  CircleHelp,
  CloudRain,
  MessageCircle,
  RefreshCw,
  RotateCcw,
  Save,
  X,
} from 'lucide-react'
import { PlayerSearchInput } from '@/components/player-search-input'
import { TrainingDatePicker } from '@/components/training-date-picker'
import { TrainingHistory } from '@/components/training-history'
import { useTeamPlanningEvents } from '@/components/use-team-planning-events'
import {
  getOfflineAttendance,
  queuePendingAttendance,
  removePendingAttendance,
  saveOfflineAttendance,
} from '@/lib/offline-storage'
import type { PublicPlayer } from '@/lib/players'
import { matchesSearch } from '@/lib/search'
import {
  TRAINING_ATTENDANCE_STATUSES,
  initialAttendanceDraft,
  isTrainingEntryClosed,
  trainingEntryOpeningDate,
  type TrainingAttendanceDraft,
  type TrainingAttendanceSession,
  type TrainingAttendanceStatus,
} from '@/lib/training-attendance-shared'
import { getTrainingDays } from '@/lib/training-history'

export type TrainingAttendanceView = 'entry' | 'history'

const ABSENCE_STATUSES = TRAINING_ATTENDANCE_STATUSES.filter((status) => status.value !== 'P')

const ABSENCE_LABELS: Record<Exclude<TrainingAttendanceStatus, 'P'>, string> = {
  AJ: 'Justifiée',
  AI: 'Injustifiée',
  B: 'Blessé',
  E: 'Exempt',
}

/** Dernier mardi ou vendredi, aujourd'hui compris : la séance du lendemain se choisit à la main. */
function latestTrainingDate() {
  const date = new Date()
  date.setHours(12, 0, 0, 0)
  while (date.getDay() !== 2 && date.getDay() !== 5) date.setDate(date.getDate() - 1)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function formatDate(date: string) {
  return new Date(`${date}T12:00:00`).toLocaleDateString('fr-FR', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  })
}

export function TrainingAttendanceManager({
  players,
  sessions,
  loadError,
  initialDate,
  initialView = 'entry',
  onPrepareCancellation,
}: {
  players: PublicPlayer[]
  sessions: TrainingAttendanceSession[]
  loadError: boolean
  initialDate: string | null
  initialView?: TrainingAttendanceView
  onPrepareCancellation: (date: string) => void
}) {
  const router = useRouter()
  const { events: planningEvents } = useTeamPlanningEvents()
  const [view, setView] = useState<TrainingAttendanceView>(initialView)
  const [query, setQuery] = useState('')
  const [date, setDate] = useState(initialDate ?? '')
  const [statuses, setStatuses] = useState<TrainingAttendanceDraft>({})
  const [savedStatuses, setSavedStatuses] = useState<TrainingAttendanceDraft>({})
  const [started, setStarted] = useState(false)
  const [saving, setSaving] = useState(false)
  const [cancellationSaving, setCancellationSaving] = useState(false)
  const [showCancellationForm, setShowCancellationForm] = useState(false)
  const [cancellationReason, setCancellationReason] = useState('Météo')
  const [cancellationError, setCancellationError] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    if (!date) setDate(latestTrainingDate())
  }, [date])

  const savedSession = useMemo(() => sessions.find((session) => session.date === date), [sessions, date])
  useEffect(() => {
    setQuery('')
    setMessage('')
    setError('')
    setShowCancellationForm(false)
    setCancellationError('')
  }, [date])

  useEffect(() => {
    if (!date) return
    const offlineEntries = getOfflineAttendance(date)
    const draft = initialAttendanceDraft(
      players.map((player) => player.number),
      savedSession?.playerStatuses,
      offlineEntries ? Object.fromEntries(offlineEntries.map((entry) => [entry.number, entry.status])) : null,
    )
    setStatuses(draft.statuses)
    setSavedStatuses(draft.statuses)
    setStarted(draft.started)
  }, [date, savedSession, players])

  const trainingDays = useMemo(() => getTrainingDays(sessions, planningEvents), [sessions, planningEvents])
  const visiblePlayers = players.filter((player) => matchesSearch(query, [player.firstName, player.lastName, String(player.number)]))
  const present = players.filter((player) => statuses[player.number] === 'P').length
  const missing = players.filter((player) => !statuses[player.number]).length
  const absent = players.length - present - missing
  const hasUnsavedChanges = players.some(
    (player) => (statuses[player.number] ?? '') !== (savedStatuses[player.number] ?? ''),
  )

  const changeDate = (nextDate: string) => {
    if (
      nextDate !== date &&
      hasUnsavedChanges &&
      !window.confirm('Tu as des modifications non enregistrées. Changer de date les abandonnera. Continuer ?')
    ) return false
    setDate(nextDate)
    return true
  }

  const setStatus = (number: number, status: TrainingAttendanceStatus) => {
    setStatuses((current) => ({ ...current, [number]: status }))
    setMessage('')
    setError('')
  }

  const completeWithPresent = () => {
    setStatuses((current) => Object.fromEntries(
      players.map((player) => [player.number, current[player.number] || 'P' as const]),
    ))
    setMessage('')
    setError('')
  }

  const cancelSession = async () => {
    if (!date || !cancellationReason.trim()) return
    setCancellationSaving(true)
    setCancellationError('')
    try {
      const response = await fetch('/api/educators/training-cancellations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ date, reason: cancellationReason }),
      })
      const result = await response.json() as { error?: string }
      if (!response.ok) throw new Error(result.error ?? 'Impossible d’annuler la séance.')
      setShowCancellationForm(false)
      setMessage('')
      removePendingAttendance(date)
      saveOfflineAttendance(date, players.map((player) => ({ number: player.number, status: '' })))
      router.refresh()
    } catch (cause) {
      setCancellationError(cause instanceof Error ? cause.message : 'Impossible d’annuler la séance.')
    } finally {
      setCancellationSaving(false)
    }
  }

  const reinstateSession = async () => {
    if (!date) return
    setCancellationSaving(true)
    setCancellationError('')
    try {
      const response = await fetch(`/api/educators/training-cancellations?date=${encodeURIComponent(date)}`, {
        method: 'DELETE',
      })
      const result = await response.json() as { error?: string }
      if (!response.ok) throw new Error(result.error ?? 'Impossible de rétablir la séance.')
      router.refresh()
    } catch (cause) {
      setCancellationError(cause instanceof Error ? cause.message : 'Impossible de rétablir la séance.')
    } finally {
      setCancellationSaving(false)
    }
  }

  const save = async () => {
    if (savedSession?.cancellation) return
    setSaving(true)
    setMessage('')
    setError('')
    const entries = players.map((player) => ({ number: player.number, status: statuses[player.number] }))
    const savedSnapshot = Object.fromEntries(entries.map((entry) => [entry.number, entry.status ?? '']))
    saveOfflineAttendance(date, entries)

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      queuePendingAttendance(date, entries)
      setSavedStatuses(savedSnapshot)
      setStarted(true)
      setMessage('Présences sauvegardées localement (mode hors-ligne) 📡. Elles seront transmises automatiquement dès la reconnexion.')
      setSaving(false)
      return
    }

    try {
      const response = await fetch('/api/educators/training-attendance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ date, entries }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error ?? 'Enregistrement impossible.')
      removePendingAttendance(date)
      setSavedStatuses(savedSnapshot)
      setStarted(true)
      setMessage('Enregistré dans le Sheet.')
      router.refresh()
    } catch (cause) {
      const isNetwork =
        (typeof navigator !== 'undefined' && !navigator.onLine) ||
        cause instanceof TypeError ||
        (cause instanceof Error && (cause.message.includes('fetch') || cause.message.includes('NetworkError')))

      if (isNetwork) {
        queuePendingAttendance(date, entries)
        setSavedStatuses(savedSnapshot)
        setStarted(true)
        setMessage('Connexion coupée : présences enregistrées localement (mode hors-ligne) 📡. Elles seront envoyées dès le retour du réseau.')
      } else {
        setError(cause instanceof Error ? cause.message : 'Enregistrement impossible.')
      }
    } finally {
      setSaving(false)
    }
  }

  const cancellation = savedSession?.cancellation
  const busy = saving || cancellationSaving
  const upcoming = Boolean(date) && isTrainingEntryClosed(date)
  const canSave = Boolean(date) && !upcoming && !loadError && !cancellation && players.length > 0 && missing === 0 && !busy

  return (
    <section className="flex flex-col gap-3" aria-label="Présences aux entraînements">
      <div role="group" aria-label="Affichage des entraînements" className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1">
        {([['entry', 'Saisie'], ['history', 'Historique']] as const).map(([id, label]) => (
          <button
            key={id}
            type="button"
            aria-pressed={view === id}
            onClick={() => setView(id)}
            className={`min-h-11 rounded-lg text-sm font-black transition ${view === id ? 'bg-[#14234e] text-amber-300 shadow' : 'text-muted-foreground hover:text-foreground'}`}
          >
            {label}
          </button>
        ))}
      </div>

      {view === 'entry' && (
        <header className="rounded-2xl bg-[#14234e] p-3 text-white shadow-md sm:p-4">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3">
            <h2 className="text-lg font-black sm:text-2xl">Présences</h2>
            {!cancellation && !loadError && !upcoming && (
              <p aria-live="polite" className="text-sm font-bold tabular-nums text-white/85">
                {present} présent{present > 1 ? 's' : ''} · {absent} absent{absent > 1 ? 's' : ''}
                {missing > 0 && <span className="text-amber-300"> · {missing} à renseigner</span>}
              </p>
            )}
          </div>
          <TrainingDatePicker date={date} days={trainingDays} disabled={busy} onChange={changeDate} />
        </header>
      )}

      {loadError ? (
        <div role="alert" className="rounded-xl border border-amber-500/50 bg-amber-50 p-4 text-sm text-amber-950">
          <p className="font-bold">L’historique du classeur n’a pas pu être chargé.</p>
          <p className="mt-1">Actualise la page avant de saisir une séance pour éviter d’écraser des données.</p>
          <button type="button" onClick={() => router.refresh()} className="mt-3 font-bold underline"><RefreshCw aria-hidden="true" className="mr-1 inline size-4" />Réessayer</button>
        </div>
      ) : view === 'history' ? (
        <TrainingHistory
          players={players}
          sessions={sessions}
          days={trainingDays}
          onEdit={(nextDate) => {
            if (changeDate(nextDate)) setView('entry')
          }}
        />
      ) : cancellation ? (
        <section className="rounded-2xl border border-sky-300 bg-sky-50 p-4 text-sky-950 shadow-sm" aria-labelledby="training-cancelled-title">
          <h3 id="training-cancelled-title" className="flex items-center gap-2 font-black">
            <CloudRain aria-hidden="true" className="size-5 shrink-0 text-sky-700" />Séance annulée · {formatDate(date)}
          </h3>
          <p className="mt-1 text-sm">Motif : {cancellation.reason}</p>
          <p className="mt-1 text-xs text-sky-800">Exclue des statistiques de présence. Enregistrée par {cancellation.cancelledBy}.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" onClick={() => onPrepareCancellation(date)} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#25D366] px-4 text-sm font-bold text-white shadow-sm hover:brightness-105">
              <MessageCircle aria-hidden="true" className="size-4" />Préparer le message WhatsApp
            </button>
            <button type="button" onClick={() => void reinstateSession()} disabled={cancellationSaving} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-sky-300 bg-white px-4 text-sm font-bold text-sky-950 hover:bg-sky-100 disabled:opacity-50">
              <RotateCcw aria-hidden="true" className="size-4" />{cancellationSaving ? 'Rétablissement…' : 'Rétablir la séance'}
            </button>
          </div>
          {cancellationError && <p role="alert" className="mt-3 text-sm font-semibold text-rose-700">{cancellationError}</p>}
        </section>
      ) : players.length === 0 && !upcoming ? (
        <p role="status" className="rounded-xl bg-muted p-4 text-sm">Aucun joueur dans l’effectif.</p>
      ) : (
        <>
          {upcoming ? (
            <div role="status" className="rounded-2xl border border-border bg-card p-5 text-center shadow-sm">
              <CalendarClock aria-hidden="true" className="mx-auto size-8 text-muted-foreground" />
              <p className="mt-2 font-black text-foreground">Séance à venir</p>
              <p className="mt-1 text-sm text-muted-foreground">Les présences pourront être saisies à partir du {formatDate(trainingEntryOpeningDate(date))}.</p>
            </div>
          ) : (
            <>
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <p className="text-sm text-muted-foreground">
                {started ? 'Touche un joueur pour changer sa présence.' : 'Tout le monde est présent : touche seulement les absents.'}
              </p>
              {missing > 0 && (
                <button type="button" onClick={completeWithPresent} disabled={busy} className="min-h-10 rounded-xl border border-emerald-300 bg-emerald-50 px-3 text-xs font-bold text-emerald-900 hover:bg-emerald-100 disabled:opacity-50">
                  Mettre les autres présents
                </button>
              )}
            </div>

            <PlayerSearchInput value={query} onChange={setQuery} />
            {visiblePlayers.length === 0 && (
              <p role="status" className="rounded-xl bg-muted p-4 text-sm">Aucun joueur ne correspond à « {query} ».</p>
            )}

            <ul className="grid items-start gap-2 sm:grid-cols-2 2xl:grid-cols-3">
              {visiblePlayers.map((player) => {
                const status = statuses[player.number] ?? ''
                const isPresent = status === 'P'
                const isAbsent = Boolean(status) && !isPresent
                const StatusIcon = isPresent ? CircleCheck : isAbsent ? X : CircleHelp
                const label = isPresent ? 'Présent' : isAbsent ? 'Absent' : 'À renseigner'
                return (
                  <li key={player.number} className={`overflow-hidden rounded-xl border bg-card shadow-sm ${isPresent ? 'border-border' : isAbsent ? 'border-rose-400' : 'border-amber-400'}`}>
                    <button
                      type="button"
                      disabled={busy}
                      aria-label={`${player.firstName}, n°${player.number} : ${label}. Marquer ${isPresent ? 'absent' : 'présent'}`}
                      onClick={() => setStatus(player.number, isPresent ? 'AJ' : 'P')}
                      className="flex min-h-14 w-full items-center gap-3 px-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring disabled:opacity-60"
                    >
                      <span className="w-7 shrink-0 text-center text-sm font-black tabular-nums text-muted-foreground">{player.number}</span>
                      <span className="min-w-0 flex-1 break-words text-base font-bold text-foreground">{player.firstName}</span>
                      <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-black ${isPresent ? 'bg-emerald-100 text-emerald-900' : isAbsent ? 'bg-rose-100 text-rose-900' : 'bg-amber-100 text-amber-950'}`}>
                        <StatusIcon aria-hidden="true" className="size-4" />{label}
                      </span>
                    </button>
                    {isAbsent && (
                      <div role="group" aria-label={`Motif de l’absence de ${player.firstName}`} className="grid grid-cols-4 gap-1 px-2 pb-2">
                        {ABSENCE_STATUSES.map((option) => (
                          <button
                            key={option.value}
                            type="button"
                            disabled={busy}
                            aria-pressed={status === option.value}
                            onClick={() => setStatus(player.number, option.value)}
                            className={`min-h-10 rounded-lg border px-1 text-[11px] font-bold transition disabled:opacity-60 ${status === option.value ? 'border-[#14234e] bg-[#14234e] text-white' : 'border-border bg-background text-foreground hover:bg-muted'}`}
                          >
                            {ABSENCE_LABELS[option.value]}
                          </button>
                        ))}
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>

            {/* Fixé à l'écran : « sticky » ne marche pas dans le cadre de l'application, qui masque ce qui dépasse.
                La marge de droite laisse la place au bouton « Remonter en haut ». */}
            <footer className="ios-viewport-bottom fixed right-[4.5rem] bottom-[calc(5.5rem+env(safe-area-inset-bottom))] left-3 z-40 mx-auto grid max-w-md gap-2 rounded-2xl border border-accent/50 bg-white p-2 shadow-2xl dark:bg-[#14234e] sm:right-3 xl:bottom-6">
              {message && <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-900">{message}</p>}
              {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm font-semibold text-red-800">{error}</p>}
              <button type="button" onClick={() => void save()} disabled={!canSave} className="min-h-12 w-full rounded-xl bg-amber-300 px-4 font-black text-[#14234e] shadow transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-50">
                <Save aria-hidden="true" className="mr-2 inline size-4" />
                {saving
                  ? 'Enregistrement…'
                  : missing > 0
                    ? `${missing} à renseigner`
                    : started ? 'Mettre à jour' : 'Enregistrer les présences'}
              </button>
            </footer>
            </>
          )}

          {!showCancellationForm ? (
            <div className={`flex flex-wrap justify-center gap-x-4 ${upcoming ? '' : 'pb-24 xl:pb-20'}`}>
              <button type="button" onClick={() => setShowCancellationForm(true)} disabled={!date || busy} className="inline-flex min-h-11 items-center gap-1.5 text-xs font-bold text-muted-foreground underline-offset-4 hover:underline disabled:opacity-50">
                <CloudRain aria-hidden="true" className="size-4" />Annuler la séance
              </button>
              <button type="button" onClick={() => onPrepareCancellation(date)} disabled={!date || busy} className="inline-flex min-h-11 items-center gap-1.5 text-xs font-bold text-muted-foreground underline-offset-4 hover:underline disabled:opacity-50">
                <MessageCircle aria-hidden="true" className="size-4" />Message intempérie
              </button>
            </div>
          ) : (
            <div className={`grid gap-3 rounded-2xl border border-border bg-card p-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end ${upcoming ? '' : 'mb-24 xl:mb-20'}`}>
              <label className="grid gap-1 text-sm font-bold text-foreground">
                Motif de l’annulation
                <input
                  type="text"
                  maxLength={240}
                  value={cancellationReason}
                  onChange={(event) => setCancellationReason(event.target.value)}
                  className="h-11 rounded-xl border border-border bg-background px-3 font-normal"
                />
              </label>
              <div className="flex gap-2">
                <button type="button" onClick={() => setShowCancellationForm(false)} disabled={cancellationSaving} className="min-h-11 rounded-xl px-4 text-sm font-bold text-muted-foreground hover:bg-muted disabled:opacity-50">Retour</button>
                <button type="button" onClick={() => void cancelSession()} disabled={!date || !cancellationReason.trim() || busy} className="min-h-11 rounded-xl bg-sky-700 px-4 text-sm font-bold text-white hover:bg-sky-800 disabled:opacity-50">
                  {cancellationSaving ? 'Enregistrement…' : 'Confirmer l’annulation'}
                </button>
              </div>
              {cancellationError && <p role="alert" className="text-sm font-semibold text-rose-700">{cancellationError}</p>}
            </div>
          )}
        </>
      )}
    </section>
  )
}
