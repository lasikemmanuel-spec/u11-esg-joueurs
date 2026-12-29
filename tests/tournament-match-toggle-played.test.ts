import { describe, expect, it } from 'vitest'
import { collectPlayerStats, togglePlayedEntry } from '@/lib/tournament-match-form'

const player = { goals: 0, assists: 0, minutes: 5, seconds: 300, played: true, starter: true }

describe('togglePlayedEntry', () => {
  it('n’enregistre aucun temps pour un joueur décoché', () => {
    const result = collectPlayerStats(new Map([[7, togglePlayedEntry(player)]]))
    expect(result).toEqual({ players: [], playedPlayers: [], starters: [], substitutes: [] })
  })

  it('retrouve le temps quand on recoche', () => {
    expect(togglePlayedEntry(togglePlayedEntry(player))).toEqual({ ...player, starter: false })
  })
})
