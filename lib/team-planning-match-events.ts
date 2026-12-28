import type { MatchSheetEntry } from '@/lib/match-results'
import { normalizeMatchDate } from '@/lib/match-day-display'
import { MATCH_RESULT_LABELS, normalizeMatchResultLabel } from '@/lib/match-result-options'
import { isValidPlanningDate, type PlanningEvent } from '@/lib/team-planning-shared'

export type PlanningCardEvent = PlanningEvent & {
  source?: 'match-sheet' | 'tournament'
  matchResult?: {
    resultLabel: string
    goalsFor: number
    goalsAgainst: number
  }
  weather?: {
    eventTime: string
    homeAway: string
    opponent: string
    venue?: string
  }
}

function normalizeText(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('fr-FR')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

function findPlanningMatch(
  match: MatchSheetEntry,
  date: string,
  planningEvents: PlanningEvent[],
) {
  const opponent = normalizeText(match.opponent)
  if (!opponent) return undefined

  return planningEvents.find((event) =>
    event.type === 'match' &&
    event.date === date &&
    (event.team === match.team || event.team === 'both') &&
    ` ${normalizeText(event.title)} `.includes(` ${opponent} `),
  )
}

export function getScheduledMatchPlanningEvents(
  matches: MatchSheetEntry[],
  planningEvents: PlanningEvent[],
  today: string,
): PlanningCardEvent[] {
  return matches.flatMap<PlanningCardEvent>((match) => {
    const date = normalizeMatchDate(match.date)
    const resultLabel = normalizeMatchResultLabel(match.resultLabel)
    const isCancelled = resultLabel === MATCH_RESULT_LABELS.cancelled
    const isTraining =
      resultLabel === MATCH_RESULT_LABELS.training ||
      normalizeText(match.competition).includes('entrainement')
    const hasScore = match.goalsFor !== null && match.goalsAgainst !== null
    let matchResult: PlanningCardEvent['matchResult']
    if (match.goalsFor !== null && match.goalsAgainst !== null && !isCancelled && !isTraining) {
      const goalsFor = match.goalsFor
      const goalsAgainst = match.goalsAgainst
      matchResult = {
        resultLabel: resultLabel ?? (
          goalsFor > goalsAgainst
            ? MATCH_RESULT_LABELS.win
            : goalsFor < goalsAgainst
              ? MATCH_RESULT_LABELS.loss
              : MATCH_RESULT_LABELS.draw
        ),
        goalsFor,
        goalsAgainst,
      }
    }
    if (
      !isValidPlanningDate(date) ||
      isCancelled ||
      isTraining ||
      (Boolean(match.resultLabel) && !hasScore) ||
      (date < today && !matchResult)
    ) return []

    const existingPlanningMatch = findPlanningMatch(match, date, planningEvents)
    if (existingPlanningMatch) {
      return matchResult ? [{ ...existingPlanningMatch, matchResult }] : []
    }

    return [{
      id: `match-sheet-${match.team}-${match.slotColumn}`,
      date,
      endDate: date,
      type: 'match',
      team: match.team,
      title: match.opponent.trim() ? `Match contre ${match.opponent.trim()}` : 'Match programmé',
      meetingTime: match.meetingTime?.trim() ?? '',
      startTime: match.kickoffTime.trim(),
      endTime: '',
      location: match.venueAddress?.trim() ||
        (match.homeAway === 'Domicile' ? 'Genech' : match.homeAway.trim() || 'Lieu à préciser'),
      notes: match.competition.trim(),
      status: 'confirmed',
      source: 'match-sheet',
      ...(matchResult ? { matchResult } : {}),
      weather: {
        eventTime: match.kickoffTime,
        homeAway: match.homeAway,
        opponent: match.opponent,
        venue: match.venueAddress?.trim() || undefined,
      },
    }]
  })
}
