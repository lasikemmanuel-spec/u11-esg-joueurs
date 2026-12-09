import { beforeEach, describe, expect, it, vi } from 'vitest'

const {
  ensureAuthenticatedSheetColumnCount,
  getAuthenticatedSheetRows,
  updateAuthenticatedSheetValues,
} = vi.hoisted(() => ({
  ensureAuthenticatedSheetColumnCount: vi.fn(),
  getAuthenticatedSheetRows: vi.fn(),
  updateAuthenticatedSheetValues: vi.fn(),
}))

vi.mock('server-only', () => ({}))
vi.mock('@/lib/google-sheets', () => ({
  ensureAuthenticatedSheetColumnCount,
  getAuthenticatedSheetRows,
  updateAuthenticatedSheetValues,
}))

import { saveTrainingAttendance } from '@/lib/training-attendance'

function attendanceRows() {
  return [
    ['', '', '', '', '', ''],
    ['', 'Numéro', 'Séance 3 (10/11/2026)', 'Séance 4 (13/11/2026)', 'Séance 5', 'Séance 6'],
    ['', '7', '', '', '', ''],
    ['', '8', '', '', '', ''],
  ]
}

describe('saveTrainingAttendance', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    ensureAuthenticatedSheetColumnCount.mockResolvedValue(undefined)
    updateAuthenticatedSheetValues.mockResolvedValue(undefined)
    getAuthenticatedSheetRows.mockResolvedValue({
      sheetTitle: '📅 Présences Entraînement',
      rows: attendanceRows(),
    })
  })

  it('uses the first empty numbered session column', async () => {
    await saveTrainingAttendance('2026-11-20', [{ number: 7, status: 'P' }])

    expect(updateAuthenticatedSheetValues).toHaveBeenCalledWith([
      { range: "'📅 Présences Entraînement'!E2", values: [['Séance 5 (20/11/2026)']] },
      { range: "'📅 Présences Entraînement'!E3", values: [['P']] },
    ])
    expect(ensureAuthenticatedSheetColumnCount).toHaveBeenCalledWith('📅 Présences Entraînement', 5)
  })

  it('does not reuse a numbered session column that already has attendance', async () => {
    const rows = attendanceRows()
    rows[3][4] = 'AJ'
    getAuthenticatedSheetRows.mockResolvedValue({
      sheetTitle: '📅 Présences Entraînement',
      rows,
    })

    await saveTrainingAttendance('2026-11-20', [{ number: 7, status: 'P' }])

    expect(updateAuthenticatedSheetValues).toHaveBeenCalledWith([
      { range: "'📅 Présences Entraînement'!F2", values: [['Séance 6 (20/11/2026)']] },
      { range: "'📅 Présences Entraînement'!F3", values: [['P']] },
    ])
  })

  it('saves a December session in the December columns even when November has an empty column', async () => {
    getAuthenticatedSheetRows.mockResolvedValue({
      sheetTitle: '📅 Présences Entraînement',
      rows: [
        ['', '', '', '', '', '', ''],
        ['', '', 'NOVEMBRE', '', 'DÉCEMBRE', '', 'TOTAL ANNÉE'],
        ['', 'Numéro', 'Séance 1 (20/11/2026)', 'Séance 2', 'Séance 1', 'Séance 2', ''],
        ['', '7', 'P', '', '', '', ''],
        ['', '8', 'P', '', '', '', ''],
      ],
    })

    await saveTrainingAttendance('2026-12-04', [{ number: 7, status: 'P' }])

    expect(updateAuthenticatedSheetValues).toHaveBeenCalledWith([
      { range: "'📅 Présences Entraînement'!E3", values: [['Séance 1 (04/12/2026)']] },
      { range: "'📅 Présences Entraînement'!E4", values: [['P']] },
    ])
  })

  it('does not save a December session in another month when December has no free session column', async () => {
    getAuthenticatedSheetRows.mockResolvedValue({
      sheetTitle: '📅 Présences Entraînement',
      rows: [
        ['', '', '', '', '', ''],
        ['', '', 'NOVEMBRE', '', 'DÉCEMBRE', 'TOTAL ANNÉE'],
        ['', 'Numéro', 'Séance 1 (20/11/2026)', 'Séance 2', 'TOT', ''],
        ['', '7', 'P', '', '', ''],
        ['', '8', 'P', '', '', ''],
      ],
    })

    await expect(
      saveTrainingAttendance('2026-12-04', [{ number: 7, status: 'P' }]),
    ).rejects.toThrow('Aucune colonne de séance disponible pour décembre')
    expect(updateAuthenticatedSheetValues).not.toHaveBeenCalled()
  })

  it('updates the existing column when the date is already present', async () => {
    const rows = attendanceRows()
    rows[1][4] = 'Séance (20/11/2026)'
    getAuthenticatedSheetRows.mockResolvedValue({
      sheetTitle: '📅 Présences Entraînement',
      rows,
    })

    await saveTrainingAttendance('2026-11-20', [{ number: 7, status: 'AJ' }])

    expect(updateAuthenticatedSheetValues).toHaveBeenCalledWith([
      { range: "'📅 Présences Entraînement'!E2", values: [['Séance 5 (20/11/2026)']] },
      { range: "'📅 Présences Entraînement'!E3", values: [['AJ']] },
    ])
  })

  it('moves an already-saved session into its matching month columns', async () => {
    getAuthenticatedSheetRows.mockResolvedValue({
      sheetTitle: '📅 Présences Entraînement',
      rows: [
        ['', '', '', '', '', '', ''],
        ['', '', 'NOVEMBRE', '', 'DÉCEMBRE', '', 'TOTAL ANNÉE'],
        ['', 'Numéro', 'Séance 1 (20/11/2026)', 'Séance 2 (04/12/2026)', 'Séance 1', 'Séance 2', ''],
        ['', '7', 'P', 'AJ', '', '', ''],
        ['', '8', 'P', 'P', '', '', ''],
      ],
    })

    await saveTrainingAttendance('2026-12-04', [{ number: 7, status: 'P' }])

    const updates = updateAuthenticatedSheetValues.mock.calls[0][0]
    expect(updates).toContainEqual({
      range: "'📅 Présences Entraînement'!E3",
      values: [['Séance 1 (04/12/2026)']],
    })
    expect(updates).toContainEqual({ range: "'📅 Présences Entraînement'!E4", values: [['P']] })
    expect(updates).toContainEqual({ range: "'📅 Présences Entraînement'!E5", values: [['P']] })
    expect(updates).toContainEqual({ range: "'📅 Présences Entraînement'!D3", values: [['']] })
    expect(updates).toContainEqual({ range: "'📅 Présences Entraînement'!D4", values: [['']] })
    expect(updates).toContainEqual({ range: "'📅 Présences Entraînement'!D5", values: [['']] })
  })

  it('moves an already-saved date back into the first empty numbered session column', async () => {
    const rows = attendanceRows()
    rows[1][6] = 'Séance (20/11/2026)'
    rows[2][6] = 'AJ'
    rows[3][6] = 'P'
    getAuthenticatedSheetRows.mockResolvedValue({
      sheetTitle: '📅 Présences Entraînement',
      rows,
    })

    await saveTrainingAttendance('2026-11-20', [{ number: 7, status: 'P' }])

    const updates = updateAuthenticatedSheetValues.mock.calls[0][0]
    expect(updates).toContainEqual({
      range: "'📅 Présences Entraînement'!E2",
      values: [['Séance 5 (20/11/2026)']],
    })
    expect(updates).toContainEqual({ range: "'📅 Présences Entraînement'!E3", values: [['P']] })
    expect(updates).toContainEqual({ range: "'📅 Présences Entraînement'!E4", values: [['P']] })
    expect(updates).toContainEqual({ range: "'📅 Présences Entraînement'!G2", values: [['']] })
    expect(updates).toContainEqual({ range: "'📅 Présences Entraînement'!G3", values: [['']] })
    expect(updates).toContainEqual({ range: "'📅 Présences Entraînement'!G4", values: [['']] })
  })
})
