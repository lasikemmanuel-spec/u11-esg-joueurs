import { beforeEach, describe, expect, it, vi } from 'vitest'

// Fausse feuille Google en mémoire : chaque onglet est un tableau de lignes.
const sheet = vi.hoisted(() => {
  const tabs = new Map<string, string[][]>()

  function columnIndex(letters: string) {
    return letters.split('').reduce((value, letter) => value * 26 + letter.charCodeAt(0) - 64, 0) - 1
  }

  function parseRange(range: string) {
    const match = range.match(/^'((?:[^']|'')*)'!([A-Z]+)(\d+):([A-Z]+)(\d+)$/)
    if (!match) throw new Error(`Plage non reconnue : ${range}`)
    return {
      tab: match[1].replace(/''/g, "'"),
      firstColumn: columnIndex(match[2]),
      firstRow: Number(match[3]) - 1,
      lastColumn: columnIndex(match[4]),
      lastRow: Number(match[5]) - 1,
    }
  }

  function rowsOf(tab: string) {
    if (!tabs.has(tab)) tabs.set(tab, [])
    return tabs.get(tab)!
  }

  function write(range: string, values: string[][]) {
    const target = parseRange(range)
    const rows = rowsOf(target.tab)
    values.forEach((rowValues, rowOffset) => {
      const rowIndex = target.firstRow + rowOffset
      while (rows.length <= rowIndex) rows.push([])
      rowValues.forEach((value, columnOffset) => {
        const columnIndex = target.firstColumn + columnOffset
        while (rows[rowIndex].length <= columnIndex) rows[rowIndex].push('')
        rows[rowIndex][columnIndex] = value
      })
    })
  }

  function clear(range: string) {
    const target = parseRange(range)
    const rows = rowsOf(target.tab)
    for (let rowIndex = target.firstRow; rowIndex <= target.lastRow; rowIndex += 1) {
      for (let columnIndex = target.firstColumn; columnIndex <= target.lastColumn; columnIndex += 1) {
        if (rows[rowIndex]?.[columnIndex] !== undefined) rows[rowIndex][columnIndex] = ''
      }
    }
  }

  // Comme l'API Sheets : les cellules et lignes vides en fin de plage ne sont pas renvoyées.
  function read(tab: string) {
    const rows = rowsOf(tab).map((row) => {
      const copy = [...row]
      while (copy.length > 0 && copy[copy.length - 1] === '') copy.pop()
      return copy
    })
    while (rows.length > 0 && rows[rows.length - 1].length === 0) rows.pop()
    return rows
  }

  return { tabs, write, clear, read, rowsOf }
})

vi.mock('server-only', () => ({}))
vi.mock('@/lib/google-sheets', () => ({
  ensureAuthenticatedSheetTab: vi.fn(async () => undefined),
  ensureAuthenticatedSheetColumnCount: vi.fn(async () => undefined),
  getAuthenticatedSheetRows: vi.fn(async (tab: string) => ({ sheetTitle: tab, rows: sheet.read(tab) })),
  updateAuthenticatedSheetValues: vi.fn(async (updates: Array<{ range: string; values: string[][] }>) => {
    for (const update of updates) sheet.write(update.range, update.values)
  }),
  clearAuthenticatedSheetValues: vi.fn(async (range: string) => sheet.clear(range)),
}))

import {
  addTournamentMatch,
  addTournamentMatches,
  createTournament,
  deleteTournament,
  deleteTournamentMatch,
  getTournaments,
  updateTournament,
  updateTournamentMatch,
} from '@/lib/tournaments-store'
import type { Tournament } from '@/lib/tournaments-shared'

const TOURNAMENTS_TAB = '🏆 Tournois'
const MATCHES_TAB = '🏆 Matchs tournoi'

