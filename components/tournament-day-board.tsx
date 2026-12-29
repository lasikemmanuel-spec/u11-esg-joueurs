'use client'

import { useState } from 'react'
import { ChevronDown, Plus } from 'lucide-react'
import { TournamentMatchCard } from '@/components/tournament-match-card'
import { TournamentShareSummary } from '@/components/tournament-share-summary'
import {
  buildTournamentSummaryMessage,
  findNextMatch,
  formatMatchDuration,
  formatMinutes,
  getMatchState,
  hasPlayingTime,
  proposeLineup,
  sortByPlayingTime,
  type TournamentMatchState,
} from '@/lib/tournament-day'
import {
  displayShortDate,
  formatMatchScore,
  groupMatchesByDay,
  isLineupReady,
  todayKey,
  type TournamentItem,
} from '@/lib/tournament-display'
import { requiredSquad, type TournamentMatchProgress } from '@/lib/tournaments-shared'

const STATES: Record<TournamentMatchState, { label: string; text: string; border: string }> = {
  live: { label: 'En direct', text: 'text-emerald-300', border: 'border-emerald-400' },
  toValidate: { label: 'À valider', text: 'text-amber-300', border: 'border-amber-300' },
  missingTime: { label: 'Temps de jeu manquant', text: 'text-red-300', border: 'border-red-400' },
  done: { label: 'Terminé', text: 'text-emerald-300', border: 'border-[#26356b]' },
  upcoming: { label: 'À jouer', text: 'text-indigo-300', border: 'border-[#26356b]' },
}

export type TournamentDayBoardProps = {
  tournament: TournamentItem
  saving: boolean
  playerName: (number: number) => string
  onEditConvocations: () => void
  onAddMatch: (date: string) => void
  onEditMatch: (match: TournamentMatchProgress) => void
  onEditLineup: (match: TournamentMatchProgress) => void
  onOpenLive: (match: TournamentMatchProgress) => void
  onLaunchWithLineup: (match: TournamentMatchProgress, starters: number[], substitutes: number[]) => Promise<void>
  onRemoveMatch: (match: TournamentMatchProgress) => void
}

/** Résultat d'un match terminé : libellé et couleurs de la ligne, pour le repérer d'un coup d'œil. */
function outcomeStyle(resultLabel: string) {
  if (resultLabel.startsWith('Victoire')) return { label: 'Victoire', text: 'text-emerald-300', border: 'border-emerald-400/70', score: 'bg-emerald-400 text-emerald-950' }
  if (resultLabel.startsWith('Défaite')) return { label: 'Défaite', text: 'text-red-300', border: 'border-red-400/70', score: 'bg-red-400 text-red-950' }
  if (resultLabel === 'Nul') return { label: 'Nul', text: 'text-slate-300', border: 'border-slate-400/60', score: 'bg-slate-300 text-slate-900' }
  return null
}

