import { describe, expect, it } from 'vitest'
import {
  applyLineupToEntries,
  buildInitialPlayerEntries,
  buildMatchPayload,
  collectPlayerStats,
  countStarters,
  isDrawScore,
  type MatchFormFields,
  type PlayerMatchEntry,
} from '@/lib/tournament-match-form'

function entries(values: Record<number, Partial<PlayerMatchEntry>>) {
  return new Map(Object.entries(values).map(([number, entry]) => [
    Number(number),
    { goals: 0, assists: 0, minutes: 0, played: true, starter: false, ...entry },
  ]))
}

function fields(overrides: Partial<MatchFormFields> = {}): MatchFormFields {
  return {
    team: 'E1',
    date: '2026-12-20',
    stage: 'Poule',
    kickoffTime: '09:30',
    opponent: 'Templeuve',
    periods: 1,
    minutesPerPeriod: '10',
    hasResult: true,
    goalsFor: '2',
    goalsAgainst: '1',
    hasShootout: false,
    shootoutFor: '0',
    shootoutAgainst: '0',
    isLiveRecorded: false,
    editLiveStats: false,
    playersOnPitch: 5,
    lineupLocked: false,
    entries: new Map(),
    ...overrides,
  }
}

describe('lignes joueurs au départ', () => {
  it('coche tous les convoqués pour un nouveau match', () => {
    expect([...buildInitialPlayerEntries([4, 7], null).entries()]).toEqual([
      [4, { goals: 0, assists: 0, minutes: 0, played: true, starter: false }],
      [7, { goals: 0, assists: 0, minutes: 0, played: true, starter: false }],
    ])
  })

  it('reprend qui a joué et les statistiques d’un match déjà saisi', () => {
    const map = buildInitialPlayerEntries([4, 7, 10], {
      playedPlayers: [4],
      starters: [12],
      substitutes: [],
      players: [{ number: 4, goals: 2, assists: 1, minutes: 10 }],
    })

    expect(map.get(4)).toEqual({ goals: 2, assists: 1, minutes: 10, played: true, starter: false })
    expect(map.get(7)?.played).toBe(false)
    expect(map.get(12)).toMatchObject({ played: true, starter: true })
  })

  it('applique la composition du match précédent', () => {
    const map = applyLineupToEntries(entries({ 4: { goals: 1 }, 7: {}, 9: {} }), { starters: [4], substitutes: [9, 12] })

    expect([...map.entries()].filter(([, entry]) => entry.played).map(([number, entry]) => [number, entry.starter])).toEqual([
      [4, true], [9, false], [12, false],
    ])
    expect(map.get(4)?.goals).toBe(1)
    expect(countStarters(map)).toBe(1)
  })
})

describe('statistiques envoyées', () => {
  it('garde les joueurs qui ont joué, et les stats des seuls joueurs décisifs', () => {
    expect(collectPlayerStats(entries({
      4: { goals: 1 },
      7: {},
      9: { played: false },
      10: { played: false, assists: 1 },
    }))).toEqual({
      playedPlayers: [4, 7, 10],
      starters: [],
      substitutes: [],
      players: [
        { number: 4, minutes: 0, goals: 1, assists: 0 },
        { number: 10, minutes: 0, goals: 0, assists: 1 },
      ],
    })
  })
})

describe('composition envoyée', () => {
  it('sépare titulaires et remplaçants parmi les joueurs qui ont joué', () => {
    expect(collectPlayerStats(entries({
      4: { starter: true },
      7: {},
      9: { played: false, starter: true },
    }))).toMatchObject({ playedPlayers: [4, 7], starters: [4], substitutes: [7] })
  })

  it('refuse plus de titulaires que de joueurs sur le terrain', () => {
    const starters = entries({ 1: { starter: true }, 2: { starter: true }, 3: { starter: true } })

    expect(buildMatchPayload(fields({ playersOnPitch: 2, entries: starters }))).toEqual({
      error: 'Maximum 2 titulaires sur le terrain pour ce tournoi.',
    })
    expect(buildMatchPayload(fields({ entries: starters }))).toEqual({
      payload: expect.objectContaining({ starters: [1, 2, 3], substitutes: [] }),
    })
  })

  it('n’envoie pas la composition d’un direct lancé, qui garde la sienne', () => {
    const lineup = entries({ 1: { starter: true }, 2: { starter: true }, 3: { starter: true }, 4: {} })
    const result = buildMatchPayload(fields({ playersOnPitch: 2, lineupLocked: true, entries: lineup }))

    expect(result).toEqual({ payload: expect.objectContaining({ playedPlayers: [1, 2, 3, 4] }) })
    expect('payload' in result && 'starters' in result.payload).toBe(false)
    expect('payload' in result && 'substitutes' in result.payload).toBe(false)
  })
})

describe('vérification du formulaire de match', () => {
  it.each([
    ['sans adversaire', { opponent: '  ' }, 'Indique le nom de l’adversaire.'],
    ['avec une durée de 0 minute', { minutesPerPeriod: '0' }, 'La durée par période doit être comprise entre 1 et 60 minutes.'],
    ['avec un score négatif', { goalsAgainst: '-1' }, 'Le score doit être un nombre entier positif.'],
    ['avec plus de buts joueurs que le score', { goalsFor: '1', entries: entries({ 4: { goals: 2 } }) }, 'Tu as attribué 2 buts aux joueurs alors que le score ESG est 1.'],
  ])('refuse un match %s', (_label, override, error) => {
    expect(buildMatchPayload(fields(override))).toEqual({ error })
  })

  it('prépare l’envoi avec la phase par défaut et sans score quand le résultat n’est pas saisi', () => {
    const result = buildMatchPayload(fields({ stage: ' ', hasResult: false, goalsFor: 'abc' }))

    expect(result).toEqual({
      payload: expect.objectContaining({ stage: 'Poule', goalsFor: null, goalsAgainst: null, shootout: null, editStats: true }),
    })
    expect('payload' in result && 'matchId' in result.payload).toBe(false)
  })

  it('n’envoie les tirs au but qu’en cas de match nul', () => {
    const draw = buildMatchPayload(fields({ goalsFor: '1', goalsAgainst: '1', hasShootout: true, shootoutFor: '4', shootoutAgainst: '3' }))
    const win = buildMatchPayload(fields({ hasShootout: true, shootoutFor: '4', shootoutAgainst: '3' }))

    expect('payload' in draw && draw.payload.shootout).toEqual({ goalsFor: 4, goalsAgainst: 3 })
    expect('payload' in win && win.payload.shootout).toBeNull()
  })

  it('garde les statistiques du direct tant que l’éducateur ne demande pas à les corriger', () => {
    const result = buildMatchPayload(fields({ matchId: 'm-1', isLiveRecorded: true }))

    expect(result).toEqual({ payload: expect.objectContaining({ matchId: 'm-1', editStats: false }) })
  })

  it('reconnaît un match nul seulement quand le résultat est saisi', () => {
    expect(isDrawScore({ hasResult: true, goalsFor: '2', goalsAgainst: '2' })).toBe(true)
    expect(isDrawScore({ hasResult: false, goalsFor: '2', goalsAgainst: '2' })).toBe(false)
    expect(isDrawScore({ hasResult: true, goalsFor: '', goalsAgainst: '' })).toBe(false)
  })
})
