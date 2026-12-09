import { beforeEach, describe, expect, it, vi } from 'vitest'

const {
  ensureAuthenticatedSheetColumnCount,
  ensureAuthenticatedSheetTab,
  getAuthenticatedSheetRows,
  setAuthenticatedSheetDropdownValues,
  updateAuthenticatedSheetValues,
} = vi.hoisted(() => ({
  ensureAuthenticatedSheetColumnCount: vi.fn(),
  ensureAuthenticatedSheetTab: vi.fn(),
  getAuthenticatedSheetRows: vi.fn(),
  setAuthenticatedSheetDropdownValues: vi.fn(),
  updateAuthenticatedSheetValues: vi.fn(),
}))

vi.mock('server-only', () => ({}))
vi.mock('@/lib/google-sheets', () => ({
  ensureAuthenticatedSheetColumnCount,
  ensureAuthenticatedSheetTab,
  getAuthenticatedSheetRows,
  setAuthenticatedSheetDropdownValues,
  updateAuthenticatedSheetValues,
}))

import { deleteMatchDay, deleteMatchResult, getMatchResults, MATCH_TABS, writeMatchResult } from '@/lib/match-results'

function sheetRows(entries: Array<{ column: number; date: string; opponent: string }>) {
  const rows = Array.from({ length: 10 }, () => Array(40).fill(''))
  rows[1][0] = ''
  rows[1][1] = ''
  rows[2][1] = ''
  for (const { column, date, opponent } of entries) {
    rows[1][column] = opponent
    rows[2][column] = date
    rows[3][column] = 'Championnat'
  }
  rows[8][0] = '1'
  rows[8][1] = 'Joueur'
  rows[8][2] = 'Titulaire'
  rows[9][0] = '2'
  rows[9][1] = 'Joueuse'
  rows[9][2] = 'Remplaçant'
  return rows
}

