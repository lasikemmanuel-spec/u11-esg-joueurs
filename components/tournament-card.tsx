'use client'

import { CalendarDays, ChevronDown, ChevronUp, Pencil, Plus, Trash2, Trophy, Users } from 'lucide-react'
import { TournamentCalendarMatches } from '@/components/tournament-calendar-matches'
import { TournamentLocationLinks } from '@/components/tournament-location-links'
import { TournamentMatchCard } from '@/components/tournament-match-card'
import { TournamentPlayerTotals } from '@/components/tournament-player-totals'
import {
  displayDate,
  getTournamentRecord,
  surfaceLabel,
  teamLabel,
  type CalendarMatch,
  type TournamentItem,
} from '@/lib/tournament-display'
import type { TournamentMatchProgress } from '@/lib/tournaments-shared'

const ACCENT_CLASSES = [
  'border-l-sky-400 bg-sky-500/[0.04]',
  'border-l-emerald-400 bg-emerald-500/[0.04]',
  'border-l-violet-400 bg-violet-500/[0.04]',
  'border-l-amber-400 bg-amber-500/[0.04]',
]

function plural(count: number, word: string) {
  return `${word}${count === 1 ? '' : 's'}`
}

function TournamentCardHeader({
  tournament,
  isOpen,
  saving,
  onToggle,
  onEdit,
  onRemove,
}: {
  tournament: TournamentItem
  isOpen: boolean
  saving: boolean
  onToggle: () => void
  onEdit: () => void
  onRemove: () => void
}) {
  const record = getTournamentRecord(tournament.matches)
  const matchCount = tournament.matches.length
  const convokedCount = tournament.convokedPlayers.length

  return (
    <header className="flex flex-wrap items-center justify-between gap-3 p-4">
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-lg font-black">{tournament.name}</h3>
          {tournament.finalRanking && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-300 px-2.5 py-0.5 text-xs font-black text-[#172554]">
              <Trophy aria-hidden="true" className="size-3" />
              {tournament.finalRanking}
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-muted-foreground">
          <span className="font-black text-foreground">{teamLabel(tournament.team)}</span>
          <span>{surfaceLabel(tournament.surface)}</span>
          <span className="inline-flex items-center gap-1">
            <CalendarDays aria-hidden="true" className="size-3.5" />
            {displayDate(tournament.startDate)}
            {tournament.endDate !== tournament.startDate ? ` – ${displayDate(tournament.endDate)}` : ''}
          </span>
          {tournament.location && <TournamentLocationLinks location={tournament.location} />}
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-semibold text-muted-foreground">
          <span>{matchCount} {plural(matchCount, 'match')}</span>
          <span>{convokedCount} {plural(convokedCount, 'joueur')} {plural(convokedCount, 'convoqué')}</span>
          {record.hasPlayedMatch && <span className="font-bold text-foreground">Bilan {record.wins}V · {record.draws}N · {record.losses}D</span>}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          aria-expanded={isOpen}
          onClick={onToggle}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[#172554] px-3 text-xs font-black text-amber-300 hover:bg-blue-900"
        >
          {isOpen ? 'Fermer' : 'Gérer'}
          {isOpen ? <ChevronUp aria-hidden="true" className="size-4" /> : <ChevronDown aria-hidden="true" className="size-4" />}
        </button>
        <button
          type="button"
          onClick={onEdit}
          disabled={saving}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 text-xs font-bold hover:bg-muted disabled:opacity-50"
        >
          <Pencil aria-hidden="true" className="size-3.5" />
          Modifier
        </button>
        <button
          type="button"
          onClick={onRemove}
          disabled={saving}
          aria-label={`Supprimer ${tournament.name} · ${teamLabel(tournament.team)}`}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-destructive/30 px-2.5 text-xs font-bold text-destructive hover:bg-destructive/10 disabled:opacity-50"
        >
          <Trash2 aria-hidden="true" className="size-3.5" />
          Supprimer
        </button>
      </div>
    </header>
  )
}

function ConvokedPlayersSummary({
  convokedPlayers,
  playerName,
  onEdit,
}: {
  convokedPlayers: number[]
  playerName: (number: number) => string
  onEdit: () => void
}) {
  return (
    <div className="border-b border-border bg-muted/15 px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="inline-flex items-center gap-1.5 text-xs font-black">
          <Users aria-hidden="true" className="size-3.5 text-sky-600 dark:text-sky-300" />
          Joueurs convoqués ({convokedPlayers.length})
        </p>
        <button
          type="button"
          onClick={onEdit}
          className="text-[11px] font-bold text-blue-700 underline dark:text-blue-300"
        >
          {convokedPlayers.length > 0 ? 'Modifier' : 'Choisir les joueurs'}
        </button>
      </div>
      {convokedPlayers.length > 0 ? (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {convokedPlayers.map((number) => (
            <span
              key={number}
              className="rounded-full border border-border bg-background px-2.5 py-0.5 text-[11px] font-bold"
            >
              {playerName(number)}
            </span>
          ))}
        </div>
      ) : (
        <p className="mt-1 text-xs text-muted-foreground">Aucun joueur sélectionné.</p>
      )}
    </div>
  )
}

/** Carte d'un tournoi : résumé toujours visible, et détail (joueurs, matchs, temps de jeu) quand elle est ouverte. */
export function TournamentCard({
  tournament,
  index,
  isOpen,
  saving,
  attachableMatches,
  selectedCalendarKeys,
  playerName,
  shortPlayerName,
  onToggle,
  onEdit,
  onRemove,
  onEditConvocations,
  onAddMatch,
  onEditMatch,
  onOpenLive,
  onRemoveMatch,
  onCalendarSelectionChange,
  onAttachCalendarMatches,
  onOpenMatches,
}: {
  tournament: TournamentItem
  index: number
  isOpen: boolean
  saving: boolean
  attachableMatches: CalendarMatch[]
  selectedCalendarKeys: string[]
  playerName: (number: number) => string
  shortPlayerName: (number: number) => string
  onToggle: () => void
  onEdit: () => void
  onRemove: () => void
  onEditConvocations: () => void
  onAddMatch: () => void
  onEditMatch: (match: TournamentMatchProgress) => void
  onOpenLive: (match: TournamentMatchProgress) => void
  onRemoveMatch: (match: TournamentMatchProgress) => void
  onCalendarSelectionChange: (keys: string[]) => void
  onAttachCalendarMatches: () => void
  onOpenMatches: () => void
}) {
  return (
    <article className={`overflow-hidden rounded-2xl border border-border border-l-4 bg-card shadow-sm transition-shadow hover:shadow-md ${ACCENT_CLASSES[index % ACCENT_CLASSES.length]}`}>
      <TournamentCardHeader
        tournament={tournament}
        isOpen={isOpen}
        saving={saving}
        onToggle={onToggle}
        onEdit={onEdit}
        onRemove={onRemove}
      />

      {isOpen && (
        <div className="border-t border-border">
          <ConvokedPlayersSummary
            convokedPlayers={tournament.convokedPlayers}
            playerName={playerName}
            onEdit={onEditConvocations}
          />

          <div className="grid gap-4 p-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(280px,0.65fr)]">
            <div>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-black">Matchs du tournoi</h4>
                <button
                  type="button"
                  disabled={saving}
                  onClick={onAddMatch}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[#172554] px-3 text-xs font-black text-amber-300 hover:bg-blue-900 disabled:opacity-50"
                >
                  <Plus aria-hidden="true" className="size-4" />
                  Ajouter un match
                </button>
              </div>

              {tournament.matches.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border bg-muted/20 p-4 text-center text-xs text-muted-foreground">
                  <p>Ajoute un match pour renseigner l’adversaire et la durée.</p>
                </div>
              ) : (
                <ol className="space-y-2.5">
                  {tournament.matches.map((match) => (
                    <TournamentMatchCard
                      key={match.id}
                      match={match}
                      showTeam={tournament.team === 'both'}
                      saving={saving}
                      shortPlayerName={shortPlayerName}
                      onOpenLive={() => onOpenLive(match)}
                      onEdit={() => onEditMatch(match)}
                      onRemove={() => onRemoveMatch(match)}
                    />
                  ))}
                </ol>
              )}

              <TournamentCalendarMatches
                matches={attachableMatches}
                selectedKeys={selectedCalendarKeys}
                saving={saving}
                onSelectionChange={onCalendarSelectionChange}
                onAttach={onAttachCalendarMatches}
                onOpenMatches={onOpenMatches}
              />
            </div>

            <TournamentPlayerTotals totals={tournament.playerTotals} playerName={playerName} />
          </div>
        </div>
      )}
    </article>
  )
}
