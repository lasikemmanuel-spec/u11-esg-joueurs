import type { Convocation } from '@/lib/convocations'
import { getEditableMatchResultLabel, type MatchResultDraft } from '@/lib/match-result-draft'
import { isForfeitMatchResultLabel, MATCH_RESULT_LABELS } from '@/lib/match-result-options'
import type { MatchSheetEntry } from '@/lib/match-results'
import type { PublicPlayer } from '@/lib/players'

export type MatchDay = { date: string; matches: MatchSheetEntry[] }

export function localToday(now = new Date()) {
  const local = new Date(now)
  local.setMinutes(local.getMinutes() - local.getTimezoneOffset())
  return local.toISOString().slice(0, 10)
}

/** Convertit une date du tableur (« 2025-9-6 » ou « 06/09/2025 ») en AAAA-MM-JJ, ou '' si illisible. */
export function dateInputValue(value: string) {
  const iso = value.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)
  if (iso) return iso[1] + '-' + iso[2].padStart(2, '0') + '-' + iso[3].padStart(2, '0')
  const dayFirst = value.match(/^(\d{1,2})[/. -](\d{1,2})[/. -](\d{4})$/)
  if (dayFirst) return dayFirst[3] + '-' + dayFirst[2].padStart(2, '0') + '-' + dayFirst[1].padStart(2, '0')
  return ''
}

export function normalizeSearchValue(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLocaleLowerCase('fr-FR')
}

export function matchKey(match: Pick<MatchSheetEntry, 'team' | 'slotColumn'>) {
  return `${match.team}-${match.slotColumn}`
}

export function matchCardId(date: string, match: Pick<MatchSheetEntry, 'team' | 'slotColumn'>) {
  return `match-card-${date}-${matchKey(match)}`
}

export function matchSheetKey(date: string, match: Pick<MatchSheetEntry, 'team' | 'slotColumn'>) {
  return `${date}-${matchKey(match)}`
}

export function formatMatchDate(date: string, options?: Intl.DateTimeFormatOptions) {
  return new Date(`${date}T12:00:00`).toLocaleDateString('fr-FR', options)
}

/** Matchs du mois choisi, filtrés par adversaire, regroupés par jour (le plus récent d'abord). */
export function groupMatchDays(entries: MatchSheetEntry[], month: string, opponentSearch: string): MatchDay[] {
  const search = normalizeSearchValue(opponentSearch)
  const grouped = new Map<string, MatchSheetEntry[]>()
  for (const entry of entries) {
    const date = dateInputValue(entry.date)
    if (!date || date.slice(0, 7) !== month) continue
    if (search && !normalizeSearchValue(entry.opponent).includes(search)) continue
    grouped.set(date, [...(grouped.get(date) ?? []), entry])
  }
  return [...grouped.entries()]
    .sort(([dateA], [dateB]) => dateB.localeCompare(dateA))
    .map(([date, matches]) => ({ date, matches }))
}

/** Dates où chaque joueur a une convocation saisie. */
export function getCompletedConvocationDates(
  convocationDates: string[],
  convocations: Convocation[],
  players: PublicPlayer[],
) {
  return new Set(
    convocationDates
      .map(dateInputValue)
      .filter(Boolean)
      .filter((date) => players.length > 0 && players.every((player) =>
        convocations
          .find((convocation) => convocation.number === player.number)
          ?.matches.some((match) => dateInputValue(match.date) === date && match.raw.trim().length > 0),
      )),
  )
}

export function hasStartedConvocation(convocationDates: string[], date: string) {
  return convocationDates.some((savedDate) => dateInputValue(savedDate) === date)
}

function isEmptyMatch(entry: MatchSheetEntry) {
  return !entry.resultLabel && entry.goalsFor === null && entry.goalsAgainst === null
}

/** Les convocations se programment le samedi, s'il reste au moins un vrai match ce jour-là. */
export function canScheduleDayCallup(day: MatchDay, canManage: boolean) {
  return canManage &&
    new Date(`${day.date}T12:00:00`).getDay() === 6 &&
    day.matches.some((entry) =>
      entry.resultLabel !== MATCH_RESULT_LABELS.cancelled &&
      entry.resultLabel !== MATCH_RESULT_LABELS.training,
    )
}

/** Une journée entière ne se supprime que si elle est à venir, vide, et sans convocation commencée. */
export function canDeleteMatchDay({
  day,
  canManage,
  opponentSearch,
  convocationStarted,
  callupOpen,
  today,
}: {
  day: MatchDay
  canManage: boolean
  opponentSearch: string
  convocationStarted: boolean
  callupOpen: boolean
  today: string
}) {
  return canManage &&
    !opponentSearch.trim() &&
    !convocationStarted &&
    !callupOpen &&
    day.date >= today &&
    day.matches.every(isEmptyMatch)
}

export type MatchCardState = {
  isE1: boolean
  isCancelled: boolean
  isTraining: boolean
  isPlayed: boolean
  isForfeitWin: boolean
  showWeather: boolean
  canEdit: boolean
  canDelete: boolean
  result: string | null
  scoreLabel: string
  scoreClassName: string
  homeAwayIcon: string
}