const TOURNAMENT_HEADERS = [
  'ID tournoi', 'Nom', 'Équipe', 'Terrain', 'Date début', 'Date fin', 'Périodes', 'Minutes par période',
  'Joueurs sur le terrain', 'Créé le', 'Lieu', 'Joueurs convoqués', 'Classement final', 'Adresse', 'Ville',
  'Heure rendez-vous', 'Répartition équipes', 'Joueurs ajoutés', 'Terminé',
]
const MATCH_HEADERS = [
  'ID tournoi', 'N° match', 'Date', 'Équipe', 'Colonne feuille', 'ID match', 'Phase', 'Heure', 'Adversaire',
  'Périodes', 'Minutes par période', 'Buts pour', 'Buts contre', 'Détails',
]

function tournament(overrides: Partial<Tournament> = {}): Tournament {
  return {
    id: 't-1',
    name: 'Tournoi de Noël',
    team: 'E1',
    surface: 'indoor',
    address: '12 rue du Stade',
    city: 'Genech',
    location: '12 rue du Stade, Genech',
    meetingTime: '08:45',
    startDate: '2026-12-20',
    endDate: '2026-12-20',
    periods: 1,
    minutesPerPeriod: 12,
    playersOnPitch: 5,
    convokedPlayers: [4, 7, 10],
    finalRanking: '',
    createdAt: '2026-12-01T10:00:00.000Z',
    ...overrides,
  }
}

const matchInput = {
  tournamentId: 't-1',
  date: '2026-12-20',
  team: 'E1' as const,
  stage: 'Poule',
  kickoffTime: '09:30',
  opponent: 'Templeuve',
  periods: 1 as const,
  minutesPerPeriod: 12,
}

