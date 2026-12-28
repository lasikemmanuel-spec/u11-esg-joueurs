import { formatPlayingTime } from '@/lib/live-match-shared'
import type { TournamentPlayerTotal } from '@/lib/tournaments-shared'

function differenceClassName(difference: number) {
  if (difference < -1) return 'text-amber-700 dark:text-amber-300'
  if (difference > 1) return 'text-sky-700 dark:text-sky-300'
  return 'text-emerald-700 dark:text-emerald-300'
}

/** Minutes, buts et passes cumulés sur le tournoi, avec l'écart au temps de jeu équitable. */
export function TournamentPlayerTotals({
  totals,
  playerName,
}: {
  totals: TournamentPlayerTotal[]
  playerName: (number: number) => string
}) {
  return (
    <div>
      <h4 className="mb-2 text-sm font-black">Temps de jeu & stats cumulées</h4>
      {totals.length === 0 ? (
        <p className="rounded-lg bg-muted/40 p-3 text-xs text-muted-foreground">Les statistiques apparaîtront après les matchs.</p>
      ) : (
        <div className="overflow-hidden rounded-xl border border-border">
          <div className="grid grid-cols-[minmax(0,1fr)_auto_auto_auto] gap-2 bg-muted/50 px-3 py-2 text-[9px] font-black uppercase text-muted-foreground">
            <span>Joueur</span>
            <span>Min</span>
            <span>B</span>
            <span>P</span>
          </div>
          <div className="divide-y divide-border">
            {totals.map((player) => {
              const hasTarget = player.targetMinutes > 0
              const difference = player.minutes - player.targetMinutes
              const name = playerName(player.number)
              return (
                <div key={player.number} className="grid grid-cols-[minmax(0,1fr)_auto_auto_auto] items-center gap-2 px-3 py-2 text-xs">
                  <span className="min-w-0 truncate font-bold" title={name}>
                    {name}
                    {hasTarget && (
                      <small className={`ml-1.5 font-bold ${differenceClassName(difference)}`}>
                        {Math.round(difference * 60) > 0 ? '+' : Math.round(difference * 60) < 0 ? '−' : ''}
                        {formatPlayingTime(Math.abs(difference) * 60)}
                      </small>
                    )}
                  </span>
                  <span className="font-mono font-black tabular-nums">
                    {formatPlayingTime(player.minutes * 60)}
                    {hasTarget && (
                      <small className="ml-1 text-muted-foreground">/{formatPlayingTime(player.targetMinutes * 60)}</small>
                    )}
                  </span>
                  <span className="w-4 text-center font-bold tabular-nums">{player.goals}</span>
                  <span className="w-4 text-center font-bold tabular-nums">{player.assists}</span>
                </div>
              )
            })}
          </div>
          <p className="border-t border-border bg-muted/30 px-3 py-2 text-[10px] text-muted-foreground">
            B = Buts · P = Passes · Min = temps joué en direct (min:s)
          </p>
        </div>
      )}
    </div>
  )
}
