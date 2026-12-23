import { ChevronDown, Clock3, Pencil, Trash2, UsersRound } from 'lucide-react'
import { ClubCrest } from '@/components/club-crest'
import { LiveMatchHistory } from '@/components/live-match-history'
import { MatchLineupEntry, type useMatchLineups } from '@/components/match-lineup-planner'
import { MatchPracticalInfo } from '@/components/match-practical-info'
import { MatchWeather } from '@/components/match-weather'
import type { MatchSheetOpenRequest } from '@/components/use-match-calendar-view'
import type { Convocation } from '@/lib/convocations'
import { getCalledPlayerNames, matchCardId, type MatchCardState } from '@/lib/match-calendar'
import type { MatchSheetEntry } from '@/lib/match-results'
import type { PublicPlayer } from '@/lib/players'
import type { PlayerStats } from '@/lib/stats'
import type { TrainingAttendanceSession } from '@/lib/training-attendance'

export type MatchCardData = {
  entries: MatchSheetEntry[]
  matchesPlayed: number
  players: PublicPlayer[]
  playerStats: PlayerStats[]
  convocations: Convocation[]
  trainingAttendance: TrainingAttendanceSession[]
  matchLineups: ReturnType<typeof useMatchLineups>
  matchSheetOpenRequest: MatchSheetOpenRequest
}