describe('tournaments store', () => {
  beforeEach(() => {
    sheet.tabs.clear()
  })

  describe('en-têtes des onglets', () => {
    it('crée les en-têtes quand les onglets sont vides', async () => {
      expect(await getTournaments()).toEqual([])
      expect(sheet.read(TOURNAMENTS_TAB)[0]).toEqual(TOURNAMENT_HEADERS)
      expect(sheet.read(MATCHES_TAB)[0]).toEqual(MATCH_HEADERS)
    })

    it('complète les anciens en-têtes sans perdre les lignes existantes', async () => {
      sheet.tabs.set(TOURNAMENTS_TAB, [
        TOURNAMENT_HEADERS.slice(0, 10),
        ['t-old', 'Ancien tournoi', 'E2', 'outdoor', '2026-10-01', '2026-10-01', '2', '15', '8', '2026-09-01'],
      ])
      sheet.tabs.set(MATCHES_TAB, [MATCH_HEADERS.slice(0, 5)])

      const [loaded] = await getTournaments()

      expect(sheet.read(TOURNAMENTS_TAB)[0]).toEqual(TOURNAMENT_HEADERS)
      expect(sheet.read(MATCHES_TAB)[0]).toEqual(MATCH_HEADERS)
      expect(loaded).toMatchObject({
        id: 't-old',
        team: 'E2',
        surface: 'outdoor',
        playersOnPitch: 8,
        convokedPlayers: [],
        location: '',
        matches: [],
      })
    })

    it('refuse un onglet dont l’en-tête n’est pas reconnu', async () => {
      sheet.tabs.set(TOURNAMENTS_TAB, [['Autre chose']])
      await expect(getTournaments()).rejects.toThrow('n’est pas reconnu')
    })
  })

  describe('tournois', () => {
    it('relit un tournoi créé avec tous ses champs', async () => {
      await createTournament(tournament())

      const [loaded] = await getTournaments()

      expect(loaded).toEqual({ ...tournament(), matches: [] })
    })

    it('refuse de créer deux fois le même identifiant', async () => {
      await createTournament(tournament())
      await expect(createTournament(tournament({ name: 'Doublon' }))).rejects.toThrow('existe déjà')
    })

    it('reprend la ville de l’ancienne colonne Lieu quand la colonne Ville est vide', async () => {
      await createTournament(tournament({ address: '', city: '', location: '' }))
      sheet.rowsOf(TOURNAMENTS_TAB)[1][10] = 'Templeuve'

      const [loaded] = await getTournaments()

      expect(loaded).toMatchObject({ city: 'Templeuve', location: 'Templeuve' })
    })

    it('ignore les lignes incohérentes au lieu de planter', async () => {
      await createTournament(tournament({ id: 'valide' }))
      await createTournament(tournament({ id: 'surface-inconnue' }))
      await createTournament(tournament({ id: 'joueurs-incoherents' }))
      await createTournament(tournament({ id: 'date-invalide' }))
      const rows = sheet.rowsOf(TOURNAMENTS_TAB)
      rows[2][3] = 'herbe'
      rows[3][8] = '8'
      rows[4][4] = '20/12/2026'

      expect((await getTournaments()).map((item) => item.id)).toEqual(['valide'])
    })

    it('trie les tournois du plus récent au plus ancien puis par nom', async () => {
      await createTournament(tournament({ id: 'a', name: 'Zébre', startDate: '2026-11-01', endDate: '2026-11-01' }))
      await createTournament(tournament({ id: 'b', name: 'Écureuils', startDate: '2026-12-20', endDate: '2026-12-20' }))
      await createTournament(tournament({ id: 'c', name: 'Aigles', startDate: '2026-12-20', endDate: '2026-12-20' }))

      expect((await getTournaments()).map((item) => item.id)).toEqual(['c', 'b', 'a'])
    })

    it('garde un tournoi terminé, puis le rouvre', async () => {
      await createTournament(tournament({ id: 't-1' }))

      await updateTournament('t-1', (current) => ({ ...current, finished: true }))
      expect((await getTournaments())[0].finished).toBe(true)

      await updateTournament('t-1', (current) => ({ ...current, finished: false }))
      expect((await getTournaments())[0].finished).toBeUndefined()
    })

    it('met à jour un tournoi sur sa propre ligne', async () => {
      await createTournament(tournament({ id: 't-1' }))
      await createTournament(tournament({ id: 't-2', name: 'Autre' }))

      const updated = await updateTournament('t-2', (current) => ({ ...current, finalRanking: '3e', convokedPlayers: [1] }))

      expect(updated).toMatchObject({ id: 't-2', finalRanking: '3e', convokedPlayers: [1] })
      const loaded = await getTournaments()
      expect(loaded.find((item) => item.id === 't-1')).toMatchObject({ finalRanking: '', convokedPlayers: [4, 7, 10] })
      expect(loaded.find((item) => item.id === 't-2')).toMatchObject({ finalRanking: '3e', convokedPlayers: [1] })
    })

    it('signale un tournoi introuvable lors d’une mise à jour', async () => {
      await expect(updateTournament('absent', (current) => current)).rejects.toThrow('Tournoi introuvable')
    })

    it('supprime un tournoi, ses matchs et toutes ses colonnes', async () => {
      await createTournament(tournament({ id: 't-1' }))
      await createTournament(tournament({ id: 't-2', name: 'À garder' }))
      await addTournamentMatch(matchInput)
      await addTournamentMatch({ ...matchInput, tournamentId: 't-2' })

      expect(await deleteTournament('t-1')).toBe(true)

      const loaded = await getTournaments()
      expect(loaded.map((item) => item.id)).toEqual(['t-2'])
      expect(loaded[0].matches).toHaveLength(1)
      // L'adresse, la ville et l'heure de rendez-vous ne doivent pas rester dans la feuille.
      expect(sheet.read(TOURNAMENTS_TAB)[1] ?? []).toEqual([])
      expect(sheet.read(MATCHES_TAB)[1] ?? []).toEqual([])
    })

    it('indique qu’un tournoi inconnu n’a pas été supprimé', async () => {
      expect(await deleteTournament('absent')).toBe(false)
    })
  })

  describe('matchs saisis dans le tournoi', () => {
    beforeEach(async () => {
      await createTournament(tournament())
    })

    it('numérote les matchs à la suite et les relit dans l’ordre', async () => {
      const first = await addTournamentMatch(matchInput)
      const second = await addTournamentMatch({ ...matchInput, opponent: 'Cysoing', kickoffTime: '10:00' })

      expect(first).toMatchObject({ matchNumber: 1, slotColumn: 0, mode: 'pending', goalsFor: null })
      expect(second.matchNumber).toBe(2)
      expect(first.id).not.toBe(second.id)
      const [loaded] = await getTournaments()
      expect(loaded.matches.map((match) => [match.matchNumber, match.opponent])).toEqual([
        [1, 'Templeuve'],
        [2, 'Cysoing'],
      ])
    })

    it('refuse un match d’une autre équipe que celle du tournoi', async () => {
      await expect(addTournamentMatch({ ...matchInput, team: 'E2' })).rejects.toThrow('l’équipe du tournoi')
    })

    it('accepte les deux équipes pour un tournoi E1+E2', async () => {
      await createTournament(tournament({ id: 't-both', team: 'both' }))

      await addTournamentMatch({ ...matchInput, tournamentId: 't-both', team: 'E1' })
      await addTournamentMatch({ ...matchInput, tournamentId: 't-both', team: 'E2' })

      const loaded = (await getTournaments()).find((item) => item.id === 't-both')
      expect(loaded?.matches.map((match) => match.team)).toEqual(['E1', 'E2'])
    })

    it('enregistre le score, les tirs au but et les statistiques des joueurs', async () => {
      const created = await addTournamentMatch({ ...matchInput, starters: [4, 7], substitutes: [10] })

      await updateTournamentMatch('t-1', created.id, (current) => ({
        ...current,
        goalsFor: 1,
        goalsAgainst: 1,
        shootout: { goalsFor: 3, goalsAgainst: 2 },
        playedPlayers: [4, 7, 10],
        players: [{ number: 7, minutes: 12, goals: 1, assists: 0 }],
        mode: 'manual',
      }))

      const [loaded] = await getTournaments()
      expect(loaded.matches[0]).toMatchObject({
        goalsFor: 1,
        goalsAgainst: 1,
        shootout: { goalsFor: 3, goalsAgainst: 2 },
        starters: [4, 7],
        substitutes: [10],
        playedPlayers: [4, 7, 10],
        players: [{ number: 7, minutes: 12, goals: 1, assists: 0 }],
        mode: 'manual',
      })
    })

    it('transmet le tournoi au calcul de mise à jour', async () => {
      const created = await addTournamentMatch(matchInput)
      const updater = vi.fn((current) => current)

      await updateTournamentMatch('t-1', created.id, updater)

      expect(updater).toHaveBeenCalledWith(expect.objectContaining({ id: created.id }), expect.objectContaining({ id: 't-1' }))
    })

    it('signale un match introuvable', async () => {
      await expect(updateTournamentMatch('t-1', 'absent', (current) => current)).rejects.toThrow('Match de tournoi introuvable')
    })

    it('tolère des détails abîmés dans la feuille', async () => {
      const created = await addTournamentMatch(matchInput)
      const row = sheet.rowsOf(MATCHES_TAB)[1]
      row[11] = '2'
      row[12] = '0'
      row[13] = '{pas du json'

      const [loaded] = await getTournaments()

      expect(loaded.matches[0]).toMatchObject({
        id: created.id,
        goalsFor: 2,
        goalsAgainst: 0,
        mode: 'manual',
        players: [],
        starters: [],
        shootout: null,
        elapsedSeconds: 0,
      })
    })

    it('écarte les statistiques joueurs invalides et arrondit les minutes', async () => {
      await addTournamentMatch(matchInput)
      sheet.rowsOf(MATCHES_TAB)[1][13] = JSON.stringify({
        players: [
          { number: 7, minutes: 11.6, goals: 1, assists: 0 },
          { number: -1, minutes: 5, goals: 0, assists: 0 },
          { number: 4, minutes: 5, goals: -2, assists: 0 },
          null,
        ],
        starters: [7, 7, 0, '4'],
        shootout: { goalsFor: -1, goalsAgainst: 2 },
        elapsedSeconds: -30,
      })

      const [loaded] = await getTournaments()

      expect(loaded.matches[0]).toMatchObject({
        players: [{ number: 7, minutes: 12, goals: 1, assists: 0 }],
        starters: [7, 4],
        shootout: null,
        elapsedSeconds: 0,
      })
    })

    it('reprend la durée du tournoi quand celle du match est invalide', async () => {
      await addTournamentMatch(matchInput)
      const row = sheet.rowsOf(MATCHES_TAB)[1]
      row[9] = '4'
      row[10] = '90'

      const [loaded] = await getTournaments()

      expect(loaded.matches[0]).toMatchObject({ periods: 1, minutesPerPeriod: 12 })
    })

    it('supprime uniquement le match demandé', async () => {
      const first = await addTournamentMatch(matchInput)
      const second = await addTournamentMatch({ ...matchInput, opponent: 'Cysoing' })

      expect(await deleteTournamentMatch('t-1', first.id)).toBe(true)
      expect(await deleteTournamentMatch('t-1', first.id)).toBe(false)

      const [loaded] = await getTournaments()
      expect(loaded.matches.map((match) => match.id)).toEqual([second.id])
    })

    it('continue la numérotation après une suppression', async () => {
      const first = await addTournamentMatch(matchInput)
      await addTournamentMatch(matchInput)
      await deleteTournamentMatch('t-1', first.id)

      const third = await addTournamentMatch(matchInput)

      expect(third.matchNumber).toBe(3)
    })
  })

  describe('matchs liés au calendrier (ancien format)', () => {
    beforeEach(async () => {
      await createTournament(tournament({ periods: 2, minutesPerPeriod: 15 }))
    })

    it('lie des matchs du calendrier avec la durée du tournoi', async () => {
      const added = await addTournamentMatches('t-1', [
        { date: '2026-12-20', team: 'E1', slotColumn: 2 },
        { date: '2026-12-20', team: 'E1', slotColumn: 6 },
      ])

      expect(added.map((match) => [match.matchNumber, match.slotColumn])).toEqual([[1, 2], [2, 6]])
      const [loaded] = await getTournaments()
      expect(loaded.matches).toEqual([
        expect.objectContaining({ id: 'legacy-t-1-1-2', slotColumn: 2, periods: 2, minutesPerPeriod: 15, mode: 'pending' }),
        expect.objectContaining({ id: 'legacy-t-1-2-6', slotColumn: 6, periods: 2, minutesPerPeriod: 15, mode: 'pending' }),
      ])
    })

    it('refuse un même match deux fois dans la sélection', async () => {
      const match = { date: '2026-12-20', team: 'E1' as const, slotColumn: 2 }
      await expect(addTournamentMatches('t-1', [match, match])).rejects.toThrow('plusieurs fois')
    })

    it('refuse un match déjà lié à un tournoi', async () => {
      await createTournament(tournament({ id: 't-2' }))
      await addTournamentMatches('t-1', [{ date: '2026-12-20', team: 'E1', slotColumn: 2 }])

      await expect(addTournamentMatches('t-2', [{ date: '2026-12-20', team: 'E1', slotColumn: 2 }]))
        .rejects.toThrow('déjà associés')
    })

    it('ignore une ancienne ligne dont la colonne ne correspond pas à un créneau', async () => {
      sheet.write(`'${MATCHES_TAB}'!A2:E2`, [['t-1', '1', '2026-12-20', 'E1', '3']])

      const [loaded] = await getTournaments()

      expect(loaded.matches).toEqual([])
    })

    it('ne fait rien quand aucun match n’est demandé', async () => {
      expect(await addTournamentMatches('t-1', [])).toEqual([])
    })
  })
})
