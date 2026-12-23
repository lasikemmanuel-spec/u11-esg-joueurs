import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/google-sheets', () => ({ getSheetRows: vi.fn(), SHEET_ID: 'test' }))

import { playerDisplayNames, withPlayerDisplayNames } from '@/lib/players'

describe('playerDisplayNames', () => {
  it('affiche seulement le prénom quand il est unique', () => {
    expect(playerDisplayNames([
      { firstName: 'Léo', lastName: 'MARTIN' },
      { firstName: 'Noah', lastName: 'BERNARD' },
    ])).toEqual(['Léo', 'Noah'])
  })

  it('ajoute les 2 premières lettres du nom de famille aux prénoms identiques', () => {
    expect(playerDisplayNames([
      { firstName: 'Lucas', lastName: 'DUPONT' },
      { firstName: 'Noah', lastName: 'BERNARD' },
      { firstName: 'lucas', lastName: 'MARTIN' },
    ])).toEqual(['Lucas Du.', 'Noah', 'lucas Ma.'])
  })

  it('ignore accents et majuscules pour repérer les prénoms identiques', () => {
    expect(playerDisplayNames([
      { firstName: 'Théo', lastName: 'LEROY' },
      { firstName: 'Theo', lastName: 'PETIT' },
    ])).toEqual(['Théo Le.', 'Theo Pe.'])
  })

  it('ajoute une lettre de plus seulement si 2 lettres ne suffisent pas', () => {
    expect(playerDisplayNames([
      { firstName: 'Hugo', lastName: 'DUPONT' },
      { firstName: 'Hugo', lastName: 'DURAND' },
      { firstName: 'Hugo', lastName: 'MOREAU' },
    ])).toEqual(['Hugo Dup.', 'Hugo Dur.', 'Hugo Mor.'])
  })

  it('n’ajoute pas de point quand le nom de famille est court', () => {
    expect(playerDisplayNames([
      { firstName: 'Adam', lastName: 'LI' },
      { firstName: 'Adam', lastName: 'ROUX' },
    ])).toEqual(['Adam Li', 'Adam Ro.'])
  })
})

describe('withPlayerDisplayNames', () => {
  it('remplace le prénom par le nom affiché sans toucher au reste', () => {
    expect(withPlayerDisplayNames([
      { number: 4, firstName: 'Lucas', lastName: 'DUPONT' },
      { number: 7, firstName: 'Lucas', lastName: 'MARTIN' },
    ])).toEqual([
      { number: 4, firstName: 'Lucas Du.', lastName: 'DUPONT' },
      { number: 7, firstName: 'Lucas Ma.', lastName: 'MARTIN' },
    ])
  })
})