function NextMatch({
  tournament,
  match,
  saving,
  playerName,
  onEditConvocations,
  onEditLineup,
  onOpenLive,
  onLaunchWithLineup,
}: TournamentDayBoardProps & { match: TournamentMatchProgress }) {
  const [error, setError] = useState('')
  const started = match.isLiveInProgress || match.isLiveAwaitingValidation
  const ready = isLineupReady(match, requiredSquad(tournament))
  const proposal = started || ready ? null : proposeLineup(tournament)
  const starters = proposal?.starters ?? match.starters
  const needsConvocations = !started && !ready && tournament.convokedPlayers.length === 0

  const launch = async () => {
    setError('')
    if (needsConvocations) return onEditConvocations()
    if (!proposal) return started || ready ? onOpenLive(match) : onEditLineup(match)
    try {
      await onLaunchWithLineup(match, proposal.starters, proposal.substitutes)
    } catch (launchError) {
      setError(launchError instanceof Error ? launchError.message : 'Impossible d’enregistrer la composition.')
    }
  }

  const label = match.isLiveAwaitingValidation ? 'Valider le match'
    : match.isLiveInProgress ? 'Reprendre le direct'
      : needsConvocations ? 'Convoquer les joueurs'
        : !proposal && !ready ? 'Choisir la compo'
          : 'Lancer le match'

  return (
    <div className="animate-in fade-in zoom-in-95 space-y-3 rounded-3xl border border-[#3b5bb5] bg-gradient-to-br from-[#1e3a8a] to-[#172554] p-4 duration-300 motion-reduce:animate-none">
      <div className="flex justify-between gap-2 text-sm font-bold text-indigo-200">
        <span>
          {started ? 'Match en cours' : 'Prochain match'} · n° {match.matchNumber}
          {match.kickoffTime ? ` · ${match.kickoffTime}` : ''}
        </span>
        <span>{formatMatchDuration(match)}</span>
      </div>
      <p className="font-condensed text-3xl font-extrabold uppercase leading-none">ESG{tournament.team === 'both' ? ` ${match.team === 'E1' ? '1' : '2'}` : ''} – {match.opponent || 'Adversaire'}</p>
      {!started && starters.length > 0 && (
        <p className="text-sm font-semibold text-indigo-200">
          {proposal ? 'Composition proposée, les moins utilisés commencent : ' : 'Titulaires : '}
          <strong className="text-white">{starters.map(playerName).join(', ')}</strong>
        </p>
      )}
      <button
        type="button"
        disabled={saving}
        onClick={() => void launch()}
        className="font-condensed min-h-15 w-full rounded-2xl bg-amber-300 text-2xl font-extrabold uppercase text-[#1c1400] transition active:scale-[0.98] disabled:opacity-60"
      >
        {label}
      </button>
      {!started && !needsConvocations && (proposal || ready) && (
        <button type="button" disabled={saving} onClick={() => onEditLineup(match)} className="min-h-9 w-full text-sm font-bold text-indigo-200 underline">
          Modifier la compo
        </button>
      )}
      {error && <p role="alert" className="rounded-xl bg-red-950/60 px-3 py-2 text-sm font-bold text-red-200">{error}</p>}
    </div>
  )
}

