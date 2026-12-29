import type { TournamentPlayerTotal } from '@/lib/tournaments-shared'

const COLUMNS = 'grid grid-cols-[minmax(0,1fr)_3.5rem_2.5rem_2.75rem] items-center gap-2 px-3'

/** Minutes, buts et passes cumulés sur le tournoi ; seuls les joueurs en retard de temps de jeu sont signalés. */
export function TournamentPlayerTotals({
  totals,
  playerName,
}: {
  totals: TournamentPlayerTotal[]
  playerName: (number: number) => string
}) {
  if (totals.length === 0) {
    return <p className="rounded-lg bg-muted/40 p-3 text-xs text-muted-foreground">Les statistiques apparaîtront après les matchs.</p>
  }

  return (
    <div className="overflow-hidden rounded-xl border border-border">
      <div className={`${COLUMNS} bg-muted/50 py-2 text-[9px] font-black uppercase text-muted-foreground`}>
        <span>Joueur</span>
        <span className="text-right">Temps</span>
        <span className="text-center">Buts</span>
        <span className="text-center">Passes</span>
      </div>
      <div className="divide-y divide-border">
        {totals.map((player) => {
          const missing = player.targetMinutes > 0 ? Math.round(player.targetMinutes - player.minutes) : 0
          const name = playerName(player.number)
          return (
            <div key={player.number} className={`${COLUMNS} py-2 text-xs`}>
              <span className="min-w-0">
                <span className="block truncate font-bold" title={name}>{name}</span>
                {missing >= 2 && (
                  <small className="block font-bold text-amber-700 dark:text-amber-300">À faire jouer : {missing} min</small>
                )}
              </span>
              <span className="text-right font-black tabular-nums">{Math.round(player.minutes)} min</span>
              <span className="text-center font-bold tabular-nums">{player.goals || '–'}</span>
              <span className="text-center font-bold tabular-nums">{player.assists || '–'}</span>
            </div>
          )
        })}
      </div>
    </div>
  )
}