describe('match deletion', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    ensureAuthenticatedSheetColumnCount.mockResolvedValue(undefined)
    ensureAuthenticatedSheetTab.mockResolvedValue(undefined)
    setAuthenticatedSheetDropdownValues.mockResolvedValue(undefined)
    updateAuthenticatedSheetValues.mockResolvedValue(undefined)
  })

  it('stores match time alongside venue and exposes it separately when reading', async () => {
    const rows = sheetRows([{ column: 2, date: '14/11/2026', opponent: 'Club' }])
    rows[4][2] = 'Domicile · 10:30'
    getAuthenticatedSheetRows.mockImplementation(async (tab: string) => ({
      sheetTitle: tab,
      rows: tab === MATCH_TABS.E1
        ? rows
        : tab === MATCH_TABS.E2
          ? sheetRows([{ column: 2, date: '14/11/2026', opponent: 'Autre club' }])
          : [],
    }))

    const results = await getMatchResults()
    expect(results.entries.find((entry) => entry.team === 'E1' && entry.slotColumn === 2)).toMatchObject({
      homeAway: 'Domicile',
      kickoffTime: '10:30',
    })
    expect(results.E1).toEqual([])

    getAuthenticatedSheetRows
      .mockResolvedValueOnce({
        sheetTitle: MATCH_TABS.E1,
        rows: sheetRows([{ column: 2, date: '21/11/2026', opponent: 'Club existant' }]),
      })
      .mockResolvedValueOnce({ sheetTitle: '⚽ Détails rendez-vous', rows: [] })
    await writeMatchResult({
      team: 'E1',
      date: '2026-11-14',
      opponent: 'Nouveau club',
      competition: 'Championnat',
      homeAway: 'Domicile',
      kickoffTime: '10:30',
      resultLabel: '',
      goalsFor: null,
      goalsAgainst: null,
    })
    expect(updateAuthenticatedSheetValues.mock.calls.flatMap(([updates]) => updates)).toContainEqual({
      range: "'⚽ Feuille de Match Equipe 1'!G5",
      values: [['Domicile']],
    })
    expect(updateAuthenticatedSheetValues.mock.calls.flatMap(([updates]) => updates)).toContainEqual({
      range: "'⚽ Détails rendez-vous'!A1:F1",
      values: [['Clé', 'Équipe', 'Date', 'Heure match', 'Heure rendez-vous', 'Adresse']],
    })
    expect(setAuthenticatedSheetDropdownValues).toHaveBeenCalledWith(
      MATCH_TABS.E1,
      5,
      expect.any(Array),
      ['Match gagné', 'Match gagné par forfait', 'Match nul', 'Match perdu', 'Annulé', 'Entraînement'],
    )
  })

  it('normalizes legacy result labels when reading the sheet', async () => {
    const rows = sheetRows([{ column: 2, date: '14/11/2026', opponent: 'Club' }])
    rows[3][2] = 'Championnat'
    rows[4][2] = 'Domicile'
    rows[5][2] = 'Perdu'
    rows[6][2] = '0'
    rows[7][2] = '2'
    getAuthenticatedSheetRows.mockImplementation(async (tab: string) => ({
      sheetTitle: tab,
      rows: tab === MATCH_TABS.E1
        ? rows
        : sheetRows([{ column: 2, date: '21/11/2026', opponent: 'Autre club' }]),
    }))

    const results = await getMatchResults()

    expect(results.entries.find((entry) => entry.team === 'E1' && entry.slotColumn === 2)).toMatchObject({
      resultLabel: 'Match perdu',
    })
    expect(results.E1[0]).toMatchObject({
      resultLabel: 'Match perdu',
      outcome: 'loss',
    })
  })

  it('clears match data and player roles from one slot', async () => {
    getAuthenticatedSheetRows.mockResolvedValue({
      sheetTitle: MATCH_TABS.E1,
      rows: sheetRows([{ column: 2, date: '14/11/2026', opponent: 'Club' }]),
    })

    await expect(deleteMatchResult({
      team: 'E1',
      date: '2026-11-14',
      slotColumn: 2,
    })).resolves.toMatchObject({ deletedMatches: 1 })

    const updates = updateAuthenticatedSheetValues.mock.calls[0][0]
    expect(updates).toContainEqual({ range: "'⚽ Feuille de Match Equipe 1'!C2", values: [['Adversaire']] })
    expect(updates).toContainEqual({ range: "'⚽ Feuille de Match Equipe 1'!C3", values: [['']] })
    expect(updates).toContainEqual({ range: "'⚽ Feuille de Match Equipe 1'!C9", values: [['']] })
    expect(updates).toContainEqual({ range: "'⚽ Feuille de Match Equipe 1'!D9:F9", values: [['', '', '']] })
    expect(updates).toContainEqual({ range: "'⚽ Feuille de Match Equipe 1'!C10", values: [['']] })
    expect(updates).toContainEqual({ range: "'⚽ Feuille de Match Equipe 1'!D10:F10", values: [['', '', '']] })
  })

  it('deletes all matches in a day from both teams and clears their saved details without clearing other dates', async () => {
    getAuthenticatedSheetRows
      .mockResolvedValueOnce({
        sheetTitle: MATCH_TABS.E1,
        rows: sheetRows([
          { column: 2, date: '14/11/2026', opponent: 'Club A' },
          { column: 6, date: '14/11/2026', opponent: 'Club B' },
        ]),
      })
      .mockResolvedValueOnce({
        sheetTitle: MATCH_TABS.E2,
        rows: sheetRows([
          { column: 2, date: '14/11/2026', opponent: 'Club C' },
          { column: 6, date: '21/11/2026', opponent: 'Club D' },
        ]),
      })
      .mockResolvedValueOnce({
        sheetTitle: '⚽ Détails rendez-vous',
        rows: [
          ['Clé', 'Équipe', 'Date', 'Heure match', 'Heure rendez-vous', 'Adresse'],
          ['E1|2026-11-14|2', 'E1', '2026-11-14', '10:00', '', 'Stade'],
          ['E2|2026-11-21|6', 'E2', '2026-11-21', '14:00', '', 'Autre stade'],
        ],
      })

    await expect(deleteMatchDay('2026-11-14')).resolves.toEqual({ deletedMatches: 3 })

    const updates = updateAuthenticatedSheetValues.mock.calls[0][0] as Array<{
      range: string
      values: string[][]
    }>
    expect(updates).toContainEqual({ range: "'⚽ Feuille de Match Equipe 1'!C3", values: [['']] })
    expect(updates).toContainEqual({ range: "'⚽ Feuille de Match Equipe 1'!G3", values: [['']] })
    expect(updates).toContainEqual({ range: "'⚽ Feuille de Match Equipe 2'!C3", values: [['']] })
    expect(updates).toContainEqual({ range: "'⚽ Détails rendez-vous'!A2:F2", values: [['', '', '', '', '', '']] })
    expect(updates.some((update) => update.range === "'⚽ Détails rendez-vous'!A3:F3")).toBe(false)
    expect(updates.some((update) => update.range === "'⚽ Feuille de Match Equipe 2'!G3")).toBe(false)
  })

  it('keeps whole-day deletion from clearing a match that already has a result', async () => {
    const playedMatch = sheetRows([{ column: 2, date: '14/11/2026', opponent: 'Club A' }])
    playedMatch[5][2] = 'Match perdu'
    playedMatch[6][2] = '0'
    playedMatch[7][2] = '2'
    getAuthenticatedSheetRows
      .mockResolvedValueOnce({ sheetTitle: MATCH_TABS.E1, rows: playedMatch })
      .mockResolvedValueOnce({
        sheetTitle: MATCH_TABS.E2,
        rows: sheetRows([{ column: 2, date: '14/11/2026', opponent: 'Club B' }]),
      })

    await expect(deleteMatchDay('2026-11-14')).rejects.toThrow('n’est plus en planification')
    expect(updateAuthenticatedSheetValues).not.toHaveBeenCalled()
  })

  it('does not write when the requested match no longer occupies its slot', async () => {
    getAuthenticatedSheetRows.mockResolvedValue({
      sheetTitle: MATCH_TABS.E1,
      rows: sheetRows([{ column: 2, date: '21/11/2026', opponent: 'Club' }]),
    })

    await expect(deleteMatchResult({
      team: 'E1',
      date: '2026-11-14',
      slotColumn: 2,
    })).rejects.toThrow('Le match a changé')
    expect(updateAuthenticatedSheetValues).not.toHaveBeenCalled()
  })

  it('deletes a played match and clears its saved details', async () => {
    const rows = sheetRows([{ column: 2, date: '14/11/2026', opponent: 'Club' }])
    rows[5][2] = 'Match gagné'
    rows[6][2] = '2'
    rows[7][2] = '1'
    getAuthenticatedSheetRows
      .mockResolvedValueOnce({ sheetTitle: MATCH_TABS.E1, rows })
      .mockResolvedValueOnce({
        sheetTitle: '⚽ Détails rendez-vous',
        rows: [
          ['Clé', 'Équipe', 'Date', 'Heure match', 'Heure rendez-vous', 'Adresse'],
          ['E1|2026-11-14|2', 'E1', '2026-11-14', '14:00', '', 'Adresse du stade'],
        ],
      })

    await expect(deleteMatchResult({
      team: 'E1',
      date: '2026-11-14',
      slotColumn: 2,
    })).resolves.toMatchObject({ deletedMatches: 1 })

    const updates = updateAuthenticatedSheetValues.mock.calls[0][0]
    expect(updates).toContainEqual({ range: "'⚽ Feuille de Match Equipe 1'!C6", values: [['']] })
    expect(updates).toContainEqual({ range: "'⚽ Feuille de Match Equipe 1'!C7", values: [['']] })
    expect(updates).toContainEqual({ range: "'⚽ Feuille de Match Equipe 1'!C8", values: [['']] })
    expect(updates).toContainEqual({ range: "'⚽ Détails rendez-vous'!A2:F2", values: [['', '', '', '', '', '']] })
  })

  it('keeps an existing fixture in its stable slotColumn even when an earlier slot is empty', async () => {
    const rows = sheetRows([{ column: 6, date: '14/11/2026', opponent: 'Club B' }])
    rows[8][7] = '25'
    getAuthenticatedSheetRows.mockResolvedValueOnce({
      sheetTitle: MATCH_TABS.E1,
      rows,
    })

    const saved = await writeMatchResult({
      team: 'E1',
      slotColumn: 6,
      date: '2026-11-14',
      opponent: 'Club B Modifié',
      competition: 'Championnat',
      homeAway: 'Domicile',
      kickoffTime: '',
      resultLabel: '',
      goalsFor: null,
      goalsAgainst: null,
    })

    expect(saved.slotColumn).toBe(6)
    const updates = updateAuthenticatedSheetValues.mock.calls[0][0]
    expect(updates).toContainEqual({ range: "'⚽ Feuille de Match Equipe 1'!G2", values: [['Club B Modifié']] })
    expect(updates.some((update: { range: string }) => update.range.startsWith("'⚽ Feuille de Match Equipe 1'!C"))).toBe(false)
  })
})
