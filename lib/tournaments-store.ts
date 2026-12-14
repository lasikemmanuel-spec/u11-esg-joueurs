import 'server-only'
import {
  clearAuthenticatedSheetValues,
  ensureAuthenticatedSheetTab,
  getAuthenticatedSheetRows,
  updateAuthenticatedSheetValues,
} from '@/lib/google-sheets'
import type { Tournament, TournamentMatch, TournamentSurface, TournamentWithMatches } from '@/lib/tournaments-shared'
import { getTournamentPlayersOnPitch, tournamentMatchKey } from '@/lib/tournaments-shared'

const TOURNAMENTS_TAB = '🏆 Tournois'
const TOURNAMENT_MATCHES_TAB = '🏆 Matchs tournoi'
const TOURNAMENT_HEADERS = [
  'ID tournoi', 'Nom', 'Équipe', 'Terrain', 'Date début', 'Date fin', 'Périodes', 'Minutes par période', 'Joueurs sur le terrain', 'Créé le',
]
const TOURNAMENT_MATCH_HEADERS = ['ID tournoi', 'N° match', 'Date', 'Équipe', 'Colonne feuille']

function columnName(columnIndex: number) {
  let value = columnIndex + 1
  let column = ''
  while (value > 0) {
    const remainder = (value - 1) % 26
    column = String.fromCharCode(65 + remainder) + column
    value = Math.floor((value - 1) / 26)
  }
  return column
}

function cell(row: string[] | undefined, index: number) {
  return row?.[index]?.trim() ?? ''
}

async function getTable(tab: string, headers: string[]) {
  await ensureAuthenticatedSheetTab(tab)
  const { sheetTitle, rows } = await getAuthenticatedSheetRows(tab, { cacheForSeconds: 0 })
  if (rows.length === 0 || !rows[0]?.some(Boolean)) {
    await updateAuthenticatedSheetValues([{
      range: `'${sheetTitle.replace(/'/g, "''")}'!A1:${columnName(headers.length - 1)}1`,
      values: [headers],
    }])
    return { sheetTitle, rows: [headers] }
  }
  if (headers.some((header, index) => cell(rows[0], index) !== header)) {
    throw new Error(`L’en-tête de l’onglet « ${tab} » n’est pas reconnu.`)
  }
  return { sheetTitle, rows }
}

function parseTournament(row: string[]): Tournament | null {
  const id = cell(row, 0)
  const team = cell(row, 2)
  const surface = cell(row, 3)
  const startDate = cell(row, 4)
  const endDate = cell(row, 5)
  const periods = Number(cell(row, 6))
  const minutesPerPeriod = Number(cell(row, 7))
  const playersOnPitch = Number(cell(row, 8))
  if (
    !id || !cell(row, 1) || (team !== 'E1' && team !== 'E2') || (surface !== 'indoor' && surface !== 'outdoor') ||
    !/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate) ||
    (periods !== 2 && periods !== 3) || !Number.isSafeInteger(minutesPerPeriod) ||
    minutesPerPeriod < 1 || minutesPerPeriod > 60 || playersOnPitch !== getTournamentPlayersOnPitch(surface)
  ) return null
  return {
    id,
    name: cell(row, 1),
    team,
    surface,
    startDate,
    endDate,
    periods,
    minutesPerPeriod,
    playersOnPitch,
    createdAt: cell(row, 9),
  }
}

function parseTournamentMatch(row: string[]): TournamentMatch | null {
  const tournamentId = cell(row, 0)
  const matchNumber = Number(cell(row, 1))
  const date = cell(row, 2)
  const team = cell(row, 3)
  const slotColumn = Number(cell(row, 4))
  if (
    !tournamentId || !Number.isSafeInteger(matchNumber) || matchNumber < 1 ||
    !/^\d{4}-\d{2}-\d{2}$/.test(date) || (team !== 'E1' && team !== 'E2') ||
    !Number.isSafeInteger(slotColumn) || slotColumn < 2 || (slotColumn - 2) % 4 !== 0
  ) return null
  return { tournamentId, matchNumber, date, team, slotColumn }
}

export async function getTournaments(): Promise<TournamentWithMatches[]> {
  const [tournamentTable, matchTable] = await Promise.all([
    getTable(TOURNAMENTS_TAB, TOURNAMENT_HEADERS),
    getTable(TOURNAMENT_MATCHES_TAB, TOURNAMENT_MATCH_HEADERS),
  ])
  const tournaments = tournamentTable.rows.slice(1).flatMap((row) => {
    const tournament = parseTournament(row)
    return tournament ? [tournament] : []
  })
  const matches = matchTable.rows.slice(1).flatMap((row) => {
    const match = parseTournamentMatch(row)
    return match ? [match] : []
  })
  return tournaments
    .map((tournament) => ({
      ...tournament,
      matches: matches
        .filter((match) => match.tournamentId === tournament.id)
        .sort((a, b) => a.matchNumber - b.matchNumber),
    }))
    .sort((a, b) => b.startDate.localeCompare(a.startDate) || a.name.localeCompare(b.name, 'fr-FR'))
}

