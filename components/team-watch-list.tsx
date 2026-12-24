'use client'

import { ChevronRight } from 'lucide-react'
import type { MatchSheetEntry } from '@/lib/match-results'
import { buildSeasonPlayingTime, MIN_AVERAGE_MINUTES } from '@/lib/playing-time'
import type { PublicPlayer } from '@/lib/players'
import { getMonthlyAttendance } from '@/lib/season-stats'
import { getPlayersWithRepeatedTrainingAbsences } from '@/lib/training-attendance-metrics'
import type { TrainingAttendanceSession } from '@/lib/training-attendance-shared'

/** Les joueurs à suivre avant le prochain match, puis la présence à l'entraînement mois par mois. */
export function TeamWatchList({ entries, rosterPlayers, trainingAttendance, teamTrainingRate, onOpenPlayer }: {
  entries: MatchSheetEntry[]
  rosterPlayers: PublicPlayer[]
  trainingAttendance: TrainingAttendanceSession[]
  teamTrainingRate: number | null
  onOpenPlayer: (playerNumber: number) => void
}) {
  const names = new Map(rosterPlayers.map((player) => [player.number, player.firstName]))
  const alerts = [
    ...buildSeasonPlayingTime(entries).players
      .filter((player) => player.status === 'under' && names.has(player.number))
      .map((player) => ({
        key: `time-${player.number}`,
        number: player.number,
        why: `À faire jouer : ${Math.floor(player.average)} min en moyenne`,
        color: 'bg-amber-700',
      })),
    ...getPlayersWithRepeatedTrainingAbsences(trainingAttendance, rosterPlayers).map(({ player, absenceCount, sessionCount }) => ({
      key: `absence-${player.number}`,
      number: player.number,
      why: `Absences répétées : ${absenceCount} sur ${sessionCount} séances`,
      color: 'bg-[#14214f]',
    })),
  ]
  const now = new Date()
  now.setMinutes(now.getMinutes() - now.getTimezoneOffset())
  const months = getMonthlyAttendance(trainingAttendance, rosterPlayers.map((player) => player.number), now.toISOString().slice(0, 10))

  return (
    <>
      <section aria-labelledby="watch-title">
        <h2 id="watch-title" className="mb-2 text-lg font-black">À regarder avant samedi</h2>
        {alerts.length === 0 ? (
          <p className="rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">
            Rien à signaler : chacun joue au moins {MIN_AVERAGE_MINUTES} min en moyenne et aucune absence ne se répète.
          </p>
        ) : (
          <ul className="divide-y divide-border rounded-2xl border border-border bg-card px-3">
            {alerts.map((alert) => (
              <li key={alert.key}>
                <button
                  type="button"
                  onClick={() => onOpenPlayer(alert.number)}
                  className="flex min-h-16 w-full items-center gap-3 py-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d4af37]"
                >
                  <span className={`grid size-10 shrink-0 place-items-center rounded-full text-base font-black text-white ${alert.color}`}>{alert.number}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-bold">{names.get(alert.number)}</span>
                    <span className="block text-sm text-muted-foreground">{alert.why}</span>
                  </span>
                  <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {months.length > 0 && (
        <section aria-labelledby="attendance-title">
          <h2 id="attendance-title" className="text-lg font-black">Présence à l’entraînement</h2>
          {teamTrainingRate !== null && <p className="text-sm text-muted-foreground">{teamTrainingRate} % sur la saison</p>}
          <ul className="mt-2 flex items-end gap-2 overflow-x-auto rounded-2xl border border-border bg-card p-4">
            {months.map(({ month, rate }) => (
              <li key={month} className="min-w-11 flex-1 text-center text-xs">
                <span className="block font-bold">{rate} %</span>
                <span className="my-1.5 flex h-24 items-end justify-center">
                  <span className="w-6 rounded-t bg-[#34489a] dark:bg-[#8ea2ee]" style={{ height: `${rate}%` }} />
                </span>
                <span className="text-muted-foreground">{new Date(`${month}-15T12:00:00`).toLocaleDateString('fr-FR', { month: 'short' })}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  )
}
