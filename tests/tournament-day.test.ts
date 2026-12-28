import { cycleLineup, initialLineup } from '@/lib/tournament-day'
import { requiredSquad } from '@/lib/tournaments-shared'
import { describe, expect, it } from 'vitest'
import { buildTournamentSummaryMessage, findNextMatch, getMatchState, needsPlayingTime, proposeLineup } from '@/lib/tournament-day'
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
  it('n’impose aucun joueur à la compo d’un match', () => {
    expect(requiredSquad({ team: 'both', convokedPlayers: [1, 2] })).toEqual([])
    expect(requiredSquad({ team: 'E1', convokedPlayers: [1, 2] })).toEqual([1, 2])
  })
})

describe('compo d’un match', () => {
  const empty = { starters: [], substitutes: [] }

  it('passe de titulaire à banc puis retire le joueur', () => {
    const starter = cycleLineup(empty, 1, 5, false)
    expect(starter).toEqual({ starters: [1], substitutes: [] })
    const bench = cycleLineup(starter, 1, 5, false)
    expect(bench).toEqual({ starters: [], substitutes: [1] })
    expect(cycleLineup(bench, 1, 5, false)).toEqual(empty)
  })

  it('met sur le banc quand le terrain est complet', () => {
    expect(cycleLineup({ starters: [1], substitutes: [] }, 2, 1, false)).toEqual({ starters: [1], substitutes: [2] })
  })

  it('garde un convoqué imposé entre terrain et banc', () => {
    expect(cycleLineup({ starters: [], substitutes: [1] }, 1, 5, true)).toEqual({ starters: [1], substitutes: [] })
  })

  it('reprend les joueurs déjà indiqués pour le match', () => {
    expect(initialLineup({ ...empty, playedPlayers: [3, 4, 5] }, [], 2)).toEqual({ starters: [3, 4], substitutes: [5] })
  })
})

describe('needsPlayingTime', () => {
  it('signale seulement un retard de plus d’une minute', () => {
    expect(needsPlayingTime({ minutes: 0, targetMinutes: 8 })).toBe(true)
    expect(needsPlayingTime({ minutes: 7, targetMinutes: 8 })).toBe(false)
    expect(needsPlayingTime({ minutes: 12, targetMinutes: 8 })).toBe(false)
    expect(needsPlayingTime({ minutes: 0, targetMinutes: 0 })).toBe(false)
  })
})
