import { describe, expect, it } from 'vitest'
import {
  canStartLiveClock,
  editLiveEvent,
  endLivePeriod,
  finishLiveSession,
  getLiveClockState,
  getStartButtonLabel,
  isSameLiveFormat,
  pauseLiveSession,
  startLiveSession,
} from '@/lib/live-match-controls'
import { createLiveMatchSession, type LiveMatchSession } from '@/lib/live-match-shared'

const NOW = Date.parse('2026-12-20T10:00:00.000Z')
const NOW_ISO = new Date(NOW).toISOString()

function session(overrides: Partial<LiveMatchSession> = {}): LiveMatchSession {
  return {
    ...createLiveMatchSession({
      date: '2026-12-20',
      team: 'E1',
      slotColumn: 2,
      starters: [1, 2, 3, 4, 5, 6, 7, 8],
      substitutes: [9, 10],
      format: { periods: 2, minutesPerPeriod: 25 },
    }),
    ...overrides,
  }
}

/** Chronomètre lancé depuis `seconds` secondes avant NOW. */
function runningFor(seconds: number) {
  return new Date(NOW - seconds * 1000).toISOString()
}

describe('chronomètre', () => {
  it('affiche la période et le temps écoulé d’un match en cours', () => {
    const state = getLiveClockState(session({ phase: 'firstHalf', elapsedSeconds: 60, runningSince: runningFor(120) }), NOW)

    expect(state).toMatchObject({
      elapsedSeconds: 180,
      maximumMatchMinute: 50,
      periodTitle: 'Période 1',
      isPeriodOvertime: false,
      overtimeSeconds: 0,
      canEndCurrentPeriod: true,
    })
  })

  it('signale le temps additionnel une fois la durée de la période atteinte', () => {
    const state = getLiveClockState(session({ phase: 'firstHalf', elapsedSeconds: 25 * 60 + 42, runningSince: null }), NOW)

    expect(state).toMatchObject({ periodTitle: 'Période 1 · Temps additionnel', isPeriodOvertime: true, overtimeSeconds: 42 })
  })

  it('nomme les pauses et la fin du match, sans temps additionnel', () => {
    expect(getLiveClockState(session({ phase: 'halftime', elapsedSeconds: 3000 }), NOW)).toMatchObject({
      periodTitle: 'Pause après la période 1',
      isPeriodOvertime: false,
    })
    expect(getLiveClockState(session({ phase: 'secondHalftime' }), NOW).periodTitle).toBe('Pause après la période 2')
    expect(getLiveClockState(session({ phase: 'finished' }), NOW).periodTitle).toBe('Fin du match')
  })

  it('ne propose « fin de période » que s’il reste une période à jouer', () => {
    expect(getLiveClockState(session({ phase: 'secondHalf' }), NOW).canEndCurrentPeriod).toBe(false)
    expect(getLiveClockState(session({ phase: 'secondHalf', format: { periods: 3, minutesPerPeriod: 20 } }), NOW).canEndCurrentPeriod).toBe(true)
    expect(getLiveClockState(session({ phase: 'firstHalf', format: { periods: 1, minutesPerPeriod: 20 } }), NOW).canEndCurrentPeriod).toBe(false)
  })

  it('reste neutre tant que le match n’est pas chargé', () => {
    expect(getLiveClockState(null, NOW)).toMatchObject({ elapsedSeconds: 0, currentMatchMinute: 1, periodTitle: '' })
  })
})

describe('bouton de démarrage', () => {
  it('apparaît avant le match, aux pauses et quand le chronomètre est arrêté', () => {
    expect(canStartLiveClock({ phase: 'ready', runningSince: null })).toBe(true)
    expect(canStartLiveClock({ phase: 'halftime', runningSince: null })).toBe(true)
    expect(canStartLiveClock({ phase: 'secondHalf', runningSince: null })).toBe(true)
    expect(canStartLiveClock({ phase: 'secondHalf', runningSince: NOW_ISO })).toBe(false)
    expect(canStartLiveClock({ phase: 'finished', runningSince: null })).toBe(false)
  })

  it.each([
    ['ready', 1, 'Démarrer le match'],
    ['ready', 2, 'Démarrer la période 1'],
    ['halftime', 2, 'Démarrer la période 2'],
    ['secondHalftime', 3, 'Démarrer la période 3'],
    ['firstHalf', 2, 'Reprendre'],
  ] as const)('%s en %i période(s) → %s', (phase, periods, label) => {
    expect(getStartButtonLabel(phase, periods)).toBe(label)
  })
})

