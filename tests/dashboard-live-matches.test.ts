import { describe, expect, it } from 'vitest'
import {
  isActiveLiveMatch,
  isActiveTournamentLiveMatch,
  isSameSheetMatch,
  livePhaseLabel,
  toTournamentLiveTarget,
  tournamentTargetToMatchEntry,
} from '@/lib/dashboard-live-matches'
import type { MatchSheetEntry } from '@/lib/match-results'
import type { ActiveTournamentLiveMatch } from '@/lib/tournaments-shared'

const sheetMatch: MatchSheetEntry = {
  team: 'E1',
  slotColumn: 3,
  date: '2026-12-20',
  opponent: 'Templeuve',
  competition: 'Plateau',
  homeAway: 'Domicile',
  kickoffTime: '10:00',
  resultLabel: '',
  goalsFor: null,
  goalsAgainst: null,
}

const tournamentMatch: ActiveTournamentLiveMatch = {
  kind: 'tournament',
  tournamentId: 't-1',
  matchId: 'm-2',
  tournamentName: 'Tournoi de Noël',
  stage: 'Poule',
  location: 'Salle des sports, Genech',
  surface: 'indoor',
  playersOnPitch: 5,
  periods: 1,
  minutesPerPeriod: 10,
  matchNumber: 2,
  date: '2026-12-20',
  team: 'E2',
  opponent: 'Cysoing',
  kickoffTime: '14:30',
  phase: 'firstHalf',
}

describe('directs reçus du serveur', () => {
  it('accepte un direct du calendrier en cours ou à valider', () => {
    expect(isActiveLiveMatch({ match: sheetMatch, phase: 'halftime' })).toBe(true)
    expect(isActiveLiveMatch({ match: sheetMatch, phase: 'finished' })).toBe(true)
  })

  it.each([
    ['une phase inconnue', { match: sheetMatch, phase: 'ready' }],
    ['un match incomplet', { match: { ...sheetMatch, slotColumn: 1.5 }, phase: 'firstHalf' }],
    ['un score invalide', { match: { ...sheetMatch, goalsFor: '2' }, phase: 'firstHalf' }],
    ['une liste', [sheetMatch]],
    ['rien', null],
  ])('refuse %s', (_label, value) => {
    expect(isActiveLiveMatch(value)).toBe(false)
  })

  it('reconnaît un direct de tournoi et refuse le reste', () => {
    expect(isActiveTournamentLiveMatch(tournamentMatch)).toBe(true)
    expect(isActiveTournamentLiveMatch({ ...tournamentMatch, kind: 'match' })).toBe(false)
    expect(isActiveTournamentLiveMatch({ ...tournamentMatch, team: 'E3' })).toBe(false)
    expect(isActiveTournamentLiveMatch({ ...tournamentMatch, phase: 'ready' })).toBe(false)
  })
})

describe('reprise d’un direct de tournoi', () => {
  it('reprend le match sans imposer de composition', () => {
    const target = toTournamentLiveTarget(tournamentMatch)

    expect(target).toMatchObject({ tournamentId: 't-1', matchId: 'm-2', team: 'E2', starters: [], substitutes: [] })
    expect(target).not.toHaveProperty('kind')
    expect(target).not.toHaveProperty('phase')
  })

  it('présente le match au direct comme un match sur terrain neutre', () => {
    expect(tournamentTargetToMatchEntry(toTournamentLiveTarget(tournamentMatch))).toEqual({
      team: 'E2',
      slotColumn: 0,
      date: '2026-12-20',
      opponent: 'Cysoing',
      competition: 'Tournoi de Noël',
      homeAway: 'Terrain neutre',
      kickoffTime: '14:30',
      venueAddress: 'Salle des sports, Genech',
      resultLabel: '',
      goalsFor: null,
      goalsAgainst: null,
    })
  })
})

describe('raccourcis des directs', () => {
  it.each([
    ['firstHalf', 'Reprendre le direct'],
    ['thirdPeriod', 'Reprendre le direct'],
    ['halftime', 'Reprendre après la pause'],
    ['secondHalftime', 'Reprendre après la pause'],
    ['finished', 'Récapitulatif à valider'],
  ] as const)('propose « %s » → %s', (phase, label) => {
    expect(livePhaseLabel(phase)).toBe(label)
  })

  it('identifie un match du calendrier par équipe, colonne et date', () => {
    expect(isSameSheetMatch(sheetMatch, { team: 'E1', slotColumn: 3, date: '2026-12-20' })).toBe(true)
    expect(isSameSheetMatch(sheetMatch, { team: 'E2', slotColumn: 3, date: '2026-12-20' })).toBe(false)
    expect(isSameSheetMatch(sheetMatch, { team: 'E1', slotColumn: 4, date: '2026-12-20' })).toBe(false)
  })
})
