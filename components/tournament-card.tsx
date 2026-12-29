'use client'

import { CalendarDays, Check, ChevronDown, ChevronUp, Pencil, RotateCcw, Trash2, Trophy } from 'lucide-react'
import { TournamentCalendarMatches } from '@/components/tournament-calendar-matches'
import { TournamentLocationLinks } from '@/components/tournament-location-links'
import { TournamentDayBoard } from '@/components/tournament-day-board'
import { TournamentPlayerTotals } from '@/components/tournament-player-totals'
import { hasPlayingTime } from '@/lib/tournament-day'
import {
  displayDate,
  getTournamentRecord,
  surfaceLabel,
  teamLabel,
  type CalendarMatch,
  type TournamentItem,
} from '@/lib/tournament-display'
import type { TournamentMatchProgress } from '@/lib/tournaments-shared'

const PRIMARY_BUTTON =
  'inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[#172554] px-3 text-xs font-black text-amber-300 hover:bg-blue-900 disabled:opacity-50'

/** Sur téléphone, les quatre actions tiennent sur une ligne : puces compactes et « Supprimer » réduit à sa corbeille. */
const CARD_BUTTON =
  'inline-flex min-h-8 items-center justify-center gap-1 rounded-lg px-1.5 text-[11px] font-bold disabled:opacity-50 sm:min-h-9 sm:gap-1.5 sm:px-2.5 sm:text-xs'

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
  onToggleFinished,
}: {
  tournament: TournamentItem
  isOpen: boolean
  saving: boolean
  onToggle: () => void
  onEdit: () => void
  onRemove: () => void
  onToggleFinished: () => void
}) {
  const record = getTournamentRecord(tournament.matches)
  const matchCount = tournament.matches.length
  const convokedCount = tournament.convokedPlayers.length

  return (
    <header className="flex flex-wrap items-center justify-between gap-3 p-4">
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-lg font-black">{tournament.name}</h3>
          {tournament.finished && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-0.5 text-xs font-black text-white">
              <Check aria-hidden="true" className="size-3" />
              Terminé
            </span>
          )}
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

      <div className="grid w-full grid-cols-[1fr_1fr_1fr_auto] gap-1.5 sm:flex sm:w-auto sm:items-center sm:gap-2">
        <button
          type="button"
          aria-expanded={isOpen}
          onClick={onToggle}
          className={`${CARD_BUTTON} bg-[#172554] font-black text-amber-300 hover:bg-blue-900`}
        >
          {isOpen ? 'Fermer' : 'Gérer'}
          {isOpen ? <ChevronUp aria-hidden="true" className="size-4" /> : <ChevronDown aria-hidden="true" className="size-4" />}
        </button>
        <button
          type="button"
          onClick={onToggleFinished}
          disabled={saving}
          className={`${CARD_BUTTON} border border-border bg-background hover:bg-muted`}
        >
          {tournament.finished
            ? <RotateCcw aria-hidden="true" className="size-3.5" />
            : <Check aria-hidden="true" className="size-3.5" />}
          {tournament.finished ? 'Rouvrir' : 'Terminer'}
        </button>
        <button
          type="button"
          onClick={onEdit}
          disabled={saving}
          className={`${CARD_BUTTON} border border-border bg-background hover:bg-muted`}
        >
          <Pencil aria-hidden="true" className="size-3.5" />
          Modifier
        </button>
        <button
          type="button"
          onClick={onRemove}
          disabled={saving}
          aria-label={`Supprimer ${tournament.name} · ${teamLabel(tournament.team)}`}
          className={`${CARD_BUTTON} min-w-8 border border-destructive/30 text-destructive hover:bg-destructive/10`}
        >
          <Trash2 aria-hidden="true" className="size-3.5" />
          <span className="hidden sm:inline">Supprimer</span>
        </button>
      </div>
    </header>
  )
}

function ConvokedPlayersSummary({
  convokedPlayers,
  playerName,
  showNames,
  onEdit,
}: {
  convokedPlayers: number[]
  /** Faux dès que la liste des temps de jeu affiche déjà les noms. */
  showNames: boolean
  playerName: (number: number) => string
  onEdit: () => void
}) {
  return (
    <div className="border-y border-border bg-muted/15 px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-black">Convocations ({convokedPlayers.length})</h4>
        <button
          type="button"
          onClick={onEdit}
          className={convokedPlayers.length > 0
            ? 'min-h-9 text-xs font-bold text-blue-700 underline dark:text-blue-300'
            : PRIMARY_BUTTON}
        >
          {convokedPlayers.length > 0 ? 'Modifier' : 'Convoquer les joueurs'}
        </button>
      </div>
      {convokedPlayers.length > 0 ? (
        showNames && <div className="mt-2 flex flex-wrap gap-1.5">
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
        <p className="mt-1 text-xs text-muted-foreground">Commence par choisir les joueurs convoqués au tournoi.</p>
      )}
    </div>
  )
}

/** Carte d'un tournoi : résumé toujours visible, et écran du jour puis convocations quand elle est ouverte. */
export function TournamentCard({
  tournament,
  index,
  isOpen,
  saving,
  attachableMatches,
  selectedCalendarKeys,
  playerName,
  onToggle,
  onEdit,
  onRemove,
  onToggleFinished,
  onEditConvocations,
  onAddMatch,
  onEditMatch,
  onEditLineup,
  onOpenLive,
  onLaunchWithLineup,
  onRemoveMatch,
  onSaveTime,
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
  onToggle: () => void
  onEdit: () => void
  onRemove: () => void
  onToggleFinished: () => void
  onEditConvocations: () => void
  onAddMatch: (date: string) => void
  onEditMatch: (match: TournamentMatchProgress) => void
  onEditLineup: (match: TournamentMatchProgress) => void
  onOpenLive: (match: TournamentMatchProgress) => void
  onLaunchWithLineup: (match: TournamentMatchProgress, starters: number[], substitutes: number[]) => Promise<void>
  onRemoveMatch: (match: TournamentMatchProgress) => void
  onSaveTime: (match: TournamentMatchProgress, number: number, seconds: number) => Promise<void>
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
        onToggleFinished={onToggleFinished}
      />

      {isOpen && (
        <div className="border-t border-border">
          <TournamentDayBoard
            tournament={tournament}
            saving={saving}
            playerName={playerName}
            onEditConvocations={onEditConvocations}
            onAddMatch={onAddMatch}
            onEditMatch={onEditMatch}
            onEditLineup={onEditLineup}
            onOpenLive={onOpenLive}
            onLaunchWithLineup={onLaunchWithLineup}
            onRemoveMatch={onRemoveMatch}
            onSaveTime={onSaveTime}
          />

          <ConvokedPlayersSummary
            convokedPlayers={tournament.convokedPlayers}
            playerName={playerName}
            showNames={!hasPlayingTime(tournament)}
            onEdit={onEditConvocations}
          />

          <div className="space-y-4 p-4">
            <TournamentCalendarMatches
              matches={attachableMatches}
              selectedKeys={selectedCalendarKeys}
              saving={saving}
              onSelectionChange={onCalendarSelectionChange}
              onAttach={onAttachCalendarMatches}
              onOpenMatches={onOpenMatches}
            />
            {hasPlayingTime(tournament) && (
              <details>
                <summary className="min-h-9 cursor-pointer text-sm font-black">Temps de jeu, buts et passes</summary>
                <div className="mt-2">
                  <TournamentPlayerTotals totals={tournament.playerTotals} playerName={playerName} />
                </div>
              </details>
            )}
          </div>
        </div>
      )}
    </article>
  )
}
