import { describe, expect, it } from 'vitest'
import {
  formatClock,
  isLiveMatchNetworkError,
  isOfficialLineup,
  isTournamentLiveContext,
  playerName,
  sameNumberSet,
} from '@/lib/live-match-console-helpers'

describe('playerName', () => {
  const players = [{ number: 7, firstName: 'Léo', lastName: 'Martin', position: null, transferStatus: null }]

  it('affiche le prénom et le nom du joueur', () => {
    expect(playerName(players, 7)).toBe('Léo Martin')
  })

  it('retombe sur le numéro pour un joueur inconnu', () => {
    expect(playerName(players, 12)).toBe('N° 12')
  })
})

describe('isOfficialLineup', () => {
  it('accepte une composition valide', () => {
    expect(isOfficialLineup({ starters: [1, 2, 3], substitutes: [4] })).toBe(true)
  })

  it('refuse une composition sans titulaire, avec plus de 8 titulaires ou des doublons', () => {
    expect(isOfficialLineup({ starters: [], substitutes: [4] })).toBe(false)
    expect(isOfficialLineup({ starters: [1, 2, 3, 4, 5, 6, 7, 8, 9], substitutes: [] })).toBe(false)
    expect(isOfficialLineup({ starters: [1, 2], substitutes: [2] })).toBe(false)
    expect(isOfficialLineup({ starters: [1, 0], substitutes: [] })).toBe(false)
    expect(isOfficialLineup(null)).toBe(false)
    expect(isOfficialLineup([1, 2])).toBe(false)
  })
})

describe('sameNumberSet', () => {
  it('compare sans tenir compte de l’ordre', () => {
    expect(sameNumberSet([1, 2, 3], [3, 1, 2])).toBe(true)
    expect(sameNumberSet([1, 2], [1, 2, 3])).toBe(false)
    expect(sameNumberSet([1, 2], [1, 4])).toBe(false)
  })
})

describe('isTournamentLiveContext', () => {
  const context = {
    id: 't1',
    name: 'Tournoi de Noël',
    surface: 'indoor',
    playersOnPitch: 5,
    periods: 1,
    minutesPerPeriod: 10,
    matchNumber: 2,
    previousPlayerTotals: [],
  }

  it('accepte un contexte de tournoi complet', () => {
    expect(isTournamentLiveContext(context)).toBe(true)
  })

  it('refuse un format de terrain ou une surface inconnus', () => {
    expect(isTournamentLiveContext({ ...context, playersOnPitch: 7 })).toBe(false)
    expect(isTournamentLiveContext({ ...context, surface: 'herbe' })).toBe(false)
    expect(isTournamentLiveContext({ ...context, periods: 4 })).toBe(false)
    expect(isTournamentLiveContext({ ...context, previousPlayerTotals: undefined })).toBe(false)
  })
})

describe('formatClock', () => {
  it('affiche minutes et secondes sur deux chiffres', () => {
    expect(formatClock(0)).toBe('00:00')
    expect(formatClock(65)).toBe('01:05')
    expect(formatClock(3600)).toBe('60:00')
  })
})

describe('isLiveMatchNetworkError', () => {
  it('considère toute erreur comme réseau quand l’appareil est hors-ligne', () => {
    expect(isLiveMatchNetworkError(new Error('Refusé'), false)).toBe(true)
  })

  it('reconnaît les échecs de fetch', () => {
    expect(isLiveMatchNetworkError(new TypeError('Load failed'), true)).toBe(true)
    expect(isLiveMatchNetworkError(new Error('Failed to fetch'), true)).toBe(true)
    expect(isLiveMatchNetworkError(new Error('NetworkError when attempting to fetch resource.'), true)).toBe(true)
  })

  it('laisse passer les refus du serveur, qui doivent s’afficher', () => {
    expect(isLiveMatchNetworkError(new Error('Termine le chronomètre avant de valider le match.'), true)).toBe(false)
  })
})
