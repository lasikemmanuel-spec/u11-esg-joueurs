import { describe, expect, it } from 'vitest'
import { mergeLiveSessions } from '@/lib/live-match-merge'
import { createLiveMatchSession, getLiveKeeping } from '@/lib/live-match-shared'

const base = () => ({
  ...createLiveMatchSession({ date: '2026-12-27', team: 'E1' as const, slotColumn: 0, starters: [1, 2], substitutes: [3] }),
  phase: 'finished' as const,
  elapsedSeconds: 480,
  keepers: [{ id: 'k1', atSecond: 0, number: 1 }],
})

describe('goalkeeper', () => {
  it('hands the gloves to the player who replaces the keeper', () => {
    const { keeper, seconds } = getLiveKeeping({
      ...base(),
      events: [{ id: 's', kind: 'substitution', minute: 4, atSecond: 210, playerOut: 1, playerIn: 3 }],
    })
    expect(keeper).toBe(3)
    expect([...seconds]).toEqual([[1, 210], [3, 270]])
  })

  it('keeps both educators’ keeper changes', () => {
    const mine = { ...base(), keepers: [...base().keepers, { id: 'mine', atSecond: 100, number: 2 }] }
    const theirs = { ...base(), keepers: [...base().keepers, { id: 'theirs', atSecond: 200, number: 3 }] }
    expect(mergeLiveSessions(base(), mine, theirs).keepers?.map((item) => item.id)).toEqual(['k1', 'mine', 'theirs'])
  })
})