describe('transitions du direct', () => {
  it('note l’heure du coup d’envoi et lance la période 1', () => {
    expect(startLiveSession(session(), NOW, NOW_ISO)).toMatchObject({
      phase: 'firstHalf',
      startedAt: NOW_ISO,
      historyStartedAt: NOW_ISO,
      runningSince: NOW_ISO,
      elapsedSeconds: 0,
    })
  })

  it('reprend après la pause sans changer l’heure du coup d’envoi', () => {
    const started = '2026-12-20T09:00:00.000Z'
    const resumed = startLiveSession(session({ phase: 'halftime', elapsedSeconds: 1500, startedAt: started }), NOW, NOW_ISO)

    expect(resumed).toMatchObject({ phase: 'secondHalf', startedAt: started, elapsedSeconds: 1500, runningSince: NOW_ISO })
    expect(resumed.historyStartedAt).toBeUndefined()
    expect(startLiveSession(session({ phase: 'secondHalftime' }), NOW, NOW_ISO).phase).toBe('thirdPeriod')
  })

  it('arrête le chronomètre à la pause en gardant le temps écoulé', () => {
    expect(pauseLiveSession(session({ phase: 'firstHalf', elapsedSeconds: 10, runningSince: runningFor(50) }), NOW)).toMatchObject({
      elapsedSeconds: 60,
      runningSince: null,
      phase: 'firstHalf',
    })
  })

  it('note la fin de chaque période', () => {
    expect(endLivePeriod(session({ phase: 'firstHalf', elapsedSeconds: 1520, runningSince: null }), NOW)).toMatchObject({
      phase: 'halftime',
      periodEndSeconds: [1520],
    })
    const threePeriods = { periods: 3 as const, minutesPerPeriod: 20 }
    expect(endLivePeriod(session({ phase: 'secondHalf', format: threePeriods, elapsedSeconds: 2450, periodEndSeconds: [1230] }), NOW)).toMatchObject({
      phase: 'secondHalftime',
      periodEndSeconds: [1230, 2450],
    })
    expect(endLivePeriod(session({ phase: 'secondHalf', format: threePeriods, elapsedSeconds: 2450 }), NOW)?.periodEndSeconds).toEqual([1200, 2450])
  })

  it('ne termine pas la dernière période par « fin de période »', () => {
    expect(endLivePeriod(session({ phase: 'secondHalf' }), NOW)).toBeNull()
  })

  it('termine le match en arrêtant le chronomètre', () => {
    expect(finishLiveSession(session({ phase: 'secondHalf', elapsedSeconds: 3000, runningSince: runningFor(30) }), NOW)).toMatchObject({
      phase: 'finished',
      elapsedSeconds: 3030,
      runningSince: null,
    })
  })
})

describe('correction d’un événement', () => {
  const events: LiveMatchSession['events'] = [
    { id: 'g1', kind: 'goal', side: 'for', minute: 5, scorerNumber: 7, assistNumber: 8 },
    { id: 's1', kind: 'substitution', minute: 10, playerOut: 7, playerIn: 9 },
    { id: 'g2', kind: 'goal', side: 'against', minute: 12 },
  ]

  it('change minute, buteur et passeur d’un but de l’ESG et retrie la chronologie', () => {
    const edited = editLiveEvent(session({ events }), 'g1', { minute: 15, scorerNumber: '9', assistNumber: '' })

    expect(edited.events.map((event) => event.id)).toEqual(['s1', 'g2', 'g1'])
    expect(edited.events[2]).toEqual({ id: 'g1', kind: 'goal', side: 'for', minute: 15, scorerNumber: 9, assistNumber: undefined })
  })

  it('ne change que la minute d’un remplacement ou d’un but adverse', () => {
    const edited = editLiveEvent(session({ events }), 's1', { minute: 3, scorerNumber: '4', assistNumber: '5' })

    expect(edited.events[0]).toEqual({ id: 's1', kind: 'substitution', minute: 3, playerOut: 7, playerIn: 9 })
  })
})

describe('format du match', () => {
  it('compte 8 joueurs sur le terrain quand le format ne le précise pas', () => {
    expect(isSameLiveFormat({ periods: 2, minutesPerPeriod: 25 }, { periods: 2, minutesPerPeriod: 25, playersOnPitch: 8 })).toBe(true)
    expect(isSameLiveFormat({ periods: 2, minutesPerPeriod: 25 }, { periods: 2, minutesPerPeriod: 25, playersOnPitch: 5 })).toBe(false)
    expect(isSameLiveFormat({ periods: 2, minutesPerPeriod: 25 }, { periods: 3, minutesPerPeriod: 25 })).toBe(false)
  })
})
