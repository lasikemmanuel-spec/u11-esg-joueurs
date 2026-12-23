import { describe, expect, it } from 'vitest'
import { hasRemoteChanges, mergeLiveSessions, RESET_CONFLICT, withMatchLock } from '@/lib/live-match-merge'
import type { LiveMatchEvent, LiveMatchSession } from '@/lib/live-match-shared'

const goal = (id: string, minute: number, scorerNumber?: number): LiveMatchEvent =>
  ({ id, kind: 'goal', side: 'for', minute, ...(scorerNumber ? { scorerNumber } : {}) })

const base: LiveMatchSession = {
  date: '2026-12-05',
  team: 'E1',
  slotColumn: 2,
  phase: 'firstHalf',
  elapsedSeconds: 0,
  runningSince: '2026-12-05T10:00:00.000Z',
  starters: [1, 2],
  substitutes: [3],
  events: [goal('a', 2, 1)],
  completed: false,
}
const paused = { ...base, elapsedSeconds: 600, runningSince: null }
const ids = (session: LiveMatchSession) => session.events.map((event) => event.id)

describe('fusion de deux saisies du même match', () => {
  it('garde les actions des deux éducateurs, dans l’ordre des minutes', () => {
    const theirs = { ...base, events: [...base.events, goal('b', 8, 2)] }
    const mine = { ...base, events: [...base.events, goal('c', 5, 1)] }

    expect(ids(mergeLiveSessions(base, mine, theirs))).toEqual(['a', 'c', 'b'])
  })

  it('ne compte qu’une fois le même but saisi sur les deux appareils', () => {
    const theirs = { ...base, events: [...base.events, goal('b', 8, 2)] }
    const mine = { ...base, events: [...base.events, goal('c', 8, 2)] }

    expect(ids(mergeLiveSessions(base, mine, theirs))).toEqual(['a', 'b'])
  })

  it('applique mes suppressions et corrections sans toucher aux saisies de l’autre', () => {
    const theirs = { ...base, events: [...base.events, goal('b', 8, 2)] }

    expect(ids(mergeLiveSessions(base, { ...base, events: [] }, theirs))).toEqual(['b'])
    expect(mergeLiveSessions(base, { ...base, events: [goal('a', 3, 2)] }, theirs).events[0]).toEqual(goal('a', 3, 2))
  })

  it('ne relance pas un chronomètre arrêté par l’autre', () => {
    const mine = { ...base, events: [...base.events, goal('c', 5)] }

    expect(mergeLiveSessions(base, mine, paused).runningSince).toBeNull()
  })

  it('applique une pause envoyée en retard', () => {
    expect(mergeLiveSessions(base, paused, base)).toMatchObject({ elapsedSeconds: 600, runningSince: null })
  })

  it('dans la même période, garde le geste le plus récent', () => {
    const theirs = { ...base, clockChangedAt: '2026-12-05T10:00:00.000Z' }
    const mine = { ...paused, clockChangedAt: '2026-12-05T10:10:00.000Z' }

    expect(mergeLiveSessions({ ...base, phase: 'ready', runningSince: null }, mine, theirs).runningSince).toBeNull()
  })

  it('garde la période la plus avancée quand les deux ont changé le chronomètre', () => {
    const halftime = { ...paused, phase: 'halftime' as const, periodEndSeconds: [600] }

    expect(mergeLiveSessions(base, paused, halftime).phase).toBe('halftime')
    expect(mergeLiveSessions(base, halftime, paused).phase).toBe('halftime')
  })

  it('refuse d’ajouter des actions à un match réinitialisé', () => {
    const reset = { ...base, phase: 'ready' as const, runningSince: null, events: [] }

    expect(() => mergeLiveSessions(base, base, reset)).toThrow(RESET_CONFLICT)
  })

  it('signale les saisies venues de l’autre appareil', () => {
    const theirs = { ...base, events: [...base.events, goal('b', 8)] }

    expect(hasRemoteChanges(base, mergeLiveSessions(base, base, theirs))).toBe(true)
    expect(hasRemoteChanges(base, mergeLiveSessions(base, base, base))).toBe(false)
  })

  it('enregistre un match une demande à la fois', async () => {
    const order: string[] = []
    const first = withMatchLock('m', async () => {
      await new Promise((resolve) => setTimeout(resolve, 5))
      order.push('premier')
      throw new Error('échec')
    })
    const second = withMatchLock('m', async () => { order.push('second') })

    await expect(first).rejects.toThrow('échec')
    await second
    expect(order).toEqual(['premier', 'second'])
  })
})
