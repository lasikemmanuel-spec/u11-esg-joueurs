import { beforeEach, describe, expect, it, vi } from 'vitest'

const { ensureAuthenticatedSheetTab, getAuthenticatedSheetRows, updateAuthenticatedSheetValues } = vi.hoisted(() => ({
  ensureAuthenticatedSheetTab: vi.fn(),
  getAuthenticatedSheetRows: vi.fn(),
  updateAuthenticatedSheetValues: vi.fn(),
}))

vi.mock('server-only', () => ({}))
vi.mock('@/lib/google-sheets', () => ({
  ensureAuthenticatedSheetTab,
  getAuthenticatedSheetRows,
  updateAuthenticatedSheetValues,
}))

import { getPlayerJugglingSessions, savePlayerJugglingSession } from '@/lib/player-juggling-challenge'
import { challengeSeasonSessions, challengeSeasonStartYear } from '@/lib/player-juggling-challenge-shared'

const HEADERS = ['Date', 'Saison', 'N° joueur', 'Joueur', 'Essai 1', 'Essai 2', 'Essai 3', 'Record séance', 'Objectif', 'Note', 'Enregistré par']

describe('player juggling challenge', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    ensureAuthenticatedSheetTab.mockResolvedValue(undefined)
    updateAuthenticatedSheetValues.mockResolvedValue(undefined)
  })

  it('uses July boundaries for the season', () => {
    expect(challengeSeasonStartYear('2026-06-30')).toBe(2025)
    expect(challengeSeasonStartYear('2026-07-01')).toBe(2026)
  })

  it('filters and sorts sessions within the current season', () => {
    const sessions = [
      { date: '2026-09-10', playerNumber: 7, playerName: 'A', attempts: [40], sessionBest: 40, target: 50, note: '', recordedBy: 'coach' },
      { date: '2026-06-10', playerNumber: 7, playerName: 'A', attempts: [30], sessionBest: 30, target: 40, note: '', recordedBy: 'coach' },
      { date: '2026-10-12', playerNumber: 7, playerName: 'A', attempts: [55], sessionBest: 55, target: 60, note: '', recordedBy: 'coach' },
    ]

    expect(challengeSeasonSessions(sessions, '2026-11-29').map((session) => session.date)).toEqual([
      '2026-09-10',
      '2026-10-12',
    ])
  })

  it('reads valid sessions for one player and ignores malformed rows', async () => {
    getAuthenticatedSheetRows.mockResolvedValue({
      sheetTitle: '🎯 Défis joueurs',
      rows: [
        HEADERS,
        ['2026-09-10', '2026-2027', '7', 'Joueur A', '20', '35', '', '35', '50', 'Pied droit', 'coach'],
        ['2026-09-10', '2026-2027', '8', 'Joueur B', '10', '', '', '10', '30', '', 'coach'],
        ['bad-date', '2026-2027', '7', 'Joueur A', '20', '', '', '20', '50', '', 'coach'],
      ],
    })

    await expect(getPlayerJugglingSessions(7)).resolves.toEqual([
      expect.objectContaining({ date: '2026-09-10', playerNumber: 7, sessionBest: 35, target: 50, attempts: [20, 35] }),
    ])
  })

  it('adds a validated session to the next sheet row', async () => {
    getAuthenticatedSheetRows.mockResolvedValue({
      sheetTitle: '🎯 Défis joueurs',
      rows: [HEADERS],
    })

    await expect(savePlayerJugglingSession({
      playerNumber: 7,
      playerName: 'Joueur A',
      date: '2026-11-29',
      attempts: [20, 35, 28],
      target: 50,
      note: 'Pied droit',
      recordedBy: 'coach',
    })).resolves.toMatchObject({ sessionBest: 35 })

    expect(updateAuthenticatedSheetValues).toHaveBeenCalledWith([
      {
        range: "'🎯 Défis joueurs'!A2:K2",
        values: [[
          '2026-11-29',
          '2026-2027',
          '7',
          'Joueur A',
          '20',
          '35',
          '28',
          '35',
          '50',
          'Pied droit',
          'coach',
        ]],
      },
    ])
  })

  it('rejects invalid attempts before writing the sheet', async () => {
    getAuthenticatedSheetRows.mockResolvedValue({
      sheetTitle: '🎯 Défis joueurs',
      rows: [HEADERS],
    })

    await expect(savePlayerJugglingSession({
      playerNumber: 7,
      playerName: 'Joueur A',
      date: '2026-11-29',
      attempts: [1001],
      target: 50,
      note: '',
      recordedBy: 'coach',
    })).rejects.toThrow('Données du défi joueur invalides.')

    expect(updateAuthenticatedSheetValues).not.toHaveBeenCalled()
  })
})
