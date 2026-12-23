import { describe, expect, it } from 'vitest'
import type { LiveMatchSession } from '@/lib/live-match-shared'
import {
  dateKey,
  getDurationCorrectionError,
  getFinalizeBlocker,
  getSaveBlocker,
  isCalendarSlotColumn,
  isKickoffSession,
  isLiveEvent,
  isLiveSession,
  isResetLiveSession,
  isTournamentLiveSession,
  isValidMatchDate,
  sameLineup,
  validateEventTimeline,
} from '@/lib/live-match-validation'

function session(overrides: Partial<LiveMatchSession> = {}): LiveMatchSession {
  return {
    date: '2026-12-05',
    team: 'E1',
    slotColumn: 2,
    phase: 'firstHalf',
    elapsedSeconds: 0,
    runningSince: null,
    starters: [1, 2],
    substitutes: [3],
    events: [],
    completed: false,
    ...overrides,
  }
}

describe('actions du direct', () => {
  it('accepte un but de l’ESG avec buteur et passeur, ou un but adverse sans joueur', () => {
    expect(isLiveEvent({ id: 'g', kind: 'goal', minute: 3, side: 'for', scorerNumber: 4, assistNumber: 7 })).toBe(true)
    expect(isLiveEvent({ id: 'g', kind: 'goal', minute: 3, side: 'against' })).toBe(true)
    expect(isLiveEvent({ id: 'g', kind: 'goal', minute: 3, side: 'against', scorerNumber: 4 })).toBe(false)
    expect(isLiveEvent({ id: 'g', kind: 'goal', minute: 0, side: 'for' })).toBe(false)
  })

  it('accepte un remplacement entre deux joueurs différents', () => {
    expect(isLiveEvent({ id: 's', kind: 'substitution', minute: 5, playerOut: 4, playerIn: 7 })).toBe(true)
    expect(isLiveEvent({ id: 's', kind: 'substitution', minute: 5, playerOut: 4, playerIn: 4 })).toBe(false)
    expect(isLiveEvent({ id: 's'.repeat(81), kind: 'substitution', minute: 5, playerOut: 4, playerIn: 7 })).toBe(false)
  })
})

describe('sessions', () => {
  it('distingue les colonnes de match du calendrier et des tournois', () => {
    expect([2, 6, 10].every(isCalendarSlotColumn)).toBe(true)
    expect(isCalendarSlotColumn(4)).toBe(false)
    expect(isLiveSession(session({ slotColumn: 0 }))).toBe(false)
    expect(isTournamentLiveSession(session({ slotColumn: 0 }))).toBe(true)
  })

  it('n’autorise les phases de 3e période qu’avec un format en 3 périodes', () => {
    expect(isLiveSession(session({ phase: 'thirdPeriod' }))).toBe(false)
    expect(isLiveSession(session({ phase: 'thirdPeriod', format: { periods: 3, minutesPerPeriod: 15 } }))).toBe(true)
  })

  it('refuse la mi-temps d’un match de tournoi en une seule période', () => {
    const singlePeriod = { periods: 1, minutesPerPeriod: 10 } as const
    expect(isTournamentLiveSession(session({ slotColumn: 0, phase: 'halftime', format: singlePeriod }))).toBe(false)
    expect(isLiveSession(session({ phase: 'halftime', format: singlePeriod }))).toBe(true)
  })

  it('refuse un joueur en double, une action en double ou un match validé non terminé', () => {
    expect(isLiveSession(session({ substitutes: [1] }))).toBe(false)
    const goal = { id: 'g', kind: 'goal', minute: 1, side: 'for' } as const
    expect(isLiveSession(session({ events: [goal, goal] }))).toBe(false)
    expect(isLiveSession(session({ completed: true }))).toBe(false)
    expect(isLiveSession(session({ starters: [] }))).toBe(false)
  })
})

describe('dates et compositions', () => {
  it('ne garde que les vraies dates de la saison', () => {
    expect(isValidMatchDate('2026-12-05')).toBe(true)
    expect(isValidMatchDate('2026-02-30')).toBe(false)
    expect(isValidMatchDate('2026-08-31')).toBe(false)
    expect(dateKey('5/12/2026')).toBe('2026-12-05')
  })

  it('compare les compositions sans tenir compte de l’ordre', () => {
    expect(sameLineup({ starters: [2, 1], substitutes: [3] }, { starters: [1, 2], substitutes: [3] })).toBe(true)
    expect(sameLineup({ starters: [1], substitutes: [2, 3] }, { starters: [1, 2], substitutes: [3] })).toBe(false)
  })
})

describe('chronomètre', () => {
  const now = Date.parse('2026-12-05T10:20:00.000Z')

  it('refuse des actions dans le désordre ou au-delà du chronomètre', () => {
    const running = session({ runningSince: '2026-12-05T10:00:00.000Z' })
    expect(() => validateEventTimeline(running, now)).not.toThrow()
    expect(() => validateEventTimeline({ ...running, events: [{ id: 'g', kind: 'goal', minute: 21, side: 'for' }] }, now)).toThrow('ne pas dépasser le chronomètre')
    expect(() => validateEventTimeline({
      ...running,
      events: [{ id: 'a', kind: 'goal', minute: 8, side: 'for' }, { id: 'b', kind: 'goal', minute: 5, side: 'for' }],
    }, now)).toThrow('dans l’ordre')
  })

  it('reconnaît un coup d’envoi et une session réinitialisée', () => {
    expect(isKickoffSession(session({ runningSince: '2026-12-05T10:00:00.000Z' }))).toBe(true)
    expect(isKickoffSession(session({ runningSince: null }))).toBe(false)
    expect(isResetLiveSession(session({ phase: 'ready' }))).toBe(true)
    expect(isResetLiveSession(session({ phase: 'ready', elapsedSeconds: 5 }))).toBe(false)
  })

  it('n’autorise la validation qu’une fois le chronomètre arrêté en fin de match', () => {
    expect(getSaveBlocker(session())).toBeNull()
    expect(getSaveBlocker(session({ phase: 'finished', runningSince: '2026-12-05T10:00:00.000Z' }))).toBe('Termine le chronomètre avant de valider le match.')
    expect(getFinalizeBlocker(session({ phase: 'finished' }))).toBeNull()
    expect(getFinalizeBlocker(session({ phase: 'secondHalf' }))).toBe('Arrête le chronomètre avant de valider le match.')
  })

  it('n’accepte pas une durée corrigée plus courte que la dernière action', () => {
    const archived = session({ events: [{ id: 'g', kind: 'goal', minute: 42, side: 'for' }] })
    expect(getDurationCorrectionError(archived, 45)).toBeNull()
    expect(getDurationCorrectionError(archived, 40)).toBe('La durée corrigée (40 min) ne peut pas être inférieure à la dernière action enregistrée (min 42).')
  })
})
