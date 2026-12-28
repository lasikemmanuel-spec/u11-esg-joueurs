'use client'

import type { ReactNode } from 'react'
import { Timer } from 'lucide-react'
import type { PublicPlayer } from '@/lib/players'
import { formatPlayingTime, type LiveMatchSummary } from '@/lib/live-match-shared'
import type { TournamentLiveContext } from '@/lib/tournaments-shared'

/** Jauge d'équité : temps de jeu de chaque joueur comparé à sa part équitable. */
export function LiveMatchPlayingTime({
  summary,
  players,
  onPitch,
  tournamentContext,
  maximumMatchMinute,
  playersOnPitch,
  elapsedSeconds,
  children,
}: {
  summary: LiveMatchSummary
  players: PublicPlayer[]
  onPitch: Set<number>
  tournamentContext: TournamentLiveContext | null
  maximumMatchMinute: number
  playersOnPitch: 5 | 8 | undefined
  elapsedSeconds: number
  children?: ReactNode
}) {
  return (
    <div className="mt-3 rounded-xl border border-white/10 bg-black/20 p-2.5 text-left">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-1 text-[11px] font-bold text-white/70">
        <span className="flex items-center gap-1.5">
          <Timer aria-hidden="true" className="size-3.5 text-amber-300" />
          {tournamentContext ? `Tournoi · match ${tournamentContext.matchNumber}` : 'Temps de jeu en direct'}
        </span>
        <span className="text-[10px] text-white/50">
          {tournamentContext
            ? `${tournamentContext.name} · objectif cumulé ~${formatPlayingTime(60 * (summary.players.reduce((sum, item) => sum + (tournamentContext.previousPlayerTotals.find((total) => total.number === item.number)?.targetMinutes ?? 0), 0) / summary.players.length + summary.elapsedSeconds / 60 * tournamentContext.playersOnPitch / summary.players.length))} / joueur`
            : `Objectif équité : ~${Math.round((maximumMatchMinute * (playersOnPitch ?? 8)) / summary.players.length)} min / joueur`}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 md:grid-cols-4">
        {summary.players.map((item) => {
          const isOnPitch = onPitch.has(item.number)
          const player = players.find((p) => p.number === item.number)
          const displayName = player ? player.firstName : `N°${item.number}`
          const previous = tournamentContext?.previousPlayerTotals.find((total) => total.number === item.number)
          const actualMinutes = (item.seconds === undefined ? item.minutes : item.seconds / 60) + (previous?.minutes ?? 0)
          const targetShareMinutes = tournamentContext
            ? (previous?.targetMinutes ?? 0) + (summary.elapsedSeconds / 60 * tournamentContext.playersOnPitch) / summary.players.length
            : (maximumMatchMinute * (playersOnPitch ?? 8)) / summary.players.length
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
                <span className="truncate font-semibold text-white/90" title={player ? player.firstName : undefined}>
                  {displayName}
                </span>
              </div>
              <span className="shrink-0 font-mono font-black tabular-nums">
                {formatPlayingTime(actualMinutes * 60)}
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
        <span>Temps écoulé : {formatPlayingTime(elapsedSeconds)}</span>
      </div>
          {children}
    </div>
  )
}
