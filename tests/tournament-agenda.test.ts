import { describe, expect, it } from 'vitest'
import {
  findTournamentPlanningEvent,
  getAgendaEventTimes,
  getAgendaTournamentsToImport,
  isFirstTournamentMatch,
  normalizedTournamentName,
  tournamentFromAgendaEvent,
} from '@/lib/tournament-agenda'
import type { PlanningEvent } from '@/lib/team-planning-shared'
import type { Tournament, TournamentMatch } from '@/lib/tournaments-shared'

function event(overrides: Partial<PlanningEvent> = {}): PlanningEvent {
  return {
    id: 'e-1',
    date: '2026-12-20',
    endDate: '2026-12-20',
    type: 'tournament',
    tournamentFormat: 'futsal',
    team: 'E1',
    title: 'Tournoi de Noël',
    meetingTime: '08:30',
    startTime: '09:00',
    endTime: '17:00',
    location: 'Genech',
    notes: '',
    status: 'confirmed',
    ...overrides,
  }
}

function tournament(overrides: Partial<Tournament> = {}): Tournament {
  return {
    id: 't-1',
    name: 'Tournoi de Noël',
    team: 'E1',
    surface: 'indoor',
    address: '',
    city: 'Genech',
    location: 'Genech',
    startDate: '2026-12-20',
    endDate: '2026-12-20',
    periods: 1,
    minutesPerPeriod: 10,
    playersOnPitch: 5,
    convokedPlayers: [],
    finalRanking: '',
    createdAt: '2026-12-01T10:00:00.000Z',
    ...overrides,
  }
}

describe('lien avec l’Agenda', () => {
  it('compare les noms sans parenthèses, accents ni ponctuation', () => {
    expect(normalizedTournamentName('Tournoi de NOËL (U11) !')).toBe('tournoi de noel')
  })

  it('préfère l’événement du même nom, sinon le seul candidat aux mêmes dates', () => {
    const other = event({ id: 'e-2', title: 'Futsal de Templeuve' })
    expect(findTournamentPlanningEvent([other, event({ title: 'Tournoi de noel (U11)' })], tournament())?.id).toBe('e-1')
    expect(findTournamentPlanningEvent([other], tournament())?.id).toBe('e-2')
    expect(findTournamentPlanningEvent([other, event({ id: 'e-3', title: 'Autre' })], tournament())).toBeUndefined()
    expect(findTournamentPlanningEvent([event({ team: 'E2' })], tournament())).toBeUndefined()
    expect(findTournamentPlanningEvent([event({ type: 'match' })], tournament())).toBeUndefined()
  })

  it('ne propose d’importer que les tournois manquants pour au moins une équipe', () => {
    const both = event({ id: 'e-2', team: 'both' })
    const educators = event({ id: 'e-3', team: 'educators' })
    expect(getAgendaTournamentsToImport([event(), both, educators], []).map((item) => item.id)).toEqual(['e-1', 'e-2'])
    expect(getAgendaTournamentsToImport([event(), both], [tournament()]).map((item) => item.id)).toEqual(['e-2'])
    expect(getAgendaTournamentsToImport([both], [tournament({ team: 'both' })])).toEqual([])
  })

  it('crée un tournoi en lisant le format dans les notes, sinon selon la surface', () => {
    expect(tournamentFromAgendaEvent(event({ notes: '2 périodes de 15 min' }), 'E1', 'id', 'now')).toMatchObject({
      surface: 'indoor', periods: 2, minutesPerPeriod: 15, playersOnPitch: 5, city: 'Genech',
    })
    expect(tournamentFromAgendaEvent(event({ tournamentFormat: 'football8' }), 'both', 'id', 'now')).toMatchObject({
      surface: 'outdoor', team: 'both', periods: 2, minutesPerPeriod: 20, playersOnPitch: 8,
    })
  })

  it('cale les horaires de l’événement sur le premier match', () => {
    expect(getAgendaEventTimes(event(), '10:15')).toEqual({ startTime: '10:15', endTime: '17:00' })
    expect(getAgendaEventTimes(event({ endTime: '10:00' }), '10:15')).toEqual({ startTime: '10:15', endTime: '11:15' })
    expect(getAgendaEventTimes(event({ endTime: '20:00' }), '23:30')).toEqual({ startTime: '23:30', endTime: '23:59' })
    expect(getAgendaEventTimes(event({ endDate: '2026-12-21', endTime: '08:00' }), '10:15')).toEqual({ startTime: '10:15', endTime: '08:00' })
    expect(getAgendaEventTimes(event(), '')).toEqual({ startTime: '09:00', endTime: '17:00' })
  })

  it('repère le premier match par date puis par numéro', () => {
    const matches = [
      { id: 'b', date: '2026-12-21', matchNumber: 1 },
      { id: 'c', date: '2026-12-20', matchNumber: 2 },
      { id: 'a', date: '2026-12-20', matchNumber: 1 },
    ] as TournamentMatch[]
    expect(isFirstTournamentMatch({ matches }, 'a')).toBe(true)
    expect(isFirstTournamentMatch({ matches }, 'b')).toBe(false)
    expect(isFirstTournamentMatch({ matches: [] }, 'a')).toBe(false)
  })
})
