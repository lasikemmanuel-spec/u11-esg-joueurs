import { describe, expect, it } from 'vitest'
import { isAttendedMatchStatus } from '@/lib/match-attendance'

describe('match attendance', () => {
  it('treats « Convoqué » and « Convoqué présent » as present, never « Convoqué absent »', () => {
    expect(isAttendedMatchStatus('called')).toBe(true)
    expect(isAttendedMatchStatus('present')).toBe(true)
    expect(isAttendedMatchStatus('calledAbsent')).toBe(false)
    expect(isAttendedMatchStatus('absent')).toBe(false)
    expect(isAttendedMatchStatus('notCalled')).toBe(false)
    expect(isAttendedMatchStatus('injured')).toBe(false)
  })
})
