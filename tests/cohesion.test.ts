import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/google-sheets', () => ({ getSheetRows: vi.fn() }))

import { getCohesionDays } from '@/lib/cohesion'
import { getSheetRows } from '@/lib/google-sheets'

describe('getCohesionDays', () => {
  it('reads the title written above each date', async () => {
    vi.mocked(getSheetRows).mockResolvedValue([
      ['', '📣 JOURNEES COHESION'],
      ['Numero du joueur ', 'NOM / PRÉNOM', 'LASER GAME', '', 'Secret Santa'],
      ['', 'Date', '17/10/2026', '16/12/2026', '22/12/2026'],
      ['1', 'Joueur A', '✅ Présent', '🗓️ Absent', '✅ Présent'],
      ['2', 'Joueur B', '🗓️ Absent', '✅ Présent', '✅ Présent'],
    ])

    await expect(getCohesionDays()).resolves.toEqual([
      { date: '17/10/2026', title: 'LASER GAME', presentCount: 1 },
      { date: '16/12/2026', presentCount: 1 },
      { date: '22/12/2026', title: 'Secret Santa', presentCount: 2 },
    ])
  })
})