/** Carte d'un match du calendrier : bandeau, actions et, une fois dépliée, infos pratiques et composition. */
export function MatchCalendarCard({
  match,
  date,
  today,
  state,
  canManage,
  expanded,
  busy,
  data,
  onToggle,
  onEdit,
  onDelete,
  onShowCallups,
  onOpenLineup,
}: {
  match: MatchSheetEntry
  date: string
  today: string
  state: MatchCardState
  canManage: boolean
  expanded: boolean
  busy: boolean
  data: MatchCardData
  onToggle: () => void
  onEdit: () => void
  onDelete: () => void
  onShowCallups: () => void
  onOpenLineup: () => void
}) {
  const { isE1, isCancelled, isPlayed, isForfeitWin, showWeather, canEdit, canDelete, scoreLabel } = state
  const panelId = `match-details-${date}-${match.team}-${match.slotColumn}`
  const opponent = match.opponent || 'cet adversaire'
  const showCallupsButton = isCancelled || isForfeitWin
  const hasActions = canEdit || canDelete || (canManage && isPlayed) || showCallupsButton
  const chipClassName = 'inline-flex shrink-0 items-center gap-1 rounded-full px-1.5 py-0.5 sm:px-2 sm:py-1 md:px-2'
  const chipTone = isE1 ? 'bg-white/10 text-white/90' : 'bg-white/35 text-blue-950'

  return (
    <div
      id={matchCardId(date, match)}
      className={[
        'relative flex min-w-0 flex-col overflow-hidden rounded-2xl border shadow-md transition-shadow hover:shadow-lg',
        isE1
          ? 'border-[#172554]/25 bg-gradient-to-b from-white to-[#eef2ff]'
          : 'border-amber-400/45 bg-gradient-to-b from-white to-amber-50',
      ].join(' ')}
    >
      <div
        className={[
          'flex min-w-0 flex-col gap-2 border-b-2 px-3 py-3 sm:px-4',
          isE1
            ? 'border-[#d4af37] bg-gradient-to-br from-[#172554] via-[#1e3a8a] to-[#172554] text-white'
            : 'border-[#172554]/15 bg-gradient-to-br from-amber-300 via-amber-400 to-[#e0bd43] text-blue-950',
        ].join(' ')}
      >
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={panelId}
          onClick={onToggle}
          className="group flex min-w-0 flex-1 flex-col items-stretch gap-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#d4af37]"
        >
          <span className="flex min-w-0 items-center gap-2.5">
            <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-white/15">
              <ChevronDown aria-hidden="true" className={`size-4 transition-transform ${expanded ? '' : '-rotate-90'}`} />
            </span>
            <ClubCrest className={['size-9 shrink-0 rounded-full ring-2', isE1 ? 'ring-[#d4af37]' : 'ring-white/80'].join(' ')} />
            <span className="min-w-0 flex-1">
              <span className="block text-[10px] font-black uppercase tracking-[0.16em] opacity-80 sm:text-xs md:text-sm">
                ES Genech {isE1 ? '1' : '2'}
              </span>
              <span className="mt-0.5 block whitespace-normal break-words text-lg font-black leading-tight sm:text-xl md:text-2xl">
                {match.opponent || 'Adversaire à préciser'}
              </span>
            </span>
            {(isPlayed || isCancelled) && (
              <span className="flex shrink-0 flex-col items-center gap-0.5">
                <span className={['rounded-xl px-2.5 py-1.5 font-mono text-sm font-black shadow-sm', state.scoreClassName].join(' ')}>{scoreLabel}</span>
                {isForfeitWin && <span className="text-[9px] font-black uppercase tracking-wide opacity-85">Forfait</span>}
              </span>
            )}
          </span>
          <span className="flex min-w-0 flex-nowrap items-center gap-0.5 pl-7 text-[10px] font-bold sm:gap-1 sm:pl-10 sm:text-xs md:gap-1.5 md:text-[13px]">
            <span className={`inline-flex shrink-0 items-center rounded-full px-1.5 py-0.5 sm:px-2 sm:py-1 md:px-2 ${isE1 ? 'bg-white/15 text-sky-100' : 'bg-white/45 text-blue-950'}`}>
              {match.competition || 'Type non renseigné'}
            </span>
            <span className={`${chipClassName} ${chipTone}`}>
              <span aria-hidden="true">{state.homeAwayIcon}</span>
              {match.homeAway || 'Lieu ?'}
            </span>
            {match.kickoffTime && (
              <span className={`${chipClassName} ${chipTone}`}>
                <Clock3 aria-hidden="true" className="size-3" />
                {match.kickoffTime}
              </span>
            )}
          </span>
        </button>
        {(showWeather || hasActions) && (
          <div className={`flex min-w-0 flex-wrap items-center gap-2 pl-7 sm:pl-10 ${showWeather ? 'justify-between' : 'justify-end'}`}>
            {showWeather && (
              <span className="min-w-0 max-w-full basis-full md:basis-auto md:flex-1">
                <MatchWeather
                  date={date}
                  eventTime={match.kickoffTime}
                  homeAway={match.homeAway}
                  opponent={match.opponent}
                  today={today}
                  venue={match.venueAddress}
                  tone={isE1 ? 'dark' : 'light'}
                />
              </span>
            )}
            {hasActions && (
              <div className="ml-auto flex shrink-0 items-center gap-1.5">
                {showCallupsButton && (
                  <button
                    type="button"
                    onClick={onShowCallups}
                    aria-label={`Voir les convoqués pour le match contre ${match.opponent}`}
                    className={`inline-flex min-h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[10px] font-bold transition hover:bg-white/20 ${isE1 ? 'border-white/20 bg-white/10 text-white' : 'border-blue-950/15 bg-white/35 text-blue-950'}`}
                  >
                    <UsersRound aria-hidden="true" className="size-3.5" />
                    <span>Convoqués</span>
                  </button>
                )}
                {canManage && isPlayed && (
                  <LiveMatchHistory
                    players={data.players}
                    compact
                    tone={isE1 ? 'dark' : 'light'}
                    canEdit={canManage}
                    match={{
                      date,
                      team: match.team,
                      slotColumn: match.slotColumn,
                      opponent,
                      score: scoreLabel,
                    }}
                  />
                )}
                {canEdit && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={onEdit}
                    aria-label={'Modifier le match contre ' + opponent}
                    title="Modifier le match"
                    className={[
                      isPlayed
                        ? 'inline-flex size-7 items-center justify-center rounded-full opacity-65 transition hover:bg-white/20 hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d4af37] disabled:opacity-50'
                        : 'inline-flex min-h-8 items-center justify-center gap-1 rounded-lg border px-2 text-[10px] font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d4af37] disabled:opacity-50',
                      isE1
                        ? 'border-white/20 bg-white/10 text-white hover:bg-white/20'
                        : 'border-blue-950/15 bg-blue-950/10 text-blue-950 hover:bg-blue-950/20',
                    ].join(' ')}
                  >
                    <Pencil aria-hidden="true" className="size-3.5" />
                    {!isPlayed && <span>Modifier</span>}
                  </button>
                )}
                {canDelete && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={onDelete}
                    aria-label={'Supprimer le match contre ' + opponent}
                    className={[
                      'inline-flex size-7 items-center justify-center rounded-md opacity-85 transition hover:bg-red-500/30 hover:text-red-100 disabled:opacity-50',
                      isE1 ? 'bg-white/15' : 'bg-blue-950/15',
                    ].join(' ')}
                  >
                    <Trash2 aria-hidden="true" className="size-3.5" />
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
      {expanded && (
        <div id={panelId}>
          <MatchPracticalInfo
            match={match}
            date={date}
            canManage={canManage}
            calledPlayerNames={getCalledPlayerNames(data.convocations, date, match.team)}
            onOpenLineup={onOpenLineup}
          />
          {canManage && (
            <div className="px-3 pb-3">
              {data.matchLineups.loading ? (
                <p className="py-2 text-xs text-muted-foreground">Chargement de la feuille…</p>
              ) : (
                <MatchLineupEntry
                  match={match}
                  matchEntries={data.entries}
                  players={data.players}
                  playerStats={data.playerStats}
                  matchesPlayed={data.matchesPlayed}
                  trainingAttendance={data.trainingAttendance}
                  convocations={data.convocations}
                  lineups={data.matchLineups.lineups}
                  tournamentLineupLimits={data.matchLineups.tournamentLineupLimits}
                  pendingKeys={data.matchLineups.pendingKeys}
                  savedKey={data.matchLineups.savedKey}
                  saveLineup={data.matchLineups.saveLineup}
                  openRequest={data.matchSheetOpenRequest}
                  hideTrigger
                />
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
