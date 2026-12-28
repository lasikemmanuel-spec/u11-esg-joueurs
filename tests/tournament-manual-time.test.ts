import { describe, expect, it } from 'vitest'
import { parsePlayerMatchStats } from '@/lib/tournament-request'

describe('manual playing time', () => {
  it('keeps the seconds typed for a match without live recording', () => {
    expect(parsePlayerMatchStats([{ number: 5, seconds: 210 }], new Set([5]))).toEqual([
      { number: 5, minutes: 4, seconds: 210, goals: 0, assists: 0 },
    ])
  })
})
