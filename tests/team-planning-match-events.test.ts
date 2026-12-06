import { describe, expect, it } from 'vitest'
import type { MatchSheetEntry } from '@/lib/match-results'
import type { PlanningEvent } from '@/lib/team-planning-shared'
import { getScheduledMatchPlanningEvents } from '@/lib/team-planning-match-events'

function match(overrides: Partial<MatchSheetEntry> = {}): MatchSheetEntry {
  return {
    team: 'E1',
    slotColumn: 2,
    date: '29/11/2026',
    opponent: 'FC Lille',
    competition: 'Championnat',
    homeAway: 'Extérieur',
    kickoffTime: '10:00',
    meetingTime: '09:15',
    venueAddress: 'Stade municipal, Lille',
    resultLabel: '',
    goalsFor: null,
    goalsAgainst: null,
    ...overrides,
  }
}

function planningEvent(overrides: Partial<PlanningEvent> = {}): PlanningEvent {
  return {
    id: '550e8400-e29b-41d4-a716-446655440000',
    date: '2026-11-29',
    endDate: '2026-11-29',
    type: 'match',
    team: 'E1',
    title: 'Match contre FC Lille',
    meetingTime: '',
    startTime: '10:00',
    endTime: '11:30',
    location: 'Stade municipal, Lille',
    notes: '',
    status: 'confirmed',
    ...overrides,
  }
}

describe('getScheduledMatchPlanningEvents', () => {
  it('converts future unplayed match entries into planning cards', () => {
    expect(getScheduledMatchPlanningEvents([match()], [], '2026-11-26')).toEqual([{
      id: 'match-sheet-E1-2',
      date: '2026-11-29',
      endDate: '2026-11-29',
      type: 'match',
      team: 'E1',
      title: 'Match contre FC Lille',
      meetingTime: '09:15',
      startTime: '10:00',
      endTime: '',
      location: 'Stade municipal, Lille',
      notes: 'Championnat',
      status: 'confirmed',
      source: 'match-sheet',
      weather: {
        eventTime: '10:00',
        homeAway: 'Extérieur',
        opponent: 'FC Lille',
        venue: 'Stade municipal, Lille',
      },
    }])
  })

  it('does not use the meeting time as a substitute for a missing kickoff time', () => {
    const [scheduledMatch] = getScheduledMatchPlanningEvents(
      [match({ kickoffTime: '' })],
      [],
      '2026-11-26',
    )

    expect(scheduledMatch.weather?.eventTime).toBe('')
  })

  it('shows past completed matches and excludes unplayed past, cancelled, training, and duplicate matches', () => {
    const matches = [
      match(),
      match({ slotColumn: 6, opponent: 'FC Lens' }),
      match({ slotColumn: 10, date: '2026-11-22' }),
      match({ slotColumn: 14, resultLabel: 'Annulé' }),
      match({ slotColumn: 18, date: '2026-11-22', resultLabel: 'Match gagné', goalsFor: 2, goalsAgainst: 1 }),
      match({ slotColumn: 22, competition: 'Entraînement' }),
    ]

    const events = getScheduledMatchPlanningEvents(matches, [planningEvent()], '2026-11-26')
    expect(events.map((event) => event.id)).toEqual(['match-sheet-E1-6', 'match-sheet-E1-18'])
    expect(events[1].matchResult).toEqual({
      resultLabel: 'Match gagné',
      goalsFor: 2,
      goalsAgainst: 1,
    })
  })

  it('attaches a past result to an existing planning match instead of duplicating it', () => {
    const [event] = getScheduledMatchPlanningEvents(
      [match({
        date: '2026-11-22',
        resultLabel: 'Match perdu',
        goalsFor: 0,
        goalsAgainst: 2,
      })],
      [planningEvent({ date: '2026-11-22' })],
      '2026-11-26',
    )

    expect(event.id).toBe('550e8400-e29b-41d4-a716-446655440000')
    expect(event.matchResult).toMatchObject({ resultLabel: 'Match perdu', goalsFor: 0, goalsAgainst: 2 })
  })
})