function MatchRow({ match, index, ...props }: TournamentDayBoardProps & { match: TournamentMatchProgress; index: number }) {
  const [open, setOpen] = useState(false)
  const state = getMatchState(match)
  const outcome = state === 'done' ? outcomeStyle(match.resultLabel) : null
  const style = outcome ?? STATES[state]
  const played = match.goalsFor !== null

  return (
    <li
      className="animate-in fade-in slide-in-from-bottom-2 fill-mode-both duration-300 motion-reduce:animate-none"
      style={{ animationDelay: `${Math.min(index, 8) * 50}ms` }}
    >
      <div className={`flex items-center gap-2 rounded-2xl border bg-[#121d45] py-1 pl-3 pr-2 ${style.border}`}>
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-12 min-w-0 flex-1 items-center gap-2 text-left">
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[15px] font-bold">{match.matchNumber} · {props.tournament.team === 'both' ? `${match.team} · ` : ''}{match.opponent || 'Adversaire'}</span>
            <span className={`block text-[13px] font-bold ${style.text}`}>
              {state === 'live' && <span aria-hidden="true" className="mr-1.5 inline-block size-2 animate-pulse rounded-full bg-emerald-400 motion-reduce:animate-none" />}
              {style.label}
              {state === 'upcoming' && match.kickoffTime ? <span className="text-white"> · {match.kickoffTime}</span> : null}
              {match.stage ? <span className="font-semibold text-indigo-300"> · {match.stage}</span> : null}
            </span>
          </span>
          {(played || state === 'live') && (
            <span key={formatMatchScore(match)} className={`font-condensed animate-in zoom-in-50 shrink-0 text-2xl font-extrabold tabular-nums motion-reduce:animate-none ${outcome ? `rounded-lg px-2 ${outcome.score}` : ''}`}>
              {formatMatchScore(match)}
            </span>
          )}
          <ChevronDown aria-hidden="true" className={`size-4 shrink-0 text-indigo-300 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
        {state === 'missingTime' && (
          <button
            type="button"
            disabled={props.saving}
            onClick={() => props.onEditMatch(match)}
            className="min-h-11 shrink-0 rounded-xl bg-red-300 px-3 text-[13px] font-black text-red-950"
          >
            Compléter
          </button>
        )}
      </div>
      {/* Toujours présente, pour que l'ouverture et la fermeture soient animées. */}
      <div
        inert={!open}
        className={`grid text-foreground transition-[grid-template-rows,visibility] duration-300 ease-out motion-reduce:transition-none ${open ? 'visible grid-rows-[1fr]' : 'invisible grid-rows-[0fr]'}`}
      >
        <div className="min-h-0 overflow-hidden">
          <div className="pt-1.5">
            <TournamentMatchCard
              match={match}
              saving={props.saving}
              shortPlayerName={props.playerName}
              onClose={() => setOpen(false)}
              onEditLineup={() => props.onEditLineup(match)}
              onOpenLive={() => props.onOpenLive(match)}
              onEdit={() => props.onEditMatch(match)}
              onRemove={() => props.onRemoveMatch(match)}
            />
          </div>
        </div>
      </div>
    </li>
  )
}

function PlayingTime({ tournament, playerName }: Pick<TournamentDayBoardProps, 'tournament' | 'playerName'>) {
  const totals = sortByPlayingTime(tournament)
  if (!hasPlayingTime(tournament)) return null
  const max = Math.max(...totals.map((total) => total.minutes))

  return (
    <div className="space-y-2.5 rounded-2xl bg-[#121d45] p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-1">
        <h4 className="font-condensed text-xl font-extrabold uppercase">Temps de jeu</h4>
        <span className="text-xs font-bold text-indigo-300">moins utilisés en premier</span>
      </div>
      <ul className="space-y-2">
        {totals.map((total) => {
          const share = max > 0 ? total.minutes / max : 0
          return (
            <li key={total.number} className="flex items-center gap-2.5 text-sm font-bold">
              <span className="w-24 shrink-0 truncate">
                {playerName(total.number)}
                {(total.goals > 0 || total.assists > 0) && (
                  <small className="flex gap-1.5 text-[11px] leading-tight">
                    {total.goals > 0 && <span className="text-emerald-300">⚽ {total.goals}<span className="sr-only"> buts</span></span>}
                    {total.assists > 0 && <span className="text-sky-300">🅰️ {total.assists}<span className="sr-only"> passes</span></span>}
                  </small>
                )}
              </span>
              <span aria-hidden="true" className="h-2.5 flex-1 overflow-hidden rounded-full bg-[#26356b]">
                <span
                  className={`tournament-bar block h-full rounded-full ${share < 0.6 ? 'bg-amber-500' : 'bg-emerald-300'}`}
                  style={{ width: `${Math.round(share * 100)}%` }}
                />
              </span>
              <span className="w-12 shrink-0 text-right tabular-nums">{formatMinutes(total.minutes)}</span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

/** Écran du jour de tournoi : prochain match, état des matchs, temps de jeu et résumé à partager. */
export function TournamentDayBoard(props: TournamentDayBoardProps) {
  const { tournament, saving, playerName, onAddMatch } = props
  const today = todayKey()
  const next = findNextMatch(tournament.matches, today)
  const days = groupMatchesByDay(tournament, tournament.matches)
  const isToday = today >= tournament.startDate && today <= tournament.endDate
  const summary = buildTournamentSummaryMessage(tournament, playerName)

  return (
    <div className="space-y-3 bg-[#0b1434] p-3 text-white sm:p-4">
      <p className="text-xs font-black uppercase tracking-[0.12em] text-amber-300">
        {isToday ? 'Jour de tournoi' : displayShortDate(tournament.startDate)} · {tournament.playersOnPitch} × {tournament.playersOnPitch}
      </p>

      {next && <NextMatch key={next.id} {...props} match={next} />}

      {days.map((day) => (
        <section key={day.date} aria-label={`Matchs du ${displayShortDate(day.date)}`} className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h4 className="font-condensed text-lg font-extrabold uppercase">{days.length > 1 ? displayShortDate(day.date) : 'Matchs'}</h4>
            {day.inTournament && (
              <button type="button" disabled={saving} onClick={() => onAddMatch(day.date)} className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-[#4b5fa8] bg-[#1b2a5e] px-3 text-xs font-black disabled:opacity-50">
                <Plus aria-hidden="true" className="size-4" />
                Ajouter un match
              </button>
            )}
          </div>
          {day.matches.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-[#4b5fa8] p-4 text-center text-sm text-indigo-300">Aucun match pour cette journée.</p>
          ) : (
            <ol className="space-y-2">
              {day.matches.map((match, index) => <MatchRow key={match.id} {...props} match={match} index={index} />)}
            </ol>
          )}
        </section>
      ))}

      <PlayingTime tournament={tournament} playerName={playerName} />
      {summary && <TournamentShareSummary message={summary} />}
    </div>
  )
}