export async function createTournament(tournament: Tournament): Promise<void> {
  const { sheetTitle, rows } = await getTable(TOURNAMENTS_TAB, TOURNAMENT_HEADERS)
  if (rows.slice(1).some((row) => cell(row, 0) === tournament.id)) {
    throw new Error('Cet identifiant de tournoi existe déjà.')
  }
  const targetRow = Math.max(rows.length + 1, 2)
  const values = [[
    tournament.id,
    tournament.name,
    tournament.team,
    tournament.surface,
    tournament.startDate,
    tournament.endDate,
    String(tournament.periods),
    String(tournament.minutesPerPeriod),
    String(tournament.playersOnPitch),
    tournament.createdAt,
  ]]
  await updateAuthenticatedSheetValues([{
    range: `'${sheetTitle.replace(/'/g, "''")}'!A${targetRow}:J${targetRow}`,
    values,
  }])
}

export async function deleteTournament(tournamentId: string): Promise<boolean> {
  const [tournamentTable, matchTable] = await Promise.all([
    getTable(TOURNAMENTS_TAB, TOURNAMENT_HEADERS),
    getTable(TOURNAMENT_MATCHES_TAB, TOURNAMENT_MATCH_HEADERS),
  ])
  const tournamentRowIndex = tournamentTable.rows.findIndex((row, index) => index > 0 && cell(row, 0) === tournamentId)
  if (tournamentRowIndex < 1) return false

  const matchRanges = matchTable.rows.flatMap((row, index) =>
    index > 0 && cell(row, 0) === tournamentId
      ? [`'${matchTable.sheetTitle.replace(/'/g, "''")}'!A${index + 1}:E${index + 1}`]
      : [],
  )
  await Promise.all(matchRanges.map((range) => clearAuthenticatedSheetValues(range)))
  const rowNumber = tournamentRowIndex + 1
  await clearAuthenticatedSheetValues(
    `'${tournamentTable.sheetTitle.replace(/'/g, "''")}'!A${rowNumber}:J${rowNumber}`,
  )
  return true
}

export async function addTournamentMatches(
  tournamentId: string,
  matches: Array<Pick<TournamentMatch, 'date' | 'team' | 'slotColumn'>>,
): Promise<TournamentMatch[]> {
  if (matches.length === 0) return []
  const [tournaments, table] = await Promise.all([
    getTournaments(),
    getTable(TOURNAMENT_MATCHES_TAB, TOURNAMENT_MATCH_HEADERS),
  ])
  if (!tournaments.some((tournament) => tournament.id === tournamentId)) {
    throw new Error('Tournoi introuvable. Actualise la page.')
  }
  const existing = table.rows.slice(1).flatMap((row) => {
    const match = parseTournamentMatch(row)
    return match ? [match] : []
  })
  const existingKeys = new Set(existing.map(tournamentMatchKey))
  const requestedKeys = matches.map(tournamentMatchKey)
  if (new Set(requestedKeys).size !== requestedKeys.length) {
    throw new Error('Un même match apparaît plusieurs fois dans la sélection.')
  }
  if (requestedKeys.some((key) => existingKeys.has(key))) {
    throw new Error('Un ou plusieurs matchs sont déjà associés à un tournoi.')
  }
  const alreadyLinkedTournamentIds = new Map(existing.map((match) => [tournamentMatchKey(match), match.tournamentId]))
  if (requestedKeys.some((key) => alreadyLinkedTournamentIds.has(key))) {
    throw new Error('Un ou plusieurs matchs sont déjà associés à un tournoi.')
  }

  const previousNumber = existing
    .filter((match) => match.tournamentId === tournamentId)
    .reduce((maximum, match) => Math.max(maximum, match.matchNumber), 0)
  const nextMatches = matches.map((match, index) => ({
    ...match,
    tournamentId,
    matchNumber: previousNumber + index + 1,
  }))
  const firstRow = Math.max(table.rows.length + 1, 2)
  const values = nextMatches.map((match) => [
    match.tournamentId,
    String(match.matchNumber),
    match.date,
    match.team,
    String(match.slotColumn),
  ])
  await updateAuthenticatedSheetValues([{
    range: `'${table.sheetTitle.replace(/'/g, "''")}'!A${firstRow}:E${firstRow + values.length - 1}`,
    values,
  }])
  return nextMatches
}