export function getMatchCardState({
  entry,
  date,
  today,
  canManage,
  convocationStarted,
}: {
  entry: MatchSheetEntry
  date: string
  today: string
  canManage: boolean
  convocationStarted: boolean
}): MatchCardState {
  const isE1 = entry.team === 'E1'
  const isCancelled = entry.resultLabel === MATCH_RESULT_LABELS.cancelled
  const isTraining = entry.resultLabel === MATCH_RESULT_LABELS.training
  const isPlayed = entry.goalsFor !== null && entry.goalsAgainst !== null && !isCancelled && !isTraining
  const isUpcoming = date >= today
  const result = isPlayed
    ? getEditableMatchResultLabel(entry.resultLabel, entry.goalsFor, entry.goalsAgainst)
    : null
  const scoreLabel = isCancelled
    ? MATCH_RESULT_LABELS.cancelled
    : isTraining
      ? MATCH_RESULT_LABELS.training
      : !isPlayed
        ? 'À jouer'
        : entry.goalsFor + ' – ' + entry.goalsAgainst
  const scoreClassName = result === MATCH_RESULT_LABELS.win || result === MATCH_RESULT_LABELS.forfeitWin
    ? 'bg-emerald-500 text-white'
    : result === MATCH_RESULT_LABELS.loss
      ? 'bg-red-500 text-white'
      : result === MATCH_RESULT_LABELS.draw
        ? 'bg-amber-400 text-blue-950'
        : isCancelled
          ? 'bg-muted text-muted-foreground'
          : isE1
            ? 'bg-[#172554] text-white'
            : 'bg-amber-400 text-blue-950'

  return {
    isE1,
    isCancelled,
    isTraining,
    isPlayed,
    isForfeitWin: isForfeitMatchResultLabel(entry.resultLabel),
    showWeather: !isPlayed && !isCancelled && !isTraining && isUpcoming,
    canEdit: canManage && (isUpcoming || isPlayed || isCancelled || isTraining),
    canDelete: canManage && (!isUpcoming || (!convocationStarted && isEmptyMatch(entry))),
    result,
    scoreLabel,
    scoreClassName,
    homeAwayIcon: entry.homeAway === 'Domicile' ? '🏠' : entry.homeAway === 'Extérieur' ? '✈️' : '⚖️',
  }
}

/** Noms des joueurs convoqués pour ce match (équipe du match ou les deux équipes). */
export function getCalledPlayerNames(convocations: Convocation[], date: string, team: MatchSheetEntry['team']) {
  return convocations.flatMap((player) => {
    const callup = player.matches.find((item) =>
      dateInputValue(item.date) === date &&
      (item.team === team || item.team === 'E1+E2') &&
      (item.status === 'called' || item.status === 'calledAbsent' || item.status === 'present'),
    )
    return callup ? [player.name] : []
  })
}

/** Convoqués affichés sur la feuille d'un match annulé ou gagné par forfait. */
export function getMatchSheetCalledPlayers(convocations: Convocation[], match: MatchSheetEntry) {
  const date = dateInputValue(match.date)
  return convocations.flatMap((player) => {
    const callup = player.matches.find((item) => dateInputValue(item.date) === date)
    if (!callup || !['called', 'present', 'calledAbsent'].includes(callup.status)) return []
    if (callup.team && callup.team !== match.team && callup.team !== 'E1+E2') return []
    return [{ name: player.name, absent: callup.status === 'calledAbsent' }]
  }).sort((a, b) => a.name.localeCompare(b.name, 'fr'))
}

export function draftFromMatchEntry(entry: MatchSheetEntry): MatchResultDraft {
  return {
    team: entry.team,
    date: dateInputValue(entry.date),
    opponent: entry.opponent,
    competition: entry.competition || 'Championnat',
    homeAway: entry.homeAway || 'Domicile',
    kickoffTime: entry.kickoffTime,
    meetingTime: entry.meetingTime ?? '',
    venueAddress: entry.venueAddress ?? '',
    resultLabel: getEditableMatchResultLabel(entry.resultLabel, entry.goalsFor, entry.goalsAgainst),
    goalsFor: entry.goalsFor === null ? '' : String(entry.goalsFor),
    goalsAgainst: entry.goalsAgainst === null ? '' : String(entry.goalsAgainst),
  }
}

export function getMatchDeletionConfirmation(date: string, entry: MatchSheetEntry | undefined, dayMatchCount: number) {
  const dateLabel = formatMatchDate(date)
  return entry
    ? `Supprimer le match contre ${entry.opponent || 'cet adversaire'} du ${dateLabel} ? Son résultat et sa composition seront effacés. Les convocations de cette date seront conservées.`
    : `Supprimer les ${dayMatchCount} matchs du ${dateLabel} ? Les résultats et compositions seront effacés. Les convocations de cette date seront conservées.`
}

export function getVenueMapLinks(address: string) {
  const query = encodeURIComponent(address).replace(/%20/g, '+')
  return {
    google: `https://maps.google.com/?q=${query}`,
    waze: `https://waze.com/ul?q=${query}`,
    apple: `https://maps.apple.com/?q=${query}`,
  }
}
