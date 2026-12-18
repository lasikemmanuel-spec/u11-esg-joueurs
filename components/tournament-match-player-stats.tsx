'use client'

import { StatStepper } from '@/components/tournament-dialog-parts'
import type { TournamentMatchForm } from '@/components/use-tournament-match-form'
import { playerFullName } from '@/lib/tournament-display'

/** Liste des joueurs du match : a joué ou non, buts et passes. */
export function TournamentMatchPlayerStats({
  form,
  hasConvokedPlayers,
}: {
  form: TournamentMatchForm
  hasConvokedPlayers: boolean
}) {
  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-black">Buteurs & passeurs</p>
          <p className="text-[11px] text-muted-foreground">
            {form.totalAttributedGoals} / {Number(form.goalsFor) || 0} but(s) attribué(s)
          </p>
        </div>
        {hasConvokedPlayers && (
          <button
            type="button"
            onClick={() => form.setShowAllRoster((v) => !v)}
            className="text-xs font-bold text-blue-700 underline dark:text-blue-300"
          >
            {form.showAllRoster ? 'Voir seulement les convoqués' : 'Afficher tout l’effectif'}
          </button>
        )}
      </div>

      <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-background">
        {form.visiblePlayerNumbers.map((number) => {
          const stat = form.getPlayerStats(number)
          const name = playerFullName(form.playerMap.get(number), number)
          return (
            <div key={number} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs">
              <label className="flex min-w-36 flex-1 cursor-pointer items-center gap-2 font-bold">
                <input
                  type="checkbox"
                  checked={stat.played}
                  onChange={() => form.togglePlayed(number)}
                  className="size-4 accent-[#1e3a8a]"
                />
                <span className="truncate">{name}</span>
              </label>
              <div className="flex items-center gap-3">
                <StatStepper
                  label="Buts"
                  value={stat.goals}
                  playerName={name}
                  removeLabel="Retirer un but"
                  addLabel="Ajouter un but"
                  addClassName="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                  onChange={(delta) => form.adjustPlayerStat(number, 'goals', delta)}
                />
                <StatStepper
                  label="Passes"
                  value={stat.assists}
                  playerName={name}
                  removeLabel="Retirer une passe"
                  addLabel="Ajouter une passe"
                  addClassName="bg-sky-500/15 text-sky-700 dark:text-sky-300"
                  onChange={(delta) => form.adjustPlayerStat(number, 'assists', delta)}
                />
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
