'use client'

import type { MatchSheetEntry } from '@/lib/match-results'
import { buildSeasonPlayingTime, type PlayingTimeStatus } from '@/lib/playing-time'
import type { PublicPlayer } from '@/lib/players'

const STATUS: Record<PlayingTimeStatus, { label: string; badge: string; bar: string }> = {
  under: { label: 'À faire jouer', badge: 'border-amber-500/50 bg-amber-500/10', bar: 'bg-amber-500' },
  fair: { label: 'Équitable', badge: 'border-emerald-500/50 bg-emerald-500/10', bar: 'bg-emerald-500' },
  over: { label: 'Au-dessus', badge: 'border-sky-500/50 bg-sky-500/10', bar: 'bg-sky-500' },
}

/** Rubrique « Temps de jeu » : part équitable de chaque joueur sur les matchs de la saison. */
export function SeasonPlayingTime({
  entries,
  rosterPlayers,
  onOpenPlayer,
}: {
  entries: MatchSheetEntry[]
  rosterPlayers: PublicPlayer[]
  onOpenPlayer: (playerNumber: number) => void
}) {
  const { countedMatches, players } = buildSeasonPlayingTime(entries)
  const names = new Map(rosterPlayers.map((player) => [player.number, player.firstName]))

  if (players.length === 0) {
    return <p className="rounded-xl border border-border p-4 text-sm text-muted-foreground">Aucune minute de jeu n’est encore notée sur les feuilles de match.</p>
  }

  return (
    <section aria-labelledby="season-playing-time-title" className="flex flex-col gap-3">
      <div>
        <h2 id="season-playing-time-title" className="text-lg font-black">Temps de jeu équitable</h2>
        <p className="text-sm text-muted-foreground">
          {countedMatches} match{countedMatches > 1 ? 's' : ''} avec minutes notées, hors matchs saisis dans un tournoi.
          La part équitable partage le temps de chaque match entre ses joueurs.
        </p>
      </div>
      <ul className="flex flex-col gap-2">
        {players.map((player) => (
          <li key={player.number}>
            <button
              type="button"
              onClick={() => onOpenPlayer(player.number)}
              className="w-full rounded-xl border border-border bg-card p-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d4af37]"
            >
              <span className="flex items-center justify-between gap-2">
                <span className="min-w-0 truncate font-bold">{names.get(player.number) ?? `N°${player.number}`}</span>
                <span className={`shrink-0 rounded-full border px-2 py-0.5 text-xs font-semibold ${STATUS[player.status].badge}`}>
                  {STATUS[player.status].label} · {Math.round(player.ratio * 100)} %
                </span>
              </span>
              <span aria-hidden="true" className="mt-2 block h-1.5 overflow-hidden rounded-full bg-muted">
                <span className={`block h-full ${STATUS[player.status].bar}`} style={{ width: `${Math.min(100, player.ratio * 100)}%` }} />
              </span>
              <span className="mt-1.5 block text-xs text-muted-foreground">
                {Math.round(player.minutes)} min jouées pour une part de {Math.round(player.fairMinutes)} min · {player.matches} match{player.matches > 1 ? 's' : ''}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
