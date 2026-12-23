'use client'

import { useMemo, useState } from 'react'
import { Check, CloudRain, Pencil } from 'lucide-react'
import { PlayerSearchInput } from '@/components/player-search-input'
import { MATCH_SEASON_MONTHS } from '@/lib/match-season'
import type { PublicPlayer } from '@/lib/players'
import { formatDate } from '@/lib/team-planning-display'
import {
  TRAINING_ATTENDANCE_STATUSES,
  type TrainingAttendanceSession,
  type TrainingAttendanceStatus,
} from '@/lib/training-attendance-shared'
import { getTrainingHistory, HISTORY_GROUPS, type HistoryGroup, type TrainingDayState } from '@/lib/training-history'

const STATUS_COLORS: Record<TrainingAttendanceStatus, string> = {
  P: 'bg-emerald-700 text-white',
  AJ: 'bg-amber-300 text-amber-950',
  AI: 'bg-rose-700 text-white',
  B: 'bg-sky-700 text-white',
  E: 'bg-violet-700 text-white',
}
const CANCELLED_COLOR = 'bg-slate-300 text-slate-800'

/** Séances déjà saisies : on choisit les statuts à voir, un mois et un joueur. */
export function TrainingHistory({
  players,
  sessions,
  days,
  onEdit,
}: {
  players: PublicPlayer[]
  sessions: TrainingAttendanceSession[]
  days: Map<string, TrainingDayState>
  onEdit: (date: string) => void
}) {
  const [groups, setGroups] = useState<HistoryGroup[]>(['absent', 'injured', 'cancelled'])
  const [query, setQuery] = useState('')
  const [month, setMonth] = useState('')
  const history = useMemo(
    () => getTrainingHistory(sessions, players, days, { groups, query, month }),
    [sessions, players, days, groups, query, month],
  )

  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_14rem]">
        <PlayerSearchInput value={query} onChange={setQuery} />
        <select aria-label="Mois à afficher" value={month} onChange={(event) => setMonth(event.target.value)} className="h-12 rounded-xl border border-border bg-background px-3 text-base font-semibold text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <option value="">Toute la saison</option>
          {MATCH_SEASON_MONTHS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
        </select>
      </div>

      <div role="group" aria-label="Statuts à afficher" className="grid grid-cols-2 gap-2 sm:grid-cols-6">
        {HISTORY_GROUPS.map((group) => {
          const selected = groups.includes(group.id)
          return (
            <button
              key={group.id}
              type="button"
              aria-pressed={selected}
              onClick={() => setGroups((current) => selected ? current.filter((id) => id !== group.id) : [...current, group.id])}
              className={`${group.id === 'cancelled' ? 'col-span-2' : ''} flex min-h-11 items-center justify-between gap-2 rounded-xl border px-3 text-sm font-bold transition ${selected ? 'border-[#14234e] bg-[#14234e] text-white' : 'border-border bg-background text-foreground hover:bg-muted'}`}
            >
              <span className="flex items-center gap-1.5">{selected && <Check aria-hidden="true" className="size-4 text-amber-300" />}{group.label}</span>
              <span className="tabular-nums">{history.totals[group.id]}</span>
            </button>
          )
        })}
      </div>

      <ul aria-label="Légende des couleurs" className="flex flex-wrap gap-x-3 gap-y-1.5 px-1 text-xs font-semibold text-foreground">
        {TRAINING_ATTENDANCE_STATUSES.map((status) => (
          <li key={status.value} className="flex items-center gap-1.5">
            <span aria-hidden="true" className={`size-3.5 rounded-full ${STATUS_COLORS[status.value]}`} />{status.label}
          </li>
        ))}
        <li className="flex items-center gap-1.5">
          <span aria-hidden="true" className={`size-3.5 rounded-full ${CANCELLED_COLOR}`} />Séance annulée
        </li>
      </ul>

      {history.sessions.length === 0 ? (
        <p role="status" className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          {groups.length === 0 ? 'Choisis au moins un statut à afficher.' : 'Aucune séance ne correspond à ces choix.'}
        </p>
      ) : (
        <>
          <p role="status" className="px-1 text-xs text-muted-foreground">
            {history.sessions.length} séance{history.sessions.length > 1 ? 's' : ''}
          </p>
          <ul className="grid items-start gap-2 lg:grid-cols-2">
            {history.sessions.map((session) => (
              <li key={session.date} className="rounded-xl border border-border bg-background p-3 shadow-sm">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-sm font-black text-foreground first-letter:uppercase">{formatDate(session.date)}</h3>
                    <p className="text-xs text-muted-foreground">
                      {HISTORY_GROUPS.filter((group) => session.counts[group.id] > 0)
                        .map((group) => {
                          const count = session.counts[group.id]
                          const label = group.label.toLocaleLowerCase('fr-FR')
                          return `${count}\u00a0${count > 1 ? label : label.slice(0, -1)}`
                        })
                        .join(' · ')}
                    </p>
                  </div>
                  <button type="button" aria-label={`${session.cancelledReason ? 'Ouvrir la séance annulée' : 'Modifier les présences'} du ${formatDate(session.date)}`} onClick={() => onEdit(session.date)} className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg border border-border px-3 text-xs font-bold text-foreground hover:bg-muted">
                    {!session.cancelledReason && <Pencil aria-hidden="true" className="size-3.5" />}{session.cancelledReason ? 'Ouvrir' : 'Modifier'}
                  </button>
                </div>
                {session.cancelledReason ? (
                  <p className={`mt-2 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${CANCELLED_COLOR}`}>
                    <CloudRain aria-hidden="true" className="size-4" /><span className="sr-only">Séance annulée : </span>{session.cancelledReason}
                  </p>
                ) : (
                <ul className="mt-2 flex flex-wrap gap-1.5">
                  {session.players.map(({ player, status }) => (
                    <li key={player.number} className={`rounded-full px-3 py-1 text-xs font-bold ${STATUS_COLORS[status]}`}>
                      {player.firstName}
                      <span className="sr-only"> : {TRAINING_ATTENDANCE_STATUSES.find((item) => item.value === status)?.label}</span>
                    </li>
                  ))}
                </ul>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}
