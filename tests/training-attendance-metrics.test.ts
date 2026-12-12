import { describe, expect, it } from 'vitest'
import {
  calculateTrainingAttendanceRate,
  detectRepeatedTrainingAbsences,
  getPlayersWithRepeatedTrainingAbsences,
  getTrainingSessionAttendanceDetails,
  getTrainingAttendanceCounts,
} from '@/lib/training-attendance-metrics'
import type { TrainingAttendanceSession } from '@/lib/training-attendance-shared'

describe('training attendance metrics', () => {
  it('lists players with repeated absences in recent sessions', () => {
    const player = { number: 7, firstName: 'Lucas', lastName: 'Martin', position: null, transferStatus: null }
    const sessions: TrainingAttendanceSession[] = [
      { date: '2026-12-01', playerStatuses: { 7: 'AJ' } },
      { date: '2026-12-03', playerStatuses: { 7: 'AI' } },
      { date: '2026-12-05', playerStatuses: { 7: 'AJ' } },
      { date: '2026-12-08', playerStatuses: { 7: 'P' } },
      { date: '2026-12-10', playerStatuses: { 7: 'AI' } },
    ]

    expect(getPlayersWithRepeatedTrainingAbsences(sessions, [player], 6)).toEqual([
      expect.objectContaining({
        player,
        absenceCount: 4,
        sessionCount: 5,
        repeated: true,
      }),
    ])
  })

  it('detects repeated absences across recent sessions', () => {
    expect(detectRepeatedTrainingAbsences(['P', 'AJ', 'AI', 'P', 'AJ', 'AI'])).toEqual({
      absenceCount: 4,
      sessionCount: 6,
      repeated: true,
    })
    expect(detectRepeatedTrainingAbsences(['P', 'P', 'AJ', 'P', 'P', 'P'])).toEqual({
      absenceCount: 1,
      sessionCount: 6,
      repeated: false,
    })
  })

  it('returns a sorted present-player list for completed and historical sessions', () => {
    const players = [
      { number: 2, firstName: 'Zoé', lastName: 'Martin', position: null, transferStatus: null },
      { number: 1, firstName: 'Adam', lastName: 'Durand', position: null, transferStatus: null },
      { number: 3, firstName: 'Léa', lastName: 'Petit', position: null, transferStatus: null },
    ]
    const session: TrainingAttendanceSession = {
      date: '2026-10-02',
      playerStatuses: { 1: 'P', 2: 'P', 3: 'AJ' },
    }

    expect(getTrainingSessionAttendanceDetails(session, players)).toMatchObject({
      present: 2,
      total: 3,
      presentPlayers: [players[1], players[0]],
      otherPlayers: [{ player: players[2], status: 'AJ' }],
      missingPlayers: [],
    })
  })

  it('does not expose missing, cancelled, or unrecorded sessions as attendance details', () => {
    const players = [
      { number: 1, firstName: 'Adam', lastName: 'Durand', position: null, transferStatus: null },
    ]

    expect(getTrainingSessionAttendanceDetails(undefined, players)).toBeNull()
    expect(getTrainingSessionAttendanceDetails({ date: '2026-10-02', playerStatuses: {} }, players)).toBeNull()
    expect(getTrainingSessionAttendanceDetails({
      date: '2026-10-02',
      playerStatuses: { 1: 'P' },
      cancellation: {
        date: '2026-10-02',
        reason: 'Météo',
        cancelledBy: 'coach',
        cancelledAt: '2026-10-02T12:00:00.000Z',
      },
    }, players)).toBeNull()
  })

  it('excludes injured and exempt sessions from the attendance rate', () => {
    const sessions: TrainingAttendanceSession[] = [
      { date: '2026-11-01', playerStatuses: { 1: 'P' } },
      { date: '2026-11-02', playerStatuses: { 1: 'P' } },
      { date: '2026-11-03', playerStatuses: { 1: 'P' } },
      { date: '2026-11-04', playerStatuses: { 1: 'AJ' } },
      { date: '2026-11-05', playerStatuses: { 1: 'AI' } },
      { date: '2026-11-06', playerStatuses: { 1: 'B' } },
      { date: '2026-11-07', playerStatuses: { 1: 'E' } },
      { date: '2026-11-08', playerStatuses: { 1: 'AJ' } },
      { date: '2026-11-09', playerStatuses: { 1: 'AI' } },
      { date: '2026-11-10', playerStatuses: { 1: 'AJ' } },
      { date: '2026-11-11', playerStatuses: { 1: 'AI' } },
      { date: '2026-11-12', playerStatuses: { 1: 'AJ' } },
      { date: '2026-11-13', playerStatuses: { 1: 'AI' } },
      { date: '2026-11-14', playerStatuses: { 1: 'AJ' } },
      { date: '2026-11-15', playerStatuses: { 1: 'B' } },
      { date: '2026-11-16', playerStatuses: { 1: 'E' } },
      { date: '2026-11-17', playerStatuses: { 1: '' } },
    ]

    const counts = getTrainingAttendanceCounts(sessions, 1)

    expect(counts).toEqual({ presents: 3, countedSessions: 12 })
    expect(calculateTrainingAttendanceRate(counts.presents, counts.countedSessions)).toBe(25)
  })

  it('returns no rate when all recorded sessions are excused', () => {
    const sessions: TrainingAttendanceSession[] = [
      { date: '2026-11-01', playerStatuses: { 1: 'B' } },
      { date: '2026-11-02', playerStatuses: { 1: 'E' } },
    ]
    const counts = getTrainingAttendanceCounts(sessions, 1)

    expect(counts).toEqual({ presents: 0, countedSessions: 0 })
    expect(calculateTrainingAttendanceRate(counts.presents, counts.countedSessions)).toBeNull()
  })

  it('excludes cancelled sessions even if statuses were recorded before cancellation', () => {
    const sessions: TrainingAttendanceSession[] = [
      { date: '2026-11-16', playerStatuses: { 1: 'P' } },
      {
        date: '2026-11-17',
        playerStatuses: { 1: 'AI' },
        cancellation: {
          date: '2026-11-17',
          reason: 'Météo',
          cancelledBy: 'coach',
          cancelledAt: '2026-11-17T12:00:00.000Z',
        },
      },
    ]

    expect(getTrainingAttendanceCounts(sessions, 1)).toEqual({ presents: 1, countedSessions: 1 })
  })
})
