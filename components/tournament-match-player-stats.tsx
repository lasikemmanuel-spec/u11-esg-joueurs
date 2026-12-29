'use client'

import { LiveMatchTimeField } from '@/components/live-match-time-field'
import { StatStepper } from '@/components/tournament-dialog-parts'
import type { TournamentMatchForm } from '@/components/use-tournament-match-form'
import { playerFullName } from '@/lib/tournament-display'

/** Composition du match (a joué, titulaire ou remplaçant) et, si le résultat est saisi, buts et passes. */
export function TournamentMatchPlayerStats({
  form,
  hasConvokedPlayers,
  showStats,
}: {
  form: TournamentMatchForm
  hasConvokedPlayers: boolean
  showStats: boolean
}) {
  const substituteCount = form.starterCount > 0 ? form.playedCount - form.starterCount : 0

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-black">{showStats ? 'Composition, buteurs & passeurs' : 'Composition'}</p>
          <p className="text-[11px] text-muted-foreground">
            Titulaires : <strong className="text-foreground">{form.starterCount}</strong> / {form.playersOnPitch}
            {' · '}Remplaçants : <strong className="text-foreground">{substituteCount}</strong>
            {showStats && <> · {form.totalAttributedGoals} / {Number(form.goalsFor) || 0} but(s) attribué(s)</>}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {form.hasPreviousLineup && (
            <button
              type="button"
              onClick={form.applyPreviousLineup}
              className="rounded-lg border border-sky-600/30 bg-sky-500/10 px-2.5 py-1 text-xs font-black text-sky-800 hover:bg-sky-500/20 dark:text-sky-200"
            >
              Reprendre la compo précédente
            </button>
          )}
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
      </div>
      {form.isLineupLocked ? (
        <p className="mb-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-900 dark:text-emerald-200">
          Le direct de ce match est lancé : titulaires et remplaçants se modifient depuis le direct.
        </p>
      ) : (
        <p className="mb-2 text-[11px] text-muted-foreground">
          Coche les joueurs qui ont joué, puis désigne les titulaires : les autres joueurs cochés sont remplaçants.
        </p>
      )}

      <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-background">
        {form.visiblePlayerNumbers.map((number) => {
          const stat = form.getPlayerStats(number)
          const name = playerFullName(form.playerMap.get(number), number)
          const isStarter = stat.played && stat.starter
          // Tant qu'aucun titulaire n'est choisi, la composition n'est pas renseignée : pas de remplaçant.
          const isSubstitute = stat.played && !stat.starter && form.starterCount > 0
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
              <div className="flex flex-wrap items-center gap-3">
                {stat.played && form.isLineupLocked && (isStarter || isSubstitute) && (
                  <span
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-black ${
                      isStarter
                        ? 'border-emerald-500 bg-emerald-500/15 text-emerald-900 dark:text-emerald-200'
                        : 'border-amber-400/50 bg-amber-400/10 text-amber-900 dark:text-amber-200'
                    }`}
                  >
                    {isStarter ? 'Titulaire' : 'Remplaçant'}
                  </span>
                )}
                {stat.played && !form.isLineupLocked && (
                  <button
                    type="button"
                    aria-pressed={isStarter}
                    aria-label={`${name} titulaire`}
                    onClick={() => form.toggleStarter(number)}
                    className={`min-h-8 min-w-24 rounded-lg border px-2.5 text-[11px] font-black transition ${
                      isStarter
                        ? 'border-emerald-500 bg-emerald-500/15 text-emerald-900 dark:text-emerald-200'
                        : isSubstitute
                          ? 'border-amber-400/50 bg-amber-400/10 text-amber-900 dark:text-amber-200'
                          : 'border-border bg-background text-muted-foreground hover:bg-muted'
                    }`}
                  >
                    {isStarter ? 'Titulaire' : isSubstitute ? 'Remplaçant' : '+ Titulaire'}
                  </button>
                )}
                {stat.played && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[10px] font-bold text-muted-foreground">Temps</span>
                    <LiveMatchTimeField
                      label={`Temps joué par ${name}`}
                      value={stat.seconds ?? stat.minutes * 60}
                      disabled={false}
                      inputClassName="border-border bg-background text-foreground"
                      onChange={(seconds) => form.setPlayerTime(number, seconds)}
                    />
                    <button
                      type="button"
                      onClick={() => form.setPlayerTime(number, form.plannedSeconds)}
                      className="min-h-11 rounded-lg border border-border bg-muted px-2 text-[11px] font-black"
                    >
                      Match complet
                    </button>
                  </div>
                )}
                {showStats && (
                  <>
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
                  </>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
