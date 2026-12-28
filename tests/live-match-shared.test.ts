import { describe, expect, it } from 'vitest'
import {
  areLiveSessionsEqual,
  canRefreshLiveMatchLineup,
  calculateLiveMatchSummary,
  correctLivePlayingTime,
  createLiveMatchSession,
  getLiveElapsedSeconds,
  getLivePlayersAtEvent,
  getLivePlayersAtMinute,
  getLiveMatchFormat,
  formatLiveMinute,
  getLiveMinute,
  insertLiveMatchEvent,
  getLivePeriodTargetSeconds,
  swapLiveMatchStarterAndSubstitute,
} from '@/lib/live-match-shared'

function session() {
  return createLiveMatchSession({
    date: '2026-11-14',
    team: 'E1',
    slotColumn: 2,
    starters: [1, 2, 3, 4, 5, 6, 7, 8],
    substitutes: [9, 10],
  })
}

describe('live match calculations', () => {
  it('only refreshes the lineup before a live match has started', () => {
    const match = session()
    expect(canRefreshLiveMatchLineup(match)).toBe(true)

    match.phase = 'firstHalf'
    expect(canRefreshLiveMatchLineup(match)).toBe(false)

    match.phase = 'ready'
    match.events.push({ id: 'goal', kind: 'goal', side: 'for', minute: 1 })
    expect(canRefreshLiveMatchLineup(match)).toBe(false)
  })

  it('counts goals, assists, and playing time through repeated substitutions', () => {
    const match = session()
    match.phase = 'finished'
    match.elapsedSeconds = 50 * 60
    match.events = [
      { id: 'goal', kind: 'goal', side: 'for', minute: 5, scorerNumber: 1, assistNumber: 2 },
      { id: 'against', kind: 'goal', side: 'against', minute: 8 },
      { id: 'sub-1', kind: 'substitution', minute: 10, playerOut: 1, playerIn: 9 },
      { id: 'sub-2', kind: 'substitution', minute: 20, playerOut: 9, playerIn: 1 },
      { id: 'sub-3', kind: 'substitution', minute: 30, playerOut: 1, playerIn: 10 },
      { id: 'sub-4', kind: 'substitution', minute: 40, playerOut: 10, playerIn: 1 },
    ]

    expect(calculateLiveMatchSummary(match)).toMatchObject({
      goalsFor: 1,
      goalsAgainst: 1,
      players: expect.arrayContaining([
        { number: 1, minutes: 30, goals: 1, assists: 0 },
        { number: 2, minutes: 50, goals: 0, assists: 1 },
        { number: 9, minutes: 10, goals: 0, assists: 0 },
        { number: 10, minutes: 10, goals: 0, assists: 0 },
      ]),
    })
  })

  it('counts a substitution to the second', () => {
    const match = session()
    match.phase = 'finished'
    match.format = { periods: 1, minutesPerPeriod: 8 }
    match.elapsedSeconds = 8 * 60
    match.events = [{ id: 'sub', kind: 'substitution', minute: 4, atSecond: 210, playerOut: 1, playerIn: 9 }]

    expect(calculateLiveMatchSummary(match).players).toEqual(expect.arrayContaining([
      expect.objectContaining({ number: 1, seconds: 210 }),
      expect.objectContaining({ number: 9, seconds: 270 }),
    ]))
  })

  it('keeps a playing time corrected by hand until it is removed', () => {
    const match = session()
    match.phase = 'finished'
    match.elapsedSeconds = 8 * 60
    const timeOf = (current: typeof match) => calculateLiveMatchSummary(current).players.find((player) => player.number === 9)?.seconds

    expect(timeOf(correctLivePlayingTime(match, 9, 200))).toBe(200)
    expect(timeOf(correctLivePlayingTime(correctLivePlayingTime(match, 9, 200), 9, null))).toBeUndefined()
  })

  it('only offers players who were on the pitch when editing a goal', () => {
    const match = session()
    match.events = [
      { id: 'sub', kind: 'substitution', minute: 10, playerOut: 1, playerIn: 9 },
      { id: 'goal', kind: 'goal', side: 'for', minute: 11 },
    ]

    expect([...getLivePlayersAtEvent(match, 'goal')]).toEqual([2, 3, 4, 5, 6, 7, 8, 9])
  })

  it('uses the players present at the selected minute for a missed substitution', () => {
    const match = session()
    match.events = [
      { id: 'sub-1', kind: 'substitution', minute: 26, playerOut: 1, playerIn: 9 },
      { id: 'sub-2', kind: 'substitution', minute: 40, playerOut: 9, playerIn: 1 },
    ]

    expect([...getLivePlayersAtMinute(match, 25)]).toContain(1)
    expect([...getLivePlayersAtMinute(match, 25)]).not.toContain(9)
    expect([...getLivePlayersAtMinute(match, 26)]).toContain(9)
    expect([...getLivePlayersAtMinute(match, 26)]).not.toContain(1)
    expect([...getLivePlayersAtMinute(match, 41)]).toContain(1)
  })

  it('inserts a corrected event at its chronological position', () => {
    const match = session()
    match.events = [
      { id: 'late', kind: 'goal', side: 'for', minute: 35 },
      { id: 'later', kind: 'goal', side: 'against', minute: 48 },
    ]

    const corrected = insertLiveMatchEvent(match, {
      id: 'forgotten-sub',
      kind: 'substitution',
      minute: 26,
      playerOut: 1,
      playerIn: 9,
    })

    expect(corrected.events.map((event) => event.id)).toEqual(['forgotten-sub', 'late', 'later'])
    expect(match.events.map((event) => event.id)).toEqual(['late', 'later'])
  })

  it('recalculates playing time after adding a forgotten second-half substitution', () => {
    const match = session()
    match.phase = 'finished'
    match.elapsedSeconds = 51 * 60

    const corrected = insertLiveMatchEvent(match, {
      id: 'forgotten-sub',
      kind: 'substitution',
      minute: 26,
      playerOut: 1,
      playerIn: 9,
    })

    expect(calculateLiveMatchSummary(corrected).players).toEqual(expect.arrayContaining([
      { number: 1, minutes: 25, goals: 0, assists: 0 },
      { number: 9, minutes: 26, goals: 0, assists: 0 },
    ]))
  })

  it('swaps a starter and substitute throughout the lineup and event history', () => {
    const match = session()
    match.phase = 'finished'
    match.elapsedSeconds = 50 * 60
    match.events = [
      { id: 'goal', kind: 'goal', side: 'for', minute: 5, scorerNumber: 1, assistNumber: 2 },
      { id: 'sub', kind: 'substitution', minute: 11, playerOut: 1, playerIn: 9 },
    ]

    const corrected = swapLiveMatchStarterAndSubstitute(match, 1, 9)

    expect(corrected.starters).toContain(9)
    expect(corrected.substitutes).toContain(1)
    expect(corrected.events).toEqual([
      { id: 'goal', kind: 'goal', side: 'for', minute: 5, scorerNumber: 9, assistNumber: 2 },
      { id: 'sub', kind: 'substitution', minute: 11, playerOut: 9, playerIn: 1 },
    ])
    expect(calculateLiveMatchSummary(corrected).players).toEqual(
      expect.arrayContaining([
        { number: 9, minutes: 11, goals: 1, assists: 0 },
        { number: 1, minutes: 39, goals: 0, assists: 0 },
      ]),
    )
  })

  it('shows second-half event minutes as cumulative match time', () => {
    const match = session()
    match.phase = 'secondHalf'
    match.elapsedSeconds = 25 * 60

    expect(getLiveMinute(match)).toBe(26)
    expect(formatLiveMinute(getLiveMinute(match))).toBe('26′')
    match.elapsedSeconds = 26 * 60
    expect(getLiveMinute(match)).toBe(27)
    expect(formatLiveMinute(getLiveMinute(match))).toBe('27′')
  })

  it('supports a three-period format and marks minutes at each period boundary', () => {
    const match = createLiveMatchSession({
      date: '2026-11-14',
      team: 'E1',
      slotColumn: 2,
      starters: [1],
      substitutes: [],
      format: { periods: 3, minutesPerPeriod: 20 },
    })
    match.phase = 'secondHalf'
    match.elapsedSeconds = 20 * 60
    expect(getLiveMinute(match)).toBe(21)
    expect(formatLiveMinute(getLiveMinute(match), getLiveMatchFormat(match))).toBe('21′')

    match.phase = 'secondHalftime'
    match.elapsedSeconds = 40 * 60
    expect(getLiveMinute(match)).toBe(40)
    match.phase = 'thirdPeriod'
    expect(getLiveMinute(match)).toBe(41)
    expect(formatLiveMinute(getLiveMinute(match), getLiveMatchFormat(match))).toBe('41′')
  })

  it('uses the configured duration for two 30-minute periods', () => {
    const match = createLiveMatchSession({
      date: '2026-11-14',
      team: 'E1',
      slotColumn: 2,
      starters: [1],
      substitutes: [],
      format: { periods: 2, minutesPerPeriod: 30 },
    })
    match.phase = 'secondHalf'
    match.elapsedSeconds = 30 * 60

    expect(getLiveMinute(match)).toBe(31)
    expect(formatLiveMinute(getLiveMinute(match), getLiveMatchFormat(match))).toBe('31′')
  })

  it('keeps counting into overtime and allows events after regulation', () => {
    const match = session()
    match.phase = 'secondHalf'
    match.elapsedSeconds = 50 * 60
    match.runningSince = new Date(50 * 60 * 1000).toISOString()

    expect(getLiveElapsedSeconds(match, 51 * 60 * 1000 + 1000)).toBe(51 * 60 + 1)
    expect(getLiveMinute(match, 51 * 60 * 1000 + 1000)).toBe(52)
    expect(formatLiveMinute(getLiveMinute(match, 51 * 60 * 1000 + 1000))).toBe('52′')

    match.runningSince = null
    match.phase = 'finished'
    match.elapsedSeconds = 52 * 60
    match.events = [
      { id: 'overtime-goal', kind: 'goal', side: 'for', minute: 51, scorerNumber: 1 },
    ]
    expect(calculateLiveMatchSummary(match).goalsFor).toBe(1)
  })

  it('calculates playing time over all three configured periods', () => {
    const match = createLiveMatchSession({
      date: '2026-11-14',
      team: 'E1',
      slotColumn: 2,
      starters: [1],
      substitutes: [2, 3],
      format: { periods: 3, minutesPerPeriod: 20 },
    })
    match.phase = 'finished'
    match.elapsedSeconds = 60 * 60
    match.events = [
      { id: 'sub-1', kind: 'substitution', minute: 21, playerOut: 1, playerIn: 2 },
      { id: 'sub-2', kind: 'substitution', minute: 41, playerOut: 2, playerIn: 3 },
    ]

    expect(calculateLiveMatchSummary(match).players).toEqual(expect.arrayContaining([
      { number: 1, minutes: 20, goals: 0, assists: 0 },
      { number: 2, minutes: 20, goals: 0, assists: 0 },
      { number: 3, minutes: 20, goals: 0, assists: 0 },
    ]))
  })

  it('calculates playing time correctly for substitutions in the second half', () => {
    const match = session()
    match.phase = 'finished'
    match.elapsedSeconds = 50 * 60
    match.events = [
      { id: 'sub-out', kind: 'substitution', minute: 26, playerOut: 1, playerIn: 9 },
      { id: 'sub-in', kind: 'substitution', minute: 27, playerOut: 9, playerIn: 1 },
    ]

    expect(calculateLiveMatchSummary(match).players).toEqual(expect.arrayContaining([
      { number: 1, minutes: 49, goals: 0, assists: 0 },
      { number: 9, minutes: 1, goals: 0, assists: 0 },
    ]))
  })

  it('rejects substitutions involving a player who is not on the pitch', () => {
    const match = session()
    match.elapsedSeconds = 50 * 60
    match.events = [
      { id: 'sub-1', kind: 'substitution', minute: 10, playerOut: 9, playerIn: 1 },
    ]

    expect(() => calculateLiveMatchSummary(match)).toThrow('Remplacement invalide')
  })

  it('correctly compares two live sessions for polling reconciliation', () => {
    const s1 = session()
    const s2 = session()
    expect(areLiveSessionsEqual(s1, s2)).toBe(true)

    s2.elapsedSeconds = 10
    expect(areLiveSessionsEqual(s1, s2)).toBe(false)

    s1.elapsedSeconds = 10
    expect(areLiveSessionsEqual(s1, s2)).toBe(true)

    s1.events.push({ id: 'g1', kind: 'goal', side: 'for', minute: 4, scorerNumber: 9 })
    expect(areLiveSessionsEqual(s1, s2)).toBe(false)

    s2.events.push({ id: 'g1', kind: 'goal', side: 'for', minute: 4, scorerNumber: 9 })
    expect(areLiveSessionsEqual(s1, s2)).toBe(true)

    s2.starters = [2, 3]
    expect(areLiveSessionsEqual(s1, s2)).toBe(false)
    s1.starters = [2, 3]
    expect(areLiveSessionsEqual(s1, s2)).toBe(true)

    s2.substitutes = [1]
    expect(areLiveSessionsEqual(s1, s2)).toBe(false)
  })

  it('tracks period targets with stoppage time across any match format', () => {
    const twoHalves = session()
    twoHalves.phase = 'firstHalf'
    expect(getLivePeriodTargetSeconds(twoHalves)).toBe(25 * 60)

    twoHalves.elapsedSeconds = 27 * 60
    expect(getLiveMinute(twoHalves)).toBe(27)

    twoHalves.phase = 'secondHalf'
    twoHalves.periodEndSeconds = [27 * 60]
    expect(getLivePeriodTargetSeconds(twoHalves)).toBe(52 * 60)
    expect(getLiveMinute(twoHalves)).toBe(28)

    const threePeriods = createLiveMatchSession({
      date: '2026-11-14',
      team: 'E1',
      slotColumn: 2,
      starters: [1],
      substitutes: [],
      format: { periods: 3, minutesPerPeriod: 15 },
    })
    threePeriods.phase = 'secondHalf'
    threePeriods.periodEndSeconds = [17 * 60]
    expect(getLivePeriodTargetSeconds(threePeriods)).toBe(32 * 60)

    threePeriods.phase = 'thirdPeriod'
    threePeriods.periodEndSeconds = [17 * 60, 34 * 60]
    expect(getLivePeriodTargetSeconds(threePeriods)).toBe(49 * 60)
  })
})
