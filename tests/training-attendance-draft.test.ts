import { describe, expect, it } from 'vitest'
import { initialAttendanceDraft } from '@/lib/training-attendance-shared'

describe('initialAttendanceDraft', () => {
  it('met tout le monde présent pour une séance absente du classeur', () => {
    expect(initialAttendanceDraft([1, 2], undefined, null)).toEqual({ statuses: { 1: 'P', 2: 'P' }, started: false })
  })

  it('met tout le monde présent pour une colonne datée mais vide', () => {
    expect(initialAttendanceDraft([1, 2], { 1: '', 2: '' }, { 1: '', 2: '' }).statuses).toEqual({ 1: 'P', 2: 'P' })
  })

  it('laisse à renseigner un joueur sans statut dans une séance commencée', () => {
    expect(initialAttendanceDraft([1, 2, 3], { 1: 'P', 2: 'AJ' }, null)).toEqual({
      statuses: { 1: 'P', 2: 'AJ', 3: '' },
      started: true,
    })
  })

  it('reprend la saisie hors-ligne quand le classeur est vide', () => {
    expect(initialAttendanceDraft([1, 2], { 1: '', 2: '' }, { 1: 'B', 2: 'P' }).statuses).toEqual({ 1: 'B', 2: 'P' })
  })

  it('donne la priorité au classeur', () => {
    expect(initialAttendanceDraft([1], { 1: 'AI' }, { 1: 'P' }).statuses).toEqual({ 1: 'AI' })
  })

  it('ne transforme pas un statut inconnu en présence', () => {
    expect(initialAttendanceDraft([1], { 1: '?' }, null)).toEqual({ statuses: { 1: '' }, started: true })
  })
})
