import { beforeEach, describe, expect, it, vi } from 'vitest'

const { ensureAuthenticatedSheetColumnCount, ensureAuthenticatedSheetTab, getAuthenticatedSheetRows, updateAuthenticatedSheetValues } = vi.hoisted(() => ({
  ensureAuthenticatedSheetColumnCount: vi.fn(),
  ensureAuthenticatedSheetTab: vi.fn(),
  getAuthenticatedSheetRows: vi.fn(),
  updateAuthenticatedSheetValues: vi.fn(),
}))

vi.mock('server-only', () => ({}))
vi.mock('@/lib/google-sheets', () => ({
  ensureAuthenticatedSheetColumnCount,
  ensureAuthenticatedSheetTab,
  getAuthenticatedSheetRows,
  updateAuthenticatedSheetValues,
}))

import { getPlayerJugglingSessions, savePlayerJugglingSession } from '@/lib/player-juggling-challenge'
import { challengeSeasonSessions, challengeSeasonStartYear, challengeSessionsForStyle, challengeTargetForStyle, type PlayerJugglingSession } from '@/lib/player-juggling-challenge-shared'

const LEGACY_HEADERS = ['Date', 'Saison', 'N° joueur', 'Joueur', 'Essai 1', 'Essai 2', 'Essai 3', 'Record séance', 'Objectif', 'Note', 'Enregistré par']
const HEADERS = [...LEGACY_HEADERS, 'Type de jonglage']

describe('player juggling challenge', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    ensureAuthenticatedSheetColumnCount.mockResolvedValue(undefined)
    ensureAuthenticatedSheetTab.mockResolvedValue(undefined)
    updateAuthenticatedSheetValues.mockResolvedValue(undefined)
  })

  it('uses July boundaries for the season', () => {
    expect(challengeSeasonStartYear('2026-06-30')).toBe(2025)
    expect(challengeSeasonStartYear('2026-07-01')).toBe(2026)
  })

  it('filters and sorts sessions within the current season', () => {
    const sessions: PlayerJugglingSession[] = [
      { date: '2026-09-10', playerNumber: 7, playerName: 'A', attempts: [40], sessionBest: 40, target: 50, jugglingStyle: 'Pied droit', note: '', recordedBy: 'coach' },
      { date: '2026-06-10', playerNumber: 7, playerName: 'A', attempts: [30], sessionBest: 30, target: 40, jugglingStyle: 'Libre', note: '', recordedBy: 'coach' },
      { date: '2026-10-12', playerNumber: 7, playerName: 'A', attempts: [55], sessionBest: 55, target: 60, jugglingStyle: 'Tête', note: '', recordedBy: 'coach' },
    ]

    expect(challengeSeasonSessions(sessions, '2026-11-29').map((session) => session.date)).toEqual([
      '2026-09-10',
      '2026-10-12',
    ])
  })

  it('keeps each juggling style goal and progress separate', () => {
    const sessions: PlayerJugglingSession[] = [
      { date: '2026-09-10', playerNumber: 7, playerName: 'A', attempts: [30], sessionBest: 30, target: 40, jugglingStyle: 'Pied droit', note: '', recordedBy: 'coach' },
      { date: '2026-10-12', playerNumber: 7, playerName: 'A', attempts: [55], sessionBest: 55, target: 60, jugglingStyle: 'Tête', note: '', recordedBy: 'coach' },
      { date: '2026-11-02', playerNumber: 7, playerName: 'A', attempts: [35], sessionBest: 35, target: 45, jugglingStyle: 'Pied droit', note: '', recordedBy: 'coach' },
    ]

    expect(challengeSessionsForStyle(sessions, 'Pied droit').map((session) => session.sessionBest)).toEqual([30, 35])
    expect(challengeTargetForStyle(sessions, 'Pied droit')).toBe(45)
    expect(challengeTargetForStyle(sessions, 'Pied gauche')).toBe(20)
  })

  it('reads valid sessions for one player and ignores malformed rows', async () => {
    getAuthenticatedSheetRows.mockResolvedValue({
      sheetTitle: '🎯 Défis joueurs',
      rows: [
        HEADERS,
        ['2026-09-10', '2026-2027', '7', 'Joueur A', '20', '35', '', '35', '50', 'Note', 'coach', 'Pied droit'],
        ['2026-09-10', '2026-2027', '8', 'Joueur B', '10', '', '', '10', '30', '', 'coach', 'Libre'],
        ['bad-date', '2026-2027', '7', 'Joueur A', '20', '', '', '20', '50', '', 'coach', 'Tête'],
      ],
    })

    await expect(getPlayerJugglingSessions(7)).resolves.toEqual([
      expect.objectContaining({ date: '2026-09-10', playerNumber: 7, sessionBest: 35, target: 50, attempts: [20, 35], jugglingStyle: 'Pied droit' }),
    ])
  })

  it('adds the style column to existing challenge sheets without changing old sessions', async () => {
    getAuthenticatedSheetRows.mockResolvedValue({
      sheetTitle: '🎯 Défis joueurs',
      rows: [
        LEGACY_HEADERS,
        ['2026-09-10', '2026-2027', '7', 'Joueur A', '20', '', '', '20', '50', '', 'coach'],
      ],
    })

    await expect(getPlayerJugglingSessions(7)).resolves.toEqual([
      expect.objectContaining({ date: '2026-09-10', jugglingStyle: null }),
    ])
    expect(ensureAuthenticatedSheetColumnCount).toHaveBeenCalledWith('🎯 Défis joueurs', 12)
    expect(updateAuthenticatedSheetValues).toHaveBeenCalledWith([
      { range: "'🎯 Défis joueurs'!L1", values: [['Type de jonglage']] },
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
      jugglingStyle: 'Pied gauche',
      note: 'Pied droit',
      recordedBy: 'coach',
    })).resolves.toMatchObject({ sessionBest: 35 })

    expect(updateAuthenticatedSheetValues).toHaveBeenCalledWith([
      {
        range: "'🎯 Défis joueurs'!A2:L2",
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
          'Pied gauche',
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
      jugglingStyle: 'Libre',
      note: '',
      recordedBy: 'coach',
    })).rejects.toThrow('Données du défi joueur invalides.')

    expect(updateAuthenticatedSheetValues).not.toHaveBeenCalled()
  })
})
