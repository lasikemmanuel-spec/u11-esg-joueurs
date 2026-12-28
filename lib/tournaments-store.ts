import 'server-only'
import {
  clearAuthenticatedSheetValues,
  ensureAuthenticatedSheetColumnCount,
  ensureAuthenticatedSheetTab,
  getAuthenticatedSheetRows,
  updateAuthenticatedSheetValues,
} from '@/lib/google-sheets'
import type { LiveMatchSession } from '@/lib/live-match-shared'
import type {
  Tournament,
  TournamentMatch,
  TournamentMatchMode,
  TournamentMatchShootout,
  TournamentPlayerMatchStat,
  TournamentWithMatches,
} from '@/lib/tournaments-shared'
import { getTournamentPlayersOnPitch, normalizePlayerNumberList, normalizePlayerTeams, normalizeGuests, tournamentMatchKey } from '@/lib/tournaments-shared'

const TOURNAMENTS_TAB = '🏆 Tournois'
const TOURNAMENT_MATCHES_TAB = '🏆 Matchs tournoi'

const LEGACY_TOURNAMENT_HEADERS = [
  'ID tournoi', 'Nom', 'Équipe', 'Terrain', 'Date début', 'Date fin', 'Périodes', 'Minutes par période', 'Joueurs sur le terrain', 'Créé le',
]
const TOURNAMENT_HEADERS = [
  ...LEGACY_TOURNAMENT_HEADERS,
  'Lieu', 'Joueurs convoqués', 'Classement final', 'Adresse', 'Ville', 'Heure rendez-vous', 'Répartition équipes', 'Joueurs ajoutés',
]

const LEGACY_TOURNAMENT_MATCH_HEADERS = ['ID tournoi', 'N° match', 'Date', 'Équipe', 'Colonne feuille']
const TOURNAMENT_MATCH_HEADERS = [
  ...LEGACY_TOURNAMENT_MATCH_HEADERS,
  'ID match', 'Phase', 'Heure', 'Adversaire', 'Périodes', 'Minutes par période', 'Buts pour', 'Buts contre', 'Détails',
]

type StoredMatchDetails = {
  starters?: number[]
  substitutes?: number[]
  playedPlayers?: number[]
  players?: TournamentPlayerMatchStat[]
  shootout?: TournamentMatchShootout | null
  elapsedSeconds?: number
  mode?: TournamentMatchMode
  liveSession?: LiveMatchSession | null
}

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

