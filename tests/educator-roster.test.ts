import { describe, expect, it } from 'vitest'
import {
  canShowAddProfile,
  countMissingLicenses,
  getDirectoryViews,
  getPhoneDiagnosticProblems,
  groupPlayersByPosition,
  phonesByPlayerNumber,
  positionRank,
  setPlayerExpanded,
  type EducatorPlayer,
} from '@/lib/educator-roster'

function player(number: number, firstName: string, position: string | null, overrides: Partial<EducatorPlayer> = {}): EducatorPlayer {
  return { number, firstName, lastName: 'Martin', position, transferStatus: null, licenseNumber: `L${number}`, ...overrides }
}

describe('positionRank', () => {
  it('classe les postes du gardien à l’attaque, sans tenir compte de la casse', () => {
    expect(positionRank('Gardien')).toBeLessThan(positionRank('Défenseur'))
    expect(positionRank('défenseur')).toBeLessThan(positionRank('Milieu'))
    expect(positionRank('Milieu')).toBeLessThan(positionRank('Attaquant'))
  })

  it('met les postes inconnus ou vides à la fin', () => {
    expect(positionRank(null)).toBe(positionRank('Polyvalent'))
    expect(positionRank('Polyvalent')).toBeGreaterThan(positionRank('Avant-centre'))
  })
})

describe('groupPlayersByPosition', () => {
  const players = [
    player(9, 'Zoé', 'Attaquant'),
    player(1, 'Léo', 'Gardien'),
    player(5, 'Adam', 'Attaquant'),
    player(7, 'Inès', null),
    player(4, 'Malo', 'Défenseur', { licenseNumber: null }),
  ]

  it('regroupe par poste dans l’ordre du terrain, « Non renseigné » en dernier', () => {
    expect(groupPlayersByPosition(players, '').map(([position, list]) => [position, list.map((item) => item.firstName)])).toEqual([
      ['Gardien', ['Léo']],
      ['Défenseur', ['Malo']],
      ['Attaquant', ['Adam', 'Zoé']],
      ['Non renseigné', ['Inès']],
    ])
  })

  it('cherche dans le prénom, le nom et le numéro de licence', () => {
    expect(groupPlayersByPosition(players, 'zoe').flatMap(([, list]) => list.map((item) => item.number))).toEqual([9])
    expect(groupPlayersByPosition(players, 'L5').flatMap(([, list]) => list.map((item) => item.number))).toEqual([5])
    expect(groupPlayersByPosition(players, 'martin')).toHaveLength(4)
    expect(groupPlayersByPosition(players, 'introuvable')).toEqual([])
  })

  it('compte les joueurs sans licence, y compris un numéro vide', () => {
    expect(countMissingLicenses([...players, player(10, 'Noé', 'Milieu', { licenseNumber: '  ' })])).toBe(2)
  })
})

describe('téléphones', () => {
  it('range les téléphones par numéro de joueur', () => {
    expect(phonesByPlayerNumber([
      { number: 4, legacyPhone: '', fatherPhone: '0601', motherPhone: '' },
      { number: 7, legacyPhone: '0320', fatherPhone: '', motherPhone: '0702' },
    ])).toEqual({
      4: { legacyPhone: '', fatherPhone: '0601', motherPhone: '' },
      7: { legacyPhone: '0320', fatherPhone: '', motherPhone: '0702' },
    })
  })

  it('ne signale rien tant que le chiffrement n’a pas été vérifié ou s’il est correct', () => {
    expect(getPhoneDiagnosticProblems(null)).toEqual([])
    expect(getPhoneDiagnosticProblems({ keyFormatValid: true, encryptedValues: 12, unreadableValues: 0, plaintextValues: 0, missingTabs: [] })).toEqual([])
  })

  it('décrit chaque problème de chiffrement', () => {
    expect(getPhoneDiagnosticProblems({
      keyFormatValid: false,
      encryptedValues: 12,
      unreadableValues: 2,
      plaintextValues: 3,
      missingTabs: ['Joueurs', 'Téléphones éducateurs'],
    })).toEqual([
      'La clé de chiffrement est absente ou invalide.',
      '2 téléphone(s) chiffré(s) illisible(s) sur 12.',
      '3 téléphone(s) non chiffré(s) détecté(s).',
      'Onglets manquants : Joueurs, Téléphones éducateurs.',
    ])
  })
})

describe('annuaire', () => {
  it('réserve les onglets Comptes et Historique aux administrateurs', () => {
    expect(getDirectoryViews('admin')).toEqual(['players', 'educators', 'accounts', 'audit'])
    expect(getDirectoryViews('educator')).toEqual(['players', 'educators'])
    expect(getDirectoryViews('reader')).toEqual(['players', 'educators'])
  })

  it('montre « Ajouter » sur Éducateurs et Comptes, hors recherche et hors lecture seule', () => {
    expect(canShowAddProfile('educator', 'educators', '')).toBe(true)
    expect(canShowAddProfile('admin', 'accounts', '')).toBe(true)
    expect(canShowAddProfile('admin', 'players', '')).toBe(false)
    expect(canShowAddProfile('admin', 'audit', '')).toBe(false)
    expect(canShowAddProfile('admin', 'educators', 'léo')).toBe(false)
    expect(canShowAddProfile('reader', 'educators', '')).toBe(false)
  })

  it('ouvre et ferme une fiche sans recréer l’ensemble quand rien ne change', () => {
    const current = new Set([1])
    expect(setPlayerExpanded(current, 1, true)).toBe(current)
    expect(setPlayerExpanded(current, 2, false)).toBe(current)
    expect([...setPlayerExpanded(current, 2, true)]).toEqual([1, 2])
    expect([...setPlayerExpanded(current, 1, false)]).toEqual([])
  })
})
