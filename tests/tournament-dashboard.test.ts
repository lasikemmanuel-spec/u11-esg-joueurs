import { describe, expect, it } from 'vitest'
import { buildTournamentDashboard } from '@/lib/tournament-dashboard'
import type { LiveMatchSession } from '@/lib/live-match-shared'
import type { MatchSheetEntry } from '@/lib/match-results'
import type { PlanningEvent } from '@/lib/team-planning-shared'
import type { TournamentMatch, TournamentWithMatches } from '@/lib/tournaments-shared'

function tournament(overrides: Partial<TournamentWithMatches> = {}): TournamentWithMatches {
  return {
    id: 't-1',
    name: 'Tournoi de Noël',
    team: 'E1',
    surface: 'indoor',
    address: '',
    city: 'Genech',
    location: 'Genech',
    meetingTime: '',
    startDate: '2026-12-20',
    endDate: '2026-12-20',
    periods: 1,
    minutesPerPeriod: 10,
    playersOnPitch: 5,
    convokedPlayers: [],
    finalRanking: '',
    createdAt: '2026-12-01T10:00:00.000Z',
    matches: [],
    ...overrides,
  }
}

function match(overrides: Partial<TournamentMatch> = {}): TournamentMatch {
  return {
    id: 'm-1',
    tournamentId: 't-1',
    matchNumber: 1,
    date: '2026-12-20',
    team: 'E1',
    slotColumn: 0,
    stage: 'Poule',
    kickoffTime: '09:30',
    opponent: 'Templeuve',
    periods: 1,
    minutesPerPeriod: 10,
    goalsFor: null,
    goalsAgainst: null,
    shootout: null,
    starters: [],
    substitutes: [],
    playedPlayers: [],
    players: [],
    elapsedSeconds: 0,
    mode: 'pending',
    liveSession: null,
    ...overrides,
  }
}

function entry(overrides: Partial<MatchSheetEntry> = {}): MatchSheetEntry {
  return {
    team: 'E1',
    slotColumn: 6,
    date: '20/12/2026',
    opponent: 'Hem',
    competition: 'Plateau',
    homeAway: 'Domicile',
    kickoffTime: '11:00',
    resultLabel: '',
    goalsFor: null,
    goalsAgainst: null,
    ...overrides,
  }
}

function live(overrides: Partial<LiveMatchSession> = {}): LiveMatchSession {
  return {
    date: '2026-12-20',
    team: 'E1',
    slotColumn: 0,
    phase: 'firstHalf',
    elapsedSeconds: 300,
    runningSince: null,
    starters: [4, 7],
    substitutes: [10],
    events: [],
    completed: false,
    ...overrides,
  }
}

const empty = { entries: [], sessions: [], planningEvents: [], lineups: [] }

describe('buildTournamentDashboard', () => {
  it('calcule le temps de jeu visé et les cumuls des joueurs d’un match saisi', () => {
    const data = buildTournamentDashboard({
      ...empty,
      tournaments: [tournament({
        convokedPlayers: [13],
        matches: [match({
          goalsFor: 2,
          goalsAgainst: 0,
          mode: 'manual',
          elapsedSeconds: 600,
          starters: [4, 7, 10, 11, 12],
          substitutes: [],
          players: [{ number: 4, minutes: 10, goals: 2, assists: 0 }, { number: 7, minutes: 8, goals: 0, assists: 1 }],
        })],
      })],
    })
    const [view] = data.tournaments
    expect(view.matches[0]).toMatchObject({ resultLabel: 'Victoire', goalsFor: 2, isLiveInProgress: false })
    expect(view.playerTotals[0]).toEqual({ number: 4, minutes: 10, targetMinutes: 10, goals: 2, assists: 0 })
    expect(view.playerTotals.find((total) => total.number === 13)).toEqual({ number: 13, minutes: 0, targetMinutes: 0, goals: 0, assists: 0 })
  })

  it('affiche « En direct » et la composition du direct pendant le match', () => {
    const data = buildTournamentDashboard({
      ...empty,
      tournaments: [tournament({ matches: [match({ liveSession: live(), goalsFor: 5, goalsAgainst: 5 })] })],
    })
    expect(data.tournaments[0].matches[0]).toMatchObject({
      resultLabel: 'En direct',
      goalsFor: 0,
      goalsAgainst: 0,
      starters: [4, 7],
      substitutes: [10],
      isLiveInProgress: true,
      isLiveAwaitingValidation: false,
      elapsedSeconds: 300,
    })
  })

  it('reprend le score du tableur pour un ancien match rattaché au calendrier', () => {
    const data = buildTournamentDashboard({
      ...empty,
      entries: [entry({ goalsFor: 1, goalsAgainst: 3, resultLabel: 'Match perdu' })],
      lineups: [{ date: '2026-12-20', team: 'E1', slotColumn: 6, starters: [4], substitutes: [7] }],
      tournaments: [tournament({ matches: [match({ slotColumn: 6 }), match({ id: 'm-2', slotColumn: 10 })] })],
    })
    expect(data.tournaments[0].matches).toEqual([expect.objectContaining({
      id: 'm-1',
      opponent: 'Hem',
      kickoffTime: '11:00',
      resultLabel: 'Match perdu',
      mode: 'manual',
      starters: [4],
      substitutes: [7],
      playedPlayers: [4, 7],
    })])
  })

  it('propose les matchs du calendrier non annulés et pas encore rattachés', () => {
    const data = buildTournamentDashboard({
      ...empty,
      entries: [entry(), entry({ slotColumn: 10 }), entry({ slotColumn: 14, resultLabel: 'Annulé' }), entry({ slotColumn: 18, date: '' })],
      tournaments: [tournament({ matches: [match({ slotColumn: 6 })] })],
    })
    expect(data.availableMatches).toEqual([
      { date: '2026-12-20', team: 'E1', slotColumn: 10, opponent: 'Hem', competition: 'Plateau', kickoffTime: '11:00' },
    ])
  })

  it('complète le tournoi avec les horaires et le rendez-vous de l’Agenda', () => {
    const planningEvents = [{
      id: 'e-1', date: '2026-12-20', endDate: '2026-12-20', type: 'tournament', team: 'E1', title: 'Tournoi de Noël',
      meetingTime: '08:30', startTime: '09:00', endTime: '17:00', location: 'Genech', notes: '', status: 'confirmed',
    } satisfies PlanningEvent]
    const data = buildTournamentDashboard({ ...empty, planningEvents, tournaments: [tournament()] })
    expect(data.tournaments[0]).toMatchObject({ meetingTime: '08:30', startTime: '09:00', endTime: '17:00', agendaEventId: 'e-1' })
    expect(data.agendaTournaments).toEqual([])
  })
})
