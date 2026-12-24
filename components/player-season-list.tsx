'use client'

import { useState } from 'react'
import { Search } from 'lucide-react'
import type { MatchSheetEntry } from '@/lib/match-results'
import { buildSeasonPlayingTime, MIN_AVERAGE_MINUTES, type SeasonPlayingTime } from '@/lib/playing-time'
import type { PublicPlayer } from '@/lib/players'
import type { PlayerStats } from '@/lib/stats-shared'

type Metric = 'time' | 'goals' | 'assists' | 'training' | 'matches'

const METRICS: { key: Metric; label: string }[] = [
  { key: 'time', label: 'Temps de jeu' },
  { key: 'goals', label: 'Buts' },
  { key: 'assists', label: 'Passes' },
  { key: 'training', label: 'Entraînement' },
  { key: 'matches', label: 'Matchs' },
]

type Row = { stats: PlayerStats; name: string; time?: SeasonPlayingTime }

function valueOf({ stats, time }: Row, metric: Metric): number | null {
  if (metric === 'time') return time?.average ?? null
  if (metric === 'goals') return stats.goals
  if (metric === 'assists') return stats.assists
  if (metric === 'training') return stats.trainingRate
  if (stats.matchesWithMinutes !== undefined) return stats.matchesWithMinutes
  return stats.starts === null && stats.subs === null ? null : (stats.starts ?? 0) + (stats.subs ?? 0)
}

function label(value: number | null, metric: Metric) {
  if (value === null) return '—'
  if (metric === 'time') return `${Math.floor(value)} min`
  return metric === 'training' ? `${value} %` : String(value)
}

const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('fr-FR')

/** Tout l'effectif sur une seule liste, triée selon la mesure choisie. */
export function PlayerSeasonList({ players, rosterPlayers, entries, onOpenPlayer }: {
  players: PlayerStats[]
  rosterPlayers: PublicPlayer[]
  entries: MatchSheetEntry[]
  onOpenPlayer: (playerNumber: number) => void
}) {
  const [metric, setMetric] = useState<Metric>('time')
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState<number | null>(null)
  const names = new Map(rosterPlayers.map((player) => [player.number, player.firstName]))
  const times = new Map(buildSeasonPlayingTime(entries).players.map((player) => [player.number, player]))
  const all: Row[] = players.map((stats) => ({ stats, name: names.get(stats.number) ?? stats.name, time: times.get(stats.number) }))
  // Temps de jeu : les moins servis d'abord. Ailleurs : les meilleurs d'abord. Sans donnée : à la fin.
  const direction = metric === 'time' ? 1 : -1
  const rows = all
    .filter((row) => normalize(`${row.name} ${row.stats.number}`).includes(normalize(query.trim())))
    .sort((a, b) => {
      const left = valueOf(a, metric)
      const right = valueOf(b, metric)
      if (left === null || right === null) return Number(left === null) - Number(right === null)
      return (left - right) * direction || a.name.localeCompare(b.name, 'fr')
    })
  // L'échelle du temps de jeu laisse le repère des 25 minutes au milieu tant que personne ne dépasse 50.
  const max = Math.max(metric === 'time' ? MIN_AVERAGE_MINUTES * 2 : metric === 'training' ? 100 : 1, ...all.map((row) => valueOf(row, metric) ?? 0))
  const underCount = all.filter((row) => row.time?.status === 'under').length

  return (
    <section aria-label="Joueurs" className="flex flex-col gap-3">
      <label className="relative block">
        <span className="sr-only">Rechercher un joueur par prénom ou numéro</span>
        <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Prénom ou numéro"
          autoComplete="off"
          className="min-h-11 w-full rounded-lg border border-input bg-background py-2 pl-10 pr-3 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
      </label>
      <div role="group" aria-label="Classer par" className="flex flex-wrap gap-1.5">
        {METRICS.map((option) => (
          <button
            key={option.key}
            type="button"
            aria-pressed={metric === option.key}
            onClick={() => setMetric(option.key)}
            className={`min-h-11 flex-auto rounded-full border px-3 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d4af37] ${
              metric === option.key ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card'
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>
      {metric === 'time' && (
        <p className="text-sm text-muted-foreground">
          Moyenne par match, d’après les minutes notées sur les feuilles de match. Objectif : au moins {MIN_AVERAGE_MINUTES} min (le trait).{' '}
          {underCount === 0 ? 'Personne n’est en dessous.' : `${underCount} joueur${underCount > 1 ? 's' : ''} en dessous, en orange.`}
        </p>
      )}
      {rows.length === 0 ? (
        <p role="status" className="rounded-xl border border-dashed border-border p-4 text-center text-sm text-muted-foreground">Aucun joueur trouvé.</p>
      ) : (
        <ul className="divide-y divide-border rounded-2xl border border-border bg-card px-3">
          {rows.map((row) => {
            const { stats, name, time } = row
            const value = valueOf(row, metric)
            const under = metric === 'time' && time?.status === 'under'
            const isOpen = open === stats.number
            return (
              <li key={stats.number}>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpen(isOpen ? null : stats.number)}
                  className="block min-h-16 w-full py-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d4af37]"
                >
                  <span className="flex items-baseline gap-2">
                    <span className="w-7 shrink-0 text-lg font-black tabular-nums">{stats.number}</span>
                    <span className="min-w-0 flex-1 truncate font-bold">{name}</span>
                    <span className={`font-bold tabular-nums ${under ? 'text-amber-700 dark:text-amber-300' : ''}`}>
                      {label(value, metric)}{under && <span className="sr-only">, sous l’objectif</span>}
                    </span>
                  </span>
                  <span aria-hidden="true" className="relative ml-9 mt-2 block h-2.5 rounded-full bg-muted">
                    <span
                      className={`absolute inset-y-0 left-0 rounded-full ${under ? 'bg-amber-600' : 'bg-[#34489a] dark:bg-[#8ea2ee]'}`}
                      style={{ width: `${((value ?? 0) / max) * 100}%` }}
                    />
                    {metric === 'time' && (
                      <span className="absolute -inset-y-1 w-0.5 bg-foreground" style={{ left: `${(MIN_AVERAGE_MINUTES / max) * 100}%` }} />
                    )}
                  </span>
                </button>
                {isOpen && (
                  <div className="mb-3 rounded-xl bg-[#14214f] p-3 text-white">
                    <dl className="grid grid-cols-3 gap-3">
                      {[
                        ['min par match', time ? Math.floor(time.average) : '—'],
                        ['minutes jouées', stats.minutes ?? '—'],
                        ['matchs', label(valueOf(row, 'matches'), 'matches')],
                        ['buts', stats.goals ?? '—'],
                        ['passes', stats.assists ?? '—'],
                        ['entraînement', label(stats.trainingRate, 'training')],
                      ].map(([term, figure]) => (
                        <div key={term} className="flex flex-col-reverse">
                          <dt className="text-xs text-[#c3cbea]">{term}</dt>
                          <dd className="text-2xl font-black leading-tight tabular-nums text-[#f2c744]">{figure}</dd>
                        </div>
                      ))}
                    </dl>
                    <button
                      type="button"
                      onClick={() => onOpenPlayer(stats.number)}
                      className="mt-3 min-h-11 w-full rounded-lg bg-[#f2c744] text-sm font-bold text-[#14214f] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                    >
                      Voir la fiche de {name}
                    </button>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
