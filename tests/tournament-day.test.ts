import { normalizePlayerTeams, squadForTeam } from '@/lib/tournaments-shared'
import { describe, expect, it } from 'vitest'
import { buildTournamentSummaryMessage, findNextMatch, getMatchState, proposeLineup } from '@/lib/tournament-day'
import type { TournamentMatchProgress } from '@/lib/tournaments-shared'

function match(overrides: Partial<TournamentMatchProgress> = {}): TournamentMatchProgress {
  return {
    id: 'm-1', tournamentId: 't-1', matchNumber: 1, date: '2026-12-27', team: 'E1', slotColumn: 0,
    stage: 'Poule', kickoffTime: '09:30', opponent: 'Templeuve', periods: 1, minutesPerPeriod: 8,
    resultLabel: 'À jouer', goalsFor: null, goalsAgainst: null, shootout: null, starters: [], substitutes: [],
    playedPlayers: [], elapsedSeconds: 0, mode: 'pending', isLiveInProgress: false, isLiveAwaitingValidation: false,
    players: [], ...overrides,
  }
}

const player = (number: number, minutes: number, goals = 0, assists = 0) => ({ number, minutes, goals, assists })
const finished = { goalsFor: 2, goalsAgainst: 1, resultLabel: 'Victoire', starters: [1, 2], substitutes: [3] }

describe('getMatchState', () => {
  it('signale un score saisi sans temps de jeu, ou un titulaire sans temps', () => {
    expect(getMatchState(match(finished))).toBe('missingTime')
    expect(getMatchState(match({ ...finished, players: [player(1, 8), player(2, 0)] }))).toBe('missingTime')
  })

  it('accepte un remplaçant resté sur le banc', () => {
    expect(getMatchState(match({ ...finished, players: [player(1, 8), player(2, 8), player(3, 0)] }))).toBe('done')
  })

  it('distingue le direct en cours, à valider et à jouer', () => {
    expect(getMatchState(match({ isLiveInProgress: true }))).toBe('live')
    expect(getMatchState(match({ isLiveInProgress: true, isLiveAwaitingValidation: true }))).toBe('toValidate')
    expect(getMatchState(match())).toBe('upcoming')
  })
})

describe('findNextMatch', () => {
  it('prend le premier match à jouer, en ignorant les jours passés', () => {
    const matches = [match({ id: 'old', date: '2026-12-20' }), match({ id: 'b', matchNumber: 3 }), match({ id: 'a', matchNumber: 2 })]
    expect(findNextMatch(matches, '2026-12-27')?.id).toBe('a')
  })

  it('donne la priorité au direct en cours', () => {
    const matches = [match({ id: 'a' }), match({ id: 'live', matchNumber: 2, isLiveInProgress: true })]
    expect(findNextMatch(matches, '2026-12-27')?.id).toBe('live')
  })
})

describe('proposeLineup', () => {
  const tournament = {
    team: 'E1' as const, surface: 'indoor' as const, playersOnPitch: 5 as const,
    convokedPlayers: [1, 2, 3, 4, 5, 6, 7],
    playerTotals: [1, 2, 3, 4, 5, 6, 7].map((number) => ({ ...player(number, 10 - number), targetMinutes: 0 })),
  }

  it('fait commencer les moins utilisés', () => {
    expect(proposeLineup(tournament)).toEqual({ starters: [7, 6, 5, 4, 3], substitutes: [2, 1] })
  })

  it('ne propose rien pour un groupe E1 + E2 ou un groupe trop grand', () => {
    expect(proposeLineup({ ...tournament, team: 'both' })).toBeNull()
    expect(proposeLineup({ ...tournament, convokedPlayers: [1, 2, 3, 4, 5, 6, 7, 8, 9] })).toBeNull()
  })
})

describe('buildTournamentSummaryMessage', () => {
  const nameOf = (number: number) => (number === 1 ? 'Adam' : 'Tom')

  it('résume les matchs terminés sans les temps de jeu', () => {
    const message = buildTournamentSummaryMessage({
      name: 'Tournoi de Test', startDate: '2026-12-27', finalRanking: '3e',
      matches: [
        match({ ...finished, players: [player(1, 8, 2), player(2, 8, 0, 1)] }),
        match({ id: 'next', matchNumber: 2, opponent: 'Cysoing' }),
      ],
    }, nameOf)
    expect(message).toContain('Bilan : 1 victoire, 0 nul, 0 défaite')
    expect(message).toContain('✅ Poule – Templeuve : 2 – 1')
    expect(message).toContain('Buteurs : Adam ×2')
    expect(message).toContain('Passeurs : Tom')
    expect(message).toContain('Classement : *3e*')
    expect(message).not.toContain('Cysoing')
    expect(message).not.toContain('min')
  })

  it('reste vide tant qu’aucun match n’est joué', () => {
    expect(buildTournamentSummaryMessage({ name: 'T', startDate: '2026-12-27', finalRanking: '', matches: [match()] }, nameOf)).toBe('')
  })
})

describe('groupe E1 + E2', () => {
  const group = {
    team: 'both' as const,
    convokedPlayers: [1, 2, 3, 4],
    playerTeams: { 1: 'E1' as const, 2: 'E2' as const, 3: 'E2' as const },
  }

  it('ne garde que les joueurs de l’équipe du match', () => {
    expect(squadForTeam(group, 'E1')).toEqual([1])
    expect(squadForTeam(group, 'E2')).toEqual([2, 3])
  })

  it('propose tout le groupe tant que personne n’est réparti', () => {
    expect(squadForTeam({ ...group, playerTeams: {} }, 'E2')).toEqual([1, 2, 3, 4])
  })

  it('ignore les affectations des joueurs non convoqués', () => {
    expect(normalizePlayerTeams({ 1: 'E1', 2: 'E3', 9: 'E2' }, [1, 2])).toEqual({ 1: 'E1' })
  })
})

describe('joueurs dans les deux équipes', () => {
  it('propose le joueur pour E1 comme pour E2', () => {
    const group = { team: 'both' as const, convokedPlayers: [1, 2, 3], playerTeams: { 1: 'both' as const, 2: 'E1' as const, 3: 'E2' as const } }
    expect(squadForTeam(group, 'E1')).toEqual([1, 2])
    expect(squadForTeam(group, 'E2')).toEqual([1, 3])
  })
})