function escapeTab(title: string) {
  return title.replace(/'/g, "''")
}

async function getTable(
  tab: string,
  headers: string[],
  legacyHeaders: string[],
  options: { cacheForSeconds?: number } = {},
) {
  await ensureAuthenticatedSheetTab(tab)
  await ensureAuthenticatedSheetColumnCount(tab, headers.length)
  const { sheetTitle, rows } = await getAuthenticatedSheetRows(tab, options)
  if (rows.length === 0 || !rows[0]?.some(Boolean)) {
    await updateAuthenticatedSheetValues([{
      range: `'${escapeTab(sheetTitle)}'!A1:${columnName(headers.length - 1)}1`,
      values: [headers],
    }])
    return { sheetTitle, rows: [headers] }
  }

  const hasLegacyPrefix = legacyHeaders.every((header, index) => cell(rows[0], index) === header)
  if (!hasLegacyPrefix) {
    throw new Error(`L’en-tête de l’onglet « ${tab} » n’est pas reconnu.`)
  }

  const needsHeaderUpgrade = headers.some((header, index) => cell(rows[0], index) !== header)
  if (needsHeaderUpgrade) {
    await updateAuthenticatedSheetValues([{
      range: `'${escapeTab(sheetTitle)}'!A1:${columnName(headers.length - 1)}1`,
      values: [headers],
    }])
    const updatedRows = rows.map((row, index) => (index === 0 ? headers : row))
    return { sheetTitle, rows: updatedRows }
  }

  return { sheetTitle, rows }
}

function parseNumberListCell(raw: string): number[] {
  if (!raw) return []
  return normalizePlayerNumberList(raw.split(',').map((part) => Number(part.trim())))
}

/** Cellule « 4:E1,7:E2 ». */
function parsePlayerTeamsCell(raw: string, convokedPlayers: number[]) {
  return normalizePlayerTeams(Object.fromEntries(raw.split(',').map((part) => part.trim().split(':'))), convokedPlayers)
}

function parseGuestsCell(raw: string) {
  try {
    return normalizeGuests(JSON.parse(raw))
  } catch {
    return []
  }
}

function parseTournament(row: string[]): Tournament | null {
  const id = cell(row, 0)
  const name = cell(row, 1)
  const team = cell(row, 2)
  const surface = cell(row, 3)
  const startDate = cell(row, 4)
  const endDate = cell(row, 5)
  const periods = Number(cell(row, 6))
  const minutesPerPeriod = Number(cell(row, 7))
  const playersOnPitch = Number(cell(row, 8))
  if (
    !id || !name || (team !== 'E1' && team !== 'E2' && team !== 'both') || (surface !== 'indoor' && surface !== 'outdoor') ||
    !/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate) ||
    (periods !== 1 && periods !== 2 && periods !== 3) || !Number.isSafeInteger(minutesPerPeriod) ||
    minutesPerPeriod < 1 || minutesPerPeriod > 60 || playersOnPitch !== getTournamentPlayersOnPitch(surface)
  ) return null
  const address = cell(row, 13)
  const city = cell(row, 14) || cell(row, 10)
  return {
    id,
    name,
    team,
    surface,
    startDate,
    endDate,
    periods,
    minutesPerPeriod,
    playersOnPitch,
    createdAt: cell(row, 9),
    address,
    city,
    meetingTime: cell(row, 15),
    location: [address, city].filter(Boolean).join(', '),
    convokedPlayers: parseNumberListCell(cell(row, 11)),
    ...(cell(row, 16) ? { playerTeams: parsePlayerTeamsCell(cell(row, 16), parseNumberListCell(cell(row, 11))) } : {}),
    ...(cell(row, 17) ? { guests: parseGuestsCell(cell(row, 17)) } : {}),
    finalRanking: cell(row, 12),
  }
}

function parseScoreCell(raw: string): number | null {
  if (!raw) return null
  const value = Number(raw)
  return Number.isSafeInteger(value) && value >= 0 ? value : null
}

function parseDetailsCell(raw: string): StoredMatchDetails {
  if (!raw) return {}
  try {
    const parsed = JSON.parse(raw) as unknown
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    return parsed as StoredMatchDetails
  } catch {
    return {}
  }
}

function parseTournamentMatch(row: string[], tournamentDefaults?: Map<string, Tournament>): TournamentMatch | null {
  const tournamentId = cell(row, 0)
  const matchNumber = Number(cell(row, 1))
  const date = cell(row, 2)
  const team = cell(row, 3)
  const rawSlotColumn = cell(row, 4)
  const slotColumn = rawSlotColumn ? Number(rawSlotColumn) : 0
  const matchId = cell(row, 5)

  if (
    !tournamentId || !Number.isSafeInteger(matchNumber) || matchNumber < 1 ||
    !/^\d{4}-\d{2}-\d{2}$/.test(date) || (team !== 'E1' && team !== 'E2')
  ) return null

  const parent = tournamentDefaults?.get(tournamentId)

  if (!matchId) {
    if (!Number.isSafeInteger(slotColumn) || slotColumn < 2 || (slotColumn - 2) % 4 !== 0) return null
    return {
      id: `legacy-${tournamentId}-${matchNumber}-${slotColumn}`,
      tournamentId,
      matchNumber,
      date,
      team,
      slotColumn,
      stage: '',
      kickoffTime: '',
      opponent: '',
      periods: parent?.periods ?? 2,
      minutesPerPeriod: parent?.minutesPerPeriod ?? 10,
      goalsFor: null,
      goalsAgainst: null,
      shootout: null,
      starters: [],
      substitutes: [],
      playedPlayers: [],
      players: [],
      elapsedSeconds: 0,
      mode: 'pending',
      liveSession: null,
    }
  }

  const parsedPeriods = Number(cell(row, 9))
  const periods: 1 | 2 | 3 = parsedPeriods === 1 || parsedPeriods === 2 || parsedPeriods === 3
    ? parsedPeriods
    : parent?.periods ?? 2
  const parsedMinutes = Number(cell(row, 10))
  const minutesPerPeriod = Number.isSafeInteger(parsedMinutes) && parsedMinutes >= 1 && parsedMinutes <= 60
    ? parsedMinutes
    : parent?.minutesPerPeriod ?? 10
  const goalsFor = parseScoreCell(cell(row, 11))
  const goalsAgainst = parseScoreCell(cell(row, 12))
  const details = parseDetailsCell(cell(row, 13))

  const mode: TournamentMatchMode = details.mode === 'live' || details.mode === 'manual' || details.mode === 'pending'
    ? details.mode
    : goalsFor !== null && goalsAgainst !== null
      ? 'manual'
      : 'pending'

  const players: TournamentPlayerMatchStat[] = Array.isArray(details.players)
    ? details.players.flatMap((item) => {
        if (!item || typeof item !== 'object') return []
        const number = Number(item.number)
        const minutes = Number(item.minutes ?? 0)
        const goals = Number(item.goals ?? 0)
        const assists = Number(item.assists ?? 0)
        if (
          !Number.isSafeInteger(number) || number <= 0 ||
          !Number.isFinite(minutes) || minutes < 0 ||
          !Number.isSafeInteger(goals) || goals < 0 ||
          !Number.isSafeInteger(assists) || assists < 0
        ) return []
        const seconds = Number(item.seconds)
        return [{ number, minutes: Math.round(minutes), ...(Number.isSafeInteger(seconds) && seconds >= 0 ? { seconds } : {}), goals, assists }]
      })
    : []

  const shootout = details.shootout &&
    Number.isSafeInteger(details.shootout.goalsFor) && details.shootout.goalsFor >= 0 &&
    Number.isSafeInteger(details.shootout.goalsAgainst) && details.shootout.goalsAgainst >= 0
    ? { goalsFor: details.shootout.goalsFor, goalsAgainst: details.shootout.goalsAgainst }
    : null

  return {
    id: matchId,
    tournamentId,
    matchNumber,
    date,
    team,
    slotColumn: 0,
    stage: cell(row, 6),
    kickoffTime: cell(row, 7),
    opponent: cell(row, 8),
    periods,
    minutesPerPeriod,
    goalsFor,
    goalsAgainst,
    shootout,
    starters: normalizePlayerNumberList(details.starters),
    substitutes: normalizePlayerNumberList(details.substitutes),
    playedPlayers: normalizePlayerNumberList(details.playedPlayers),
    players,
    elapsedSeconds: typeof details.elapsedSeconds === 'number' && Number.isFinite(details.elapsedSeconds) && details.elapsedSeconds >= 0
      ? Math.round(details.elapsedSeconds)
      : 0,
    mode,
    liveSession: details.liveSession ?? null,
  }
}

function serializeTournamentRow(tournament: Tournament): string[] {
  return [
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
    tournament.location,
    tournament.convokedPlayers.join(','),
    tournament.finalRanking,
    tournament.address,
    tournament.city,
    tournament.meetingTime ?? '',
    Object.entries(normalizePlayerTeams(tournament.playerTeams, tournament.convokedPlayers))
      .map(([number, team]) => `${number}:${team}`)
      .join(','),
    tournament.guests?.length ? JSON.stringify(tournament.guests) : '',
  ]
}

function serializeTournamentMatchRow(match: TournamentMatch): string[] {
  const details: StoredMatchDetails = {
    starters: match.starters,
    substitutes: match.substitutes,
    playedPlayers: match.playedPlayers,
    players: match.players,
    shootout: match.shootout,
    elapsedSeconds: match.elapsedSeconds,
    mode: match.mode,
    liveSession: match.liveSession,
  }
  return [
    match.tournamentId,
    String(match.matchNumber),
    match.date,
    match.team,
    String(match.slotColumn),
    match.id,
    match.stage,
    match.kickoffTime,
    match.opponent,
    String(match.periods),
    String(match.minutesPerPeriod),
    match.goalsFor === null ? '' : String(match.goalsFor),
    match.goalsAgainst === null ? '' : String(match.goalsAgainst),
    JSON.stringify(details),
  ]
}

export async function getTournaments(options: { cacheForSeconds?: number } = {}): Promise<TournamentWithMatches[]> {
  const [tournamentTable, matchTable] = await Promise.all([
    getTable(TOURNAMENTS_TAB, TOURNAMENT_HEADERS, LEGACY_TOURNAMENT_HEADERS, options),
    getTable(TOURNAMENT_MATCHES_TAB, TOURNAMENT_MATCH_HEADERS, LEGACY_TOURNAMENT_MATCH_HEADERS, options),
  ])
  const tournaments = tournamentTable.rows.slice(1).flatMap((row) => {
    const tournament = parseTournament(row)
    return tournament ? [tournament] : []
  })
  const tournamentById = new Map(tournaments.map((item) => [item.id, item]))
  const matches = matchTable.rows.slice(1).flatMap((row) => {
    const match = parseTournamentMatch(row, tournamentById)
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
  const { sheetTitle, rows } = await getTable(TOURNAMENTS_TAB, TOURNAMENT_HEADERS, LEGACY_TOURNAMENT_HEADERS)
  if (rows.slice(1).some((row) => cell(row, 0) === tournament.id)) {
    throw new Error('Cet identifiant de tournoi existe déjà.')
  }
  const targetRow = Math.max(rows.length + 1, 2)
  await updateAuthenticatedSheetValues([{
    range: `'${escapeTab(sheetTitle)}'!A${targetRow}:${columnName(TOURNAMENT_HEADERS.length - 1)}${targetRow}`,
    values: [serializeTournamentRow(tournament)],
  }])
}

export async function updateTournament(
  tournamentId: string,
  updater: (current: Tournament) => Tournament,
): Promise<Tournament> {
  const { sheetTitle, rows } = await getTable(TOURNAMENTS_TAB, TOURNAMENT_HEADERS, LEGACY_TOURNAMENT_HEADERS)
  const rowIndex = rows.findIndex((row, index) => index > 0 && cell(row, 0) === tournamentId)
  if (rowIndex < 1) {
    throw new Error('Tournoi introuvable. Actualise la page.')
  }
  const current = parseTournament(rows[rowIndex])
  if (!current) {
    throw new Error('Les données de ce tournoi sont invalides.')
  }
  const next = updater(current)
  const rowNumber = rowIndex + 1
  await updateAuthenticatedSheetValues([{
    range: `'${escapeTab(sheetTitle)}'!A${rowNumber}:${columnName(TOURNAMENT_HEADERS.length - 1)}${rowNumber}`,
    values: [serializeTournamentRow(next)],
  }])
  return next
}

export async function deleteTournament(tournamentId: string): Promise<boolean> {
  const [tournamentTable, matchTable] = await Promise.all([
    getTable(TOURNAMENTS_TAB, TOURNAMENT_HEADERS, LEGACY_TOURNAMENT_HEADERS),
    getTable(TOURNAMENT_MATCHES_TAB, TOURNAMENT_MATCH_HEADERS, LEGACY_TOURNAMENT_MATCH_HEADERS),
  ])
  const tournamentRowIndex = tournamentTable.rows.findIndex((row, index) => index > 0 && cell(row, 0) === tournamentId)
  if (tournamentRowIndex < 1) return false

  const matchRanges = matchTable.rows.flatMap((row, index) =>
    index > 0 && cell(row, 0) === tournamentId
      ? [`'${escapeTab(matchTable.sheetTitle)}'!A${index + 1}:${columnName(TOURNAMENT_MATCH_HEADERS.length - 1)}${index + 1}`]
      : [],
  )
  await Promise.all(matchRanges.map((range) => clearAuthenticatedSheetValues(range)))
  const rowNumber = tournamentRowIndex + 1
  await clearAuthenticatedSheetValues(
    `'${escapeTab(tournamentTable.sheetTitle)}'!A${rowNumber}:${columnName(TOURNAMENT_HEADERS.length - 1)}${rowNumber}`,
  )
  return true
}

export async function addTournamentMatch(input: {
  tournamentId: string
  date: string
  team: 'E1' | 'E2'
  stage: string
  kickoffTime: string
  opponent: string
  periods: 1 | 2 | 3
  minutesPerPeriod: number
  starters?: number[]
  substitutes?: number[]
}): Promise<TournamentMatch> {
  const [tournaments, table] = await Promise.all([
    getTournaments(),
    getTable(TOURNAMENT_MATCHES_TAB, TOURNAMENT_MATCH_HEADERS, LEGACY_TOURNAMENT_MATCH_HEADERS),
  ])
  const tournament = tournaments.find((item) => item.id === input.tournamentId)
  if (!tournament) {
    throw new Error('Tournoi introuvable. Actualise la page.')
  }
  if (tournament.team !== 'both' && tournament.team !== input.team) {
    throw new Error('Ce match doit appartenir à l’équipe du tournoi.')
  }
  const tournamentDefaults = new Map(tournaments.map((item) => [item.id, item]))
  const existing = table.rows.slice(1).flatMap((row) => {
    const match = parseTournamentMatch(row, tournamentDefaults)
    return match ? [match] : []
  })
  const previousNumber = existing
    .filter((match) => match.tournamentId === input.tournamentId)
    .reduce((maximum, match) => Math.max(maximum, match.matchNumber), 0)

  const created: TournamentMatch = {
    id: crypto.randomUUID(),
    tournamentId: input.tournamentId,
    matchNumber: previousNumber + 1,
    date: input.date,
    team: input.team,
    slotColumn: 0,
    stage: input.stage,
    kickoffTime: input.kickoffTime,
    opponent: input.opponent,
    periods: input.periods,
    minutesPerPeriod: input.minutesPerPeriod,
    goalsFor: null,
    goalsAgainst: null,
    shootout: null,
    starters: input.starters ?? [],
    substitutes: input.substitutes ?? [],
    playedPlayers: [],
    players: [],
    elapsedSeconds: 0,
    mode: 'pending',
    liveSession: null,
  }
  const targetRow = Math.max(table.rows.length + 1, 2)
  await updateAuthenticatedSheetValues([{
    range: `'${escapeTab(table.sheetTitle)}'!A${targetRow}:N${targetRow}`,
    values: [serializeTournamentMatchRow(created)],
  }])
  return created
}

export async function updateTournamentMatch(
  tournamentId: string,
  matchId: string,
  updater: (current: TournamentMatch, tournament: Tournament) => TournamentMatch,
): Promise<TournamentMatch> {
  const [tournaments, table] = await Promise.all([
    getTournaments(),
    getTable(TOURNAMENT_MATCHES_TAB, TOURNAMENT_MATCH_HEADERS, LEGACY_TOURNAMENT_MATCH_HEADERS),
  ])
  const tournament = tournaments.find((item) => item.id === tournamentId)
  if (!tournament) {
    throw new Error('Tournoi introuvable. Actualise la page.')
  }
  const tournamentDefaults = new Map(tournaments.map((item) => [item.id, item]))
  const rowIndex = table.rows.findIndex((row, index) =>
    index > 0 && cell(row, 0) === tournamentId && cell(row, 5) === matchId,
  )
  if (rowIndex < 1) {
    throw new Error('Match de tournoi introuvable. Actualise la page.')
  }
  const current = parseTournamentMatch(table.rows[rowIndex], tournamentDefaults)
  if (!current) {
    throw new Error('Les données de ce match de tournoi sont invalides.')
  }
  const next = updater(current, tournament)
  const rowNumber = rowIndex + 1
  await updateAuthenticatedSheetValues([{
    range: `'${escapeTab(table.sheetTitle)}'!A${rowNumber}:N${rowNumber}`,
    values: [serializeTournamentMatchRow(next)],
  }])
  return next
}

export async function deleteTournamentMatch(tournamentId: string, matchId: string): Promise<boolean> {
  const table = await getTable(TOURNAMENT_MATCHES_TAB, TOURNAMENT_MATCH_HEADERS, LEGACY_TOURNAMENT_MATCH_HEADERS)
  const rowIndex = table.rows.findIndex((row, index) =>
    index > 0 && cell(row, 0) === tournamentId && cell(row, 5) === matchId,
  )
  if (rowIndex < 1) return false
  const rowNumber = rowIndex + 1
  await clearAuthenticatedSheetValues(`'${escapeTab(table.sheetTitle)}'!A${rowNumber}:N${rowNumber}`)
  return true
}

export async function addTournamentMatches(
  tournamentId: string,
  matches: Array<Pick<TournamentMatch, 'date' | 'team' | 'slotColumn'>>,
): Promise<TournamentMatch[]> {
  if (matches.length === 0) return []
  const [tournaments, table] = await Promise.all([
    getTournaments(),
    getTable(TOURNAMENT_MATCHES_TAB, TOURNAMENT_MATCH_HEADERS, LEGACY_TOURNAMENT_MATCH_HEADERS),
  ])
  const tournament = tournaments.find((item) => item.id === tournamentId)
  if (!tournament) {
    throw new Error('Tournoi introuvable. Actualise la page.')
  }
  const tournamentDefaults = new Map(tournaments.map((item) => [item.id, item]))
  const existing = table.rows.slice(1).flatMap((row) => {
    const match = parseTournamentMatch(row, tournamentDefaults)
    return match ? [match] : []
  })
  const legacyExisting = existing.filter((match) => match.slotColumn >= 2)
  const existingKeys = new Set(legacyExisting.map(tournamentMatchKey))
  const requestedKeys = matches.map(tournamentMatchKey)
  if (new Set(requestedKeys).size !== requestedKeys.length) {
    throw new Error('Un même match apparaît plusieurs fois dans la sélection.')
  }
  if (requestedKeys.some((key) => existingKeys.has(key))) {
    throw new Error('Un ou plusieurs matchs sont déjà associés à un tournoi.')
  }

  const previousNumber = existing
    .filter((match) => match.tournamentId === tournamentId)
    .reduce((maximum, match) => Math.max(maximum, match.matchNumber), 0)
  const nextMatches: TournamentMatch[] = matches.map((match, index) => ({
    id: `legacy-${tournamentId}-${previousNumber + index + 1}-${match.slotColumn}`,
    tournamentId,
    matchNumber: previousNumber + index + 1,
    date: match.date,
    team: match.team,
    slotColumn: match.slotColumn,
    stage: '',
    kickoffTime: '',
    opponent: '',
    periods: tournament.periods,
    minutesPerPeriod: tournament.minutesPerPeriod,
    goalsFor: null,
    goalsAgainst: null,
    shootout: null,
    starters: [],
    substitutes: [],
    playedPlayers: [],
    players: [],
    elapsedSeconds: 0,
    mode: 'pending',
    liveSession: null,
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
    range: `'${escapeTab(table.sheetTitle)}'!A${firstRow}:E${firstRow + values.length - 1}`,
    values,
  }])
  return nextMatches
}
