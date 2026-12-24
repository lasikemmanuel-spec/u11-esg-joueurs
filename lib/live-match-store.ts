import 'server-only'
import {
  ensureAuthenticatedSheetTab,
  getAuthenticatedSheetRows,
  setAuthenticatedSheetDropdownValues,
  updateAuthenticatedSheetValues,
} from '@/lib/google-sheets'
import {
  formatLiveMinute,
  getLiveMatchFormat,
  type LiveMatchEvent,
  type LiveMatchHistoryEntry,
  type LiveMatchSession,
  type LiveMatchSummary,
} from '@/lib/live-match-shared'
import { MATCH_RESULT_LABELS, MATCH_RESULT_STATUSES } from '@/lib/match-result-options'
import { MATCH_TABS, type MatchSheetEntry } from '@/lib/match-results'

const LIVE_MATCH_TAB = '⚽ Matchs en direct'
const LIVE_MATCH_HEADERS = ['Clé du match', 'Date', 'Équipe', 'Colonne', 'Données live']
const LIVE_MATCH_HISTORY_TAB = '⚽ Historique feuilles de match'
const LIVE_MATCH_HISTORY_HEADERS = ['Clé historique', 'Archivé le', 'Date', 'Équipe', 'Feuille complète', 'Changements']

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

function sessionKey(session: Pick<LiveMatchSession, 'date' | 'team' | 'slotColumn'>) {
  return `${dateKey(session.date)}-${session.team}-${session.slotColumn}`
}

function formatSubstitutionLog(events: LiveMatchEvent[], session: LiveMatchSession) {
  const substitutions = events.filter((event) => event.kind === 'substitution')
  if (substitutions.length === 0) return 'Aucun changement'
  return substitutions.map((event) =>
    `${formatLiveMinute(event.minute, getLiveMatchFormat(session))} : n° ${event.playerOut} sort, n° ${event.playerIn} entre`,
  ).join('\n')
}

async function getLiveRows(options: { cacheForSeconds?: number } = {}) {
  await ensureAuthenticatedSheetTab(LIVE_MATCH_TAB)
  const { sheetTitle, rows } = await getAuthenticatedSheetRows(LIVE_MATCH_TAB, options)
  if (rows.length === 0 || !rows[0].some(Boolean)) {
    await updateAuthenticatedSheetValues([{
      range: `'${sheetTitle.replace(/'/g, "''")}'!A1:E1`,
      values: [LIVE_MATCH_HEADERS],
    }])
    return { sheetTitle, rows: [LIVE_MATCH_HEADERS, ...rows.slice(1)] }
  }
  return { sheetTitle, rows }
}

async function getHistoryRows(options: { cacheForSeconds?: number } = {}) {
  await ensureAuthenticatedSheetTab(LIVE_MATCH_HISTORY_TAB)
  const { sheetTitle, rows } = await getAuthenticatedSheetRows(LIVE_MATCH_HISTORY_TAB, options)
  if (rows.length === 0 || !rows[0].some(Boolean)) {
    await updateAuthenticatedSheetValues([{
      range: `'${sheetTitle.replace(/'/g, "''")}'!A1:F1`,
      values: [LIVE_MATCH_HISTORY_HEADERS],
    }])
    return { sheetTitle, rows: [LIVE_MATCH_HISTORY_HEADERS, ...rows.slice(1)] }
  }

  const escapedTitle = sheetTitle.replace(/'/g, "''")
  const migratedRows = rows.map((row) => [...row])
  const updates: Array<{ range: string; values: string[][] }> = []
  if (migratedRows[0][5] !== LIVE_MATCH_HISTORY_HEADERS[5]) {
    const header = [...migratedRows[0]]
    header[5] = LIVE_MATCH_HISTORY_HEADERS[5]
    migratedRows[0] = header
    updates.push({
      range: `'${escapedTitle}'!F1`,
      values: [[LIVE_MATCH_HISTORY_HEADERS[5]]],
    })
  }

  migratedRows.forEach((row, index) => {
    if (index === 0 || !row[4] || row[5]) return
    let entry: LiveMatchHistoryEntry
    try {
      entry = JSON.parse(row[4]) as LiveMatchHistoryEntry
    } catch (error) {
      console.error('Les données archivées d’une feuille de match sont illisibles:', error)
      throw new Error('Les données archivées d’une feuille de match sont illisibles.')
    }
    if (!entry.session || !Array.isArray(entry.session.events)) {
      throw new Error('Les données archivées d’une feuille de match sont invalides.')
    }
    const changes = formatSubstitutionLog(entry.session.events, entry.session)
    row[5] = changes
    updates.push({
      range: `'${escapedTitle}'!F${index + 1}`,
      values: [[changes]],
    })
  })

  if (updates.length > 0) await updateAuthenticatedSheetValues(updates)
  return { sheetTitle, rows: migratedRows }
}

export async function archiveLiveMatchHistory(
  session: LiveMatchSession,
  match: Pick<MatchSheetEntry, 'opponent' | 'competition' | 'homeAway' | 'kickoffTime'>,
) {
  if (!session.completed || !session.historyStartedAt) return
  const entry: LiveMatchHistoryEntry = {
    id: `${session.date}-${session.team}-${session.slotColumn}-${session.historyStartedAt}`,
    archivedAt: new Date().toISOString(),
    match,
    session,
  }
  const { sheetTitle, rows } = await getHistoryRows()
  if (rows.some((row, index) => index > 0 && row[0] === entry.id)) return

  const rowIndex = rows.length
  const escapedTitle = sheetTitle.replace(/'/g, "''")
  await updateAuthenticatedSheetValues([{
    range: `'${escapedTitle}'!A${rowIndex + 1}:F${rowIndex + 1}`,
    values: [[
      entry.id,
      entry.archivedAt,
      session.date,
      session.team,
      JSON.stringify(entry),
      formatSubstitutionLog(session.events, session),
    ]],
  }])
}

export async function updateLiveMatchHistoryEntry(entry: LiveMatchHistoryEntry): Promise<void> {
  const { sheetTitle, rows } = await getHistoryRows({ cacheForSeconds: 0 })
  const rowIndex = rows.findIndex((row, index) => index > 0 && row[0] === entry.id)
  if (rowIndex < 0) throw new Error(`Feuille archivée introuvable : ${entry.id}`)
  const escapedTitle = sheetTitle.replace(/'/g, "''")
  await updateAuthenticatedSheetValues([{
    range: `'${escapedTitle}'!E${rowIndex + 1}`,
    values: [[JSON.stringify(entry)]],
  }])
}

export async function getSavedLiveMatchHistory(options: { cacheForSeconds?: number } = {}) {
  const { rows } = await getHistoryRows(options)
  return rows.flatMap((row, index) => {
    if (index === 0 || !row[4]) return []
    try {
      return [JSON.parse(row[4]) as LiveMatchHistoryEntry]
    } catch (error) {
      console.error('Les données archivées d’une feuille de match sont illisibles:', error)
      throw new Error('Les données archivées d’une feuille de match sont illisibles.')
    }
  })
}

export async function getSavedLiveMatch(
  match: Pick<MatchSheetEntry, 'date' | 'team' | 'slotColumn'>,
  options: { cacheForSeconds?: number } = {},
) {
  const { rows } = await getLiveRows(options)
  const key = sessionKey({ ...match, date: match.date })
  const row = rows.find((item, index) => index > 0 && item[0] === key)
  if (!row?.[4]) return null
  try {
    return JSON.parse(row[4]) as LiveMatchSession
  } catch (error) {
    console.error('Les données sauvegardées du match en direct sont illisibles:', error)
    throw new Error('Les données sauvegardées de ce match sont illisibles.')
  }
}

export async function getSavedLiveMatches(options: { cacheForSeconds?: number } = {}) {
  const { rows } = await getLiveRows(options)
  return rows.flatMap((row, index) => {
    if (index === 0 || !row[4]) return []
    try {
      return [JSON.parse(row[4]) as LiveMatchSession]
    } catch (error) {
      console.error('Les données sauvegardées du match en direct sont illisibles:', error)
      throw new Error('Les données sauvegardées d’un match en direct sont illisibles.')
    }
  })
}

export async function saveLiveMatchSession(session: LiveMatchSession) {
  const { sheetTitle, rows } = await getLiveRows()
  const key = sessionKey(session)
  const existingIndex = rows.findIndex((row, index) => index > 0 && row[0] === key)
  const rowIndex = existingIndex >= 0 ? existingIndex : rows.length
  const escapedTitle = sheetTitle.replace(/'/g, "''")
  await updateAuthenticatedSheetValues([{
    range: `'${escapedTitle}'!A${rowIndex + 1}:E${rowIndex + 1}`,
    values: [[key, session.date, session.team, String(session.slotColumn), JSON.stringify(session)]],
  }])
}

export async function resetFinalizedLiveMatch(session: LiveMatchSession) {
  const live = await getLiveRows()
  const liveRowIndex = live.rows.findIndex((row, index) => index > 0 && row[0] === sessionKey(session))
  if (liveRowIndex < 0) throw new Error('Le direct sauvegardé est introuvable.')

  const tab = MATCH_TABS[session.team]
  const matchSheet = await getAuthenticatedSheetRows(tab)
  const { dateRowIndex, playerRows } = findMatchRows(matchSheet.rows, session)
  const escapedMatchTitle = matchSheet.sheetTitle.replace(/'/g, "''")
  const escapedLiveTitle = live.sheetTitle.replace(/'/g, "''")
  const cellRange = (column: number, rowIndex: number) =>
    `'${escapedMatchTitle}'!${columnName(column)}${rowIndex + 1}`
  const updates: Array<{ range: string; values: string[][] }> = [
    {
      range: `'${escapedLiveTitle}'!A${liveRowIndex + 1}:E${liveRowIndex + 1}`,
      values: [[sessionKey(session), session.date, session.team, String(session.slotColumn), JSON.stringify(session)]],
    },
    { range: cellRange(session.slotColumn, dateRowIndex + 3), values: [['']] },
    { range: cellRange(session.slotColumn, dateRowIndex + 4), values: [['']] },
    { range: cellRange(session.slotColumn, dateRowIndex + 5), values: [['']] },
  ]

  for (const number of [...session.starters, ...session.substitutes]) {
    const rowIndex = playerRows.get(number)
    if (rowIndex === undefined) throw new Error(`Le joueur n°${number} est introuvable dans la feuille ${session.team}.`)
    updates.push({
      range: `${cellRange(session.slotColumn + 1, rowIndex)}:${columnName(session.slotColumn + 3)}${rowIndex + 1}`,
      values: [['', '', '']],
    })
  }

  await updateAuthenticatedSheetValues(updates)
}

function normalizeHeader(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('fr-FR').replace(/[^a-z]/g, '')
}

function dateKey(value: string) {
  const iso = value.trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)
  if (iso) return `${iso[1]}-${iso[2].padStart(2, '0')}-${iso[3].padStart(2, '0')}`
  const french = value.trim().match(/^(\d{1,2})[/. -](\d{1,2})[/. -](\d{4})$/)
  if (french) return `${french[3]}-${french[2].padStart(2, '0')}-${french[1].padStart(2, '0')}`
  return ''
}

function findMatchRows(rows: string[][], match: LiveMatchSession) {
  const dateRowIndex = rows.findIndex((row) =>
    row.some((value, column) => column >= 2 && dateKey(value) !== ''),
  )
  if (dateRowIndex < 1 || dateKey(rows[dateRowIndex]?.[match.slotColumn] ?? '') !== match.date) {
    throw new Error('La date du match ne correspond plus à la colonne de sa feuille.')
  }
  const roleHeaderRowIndex = rows.findIndex((row) =>
    normalizeHeader(row[match.slotColumn] ?? '') === 'titrem',
  )
  if (roleHeaderRowIndex < 0) throw new Error('Les colonnes de la feuille de match sont introuvables.')
  const headers = rows[roleHeaderRowIndex]
  const statColumns = [match.slotColumn + 1, match.slotColumn + 2, match.slotColumn + 3]
  const findStatColumn = (acceptedHeaders: string[]) => {
    const matches = statColumns.filter((column) =>
      acceptedHeaders.includes(normalizeHeader(headers[column] ?? '')),
    )
    if (matches.length !== 1) {
      throw new Error('Les colonnes Min/MN, Buts/BUT et Passes/PASSE doivent apparaître une seule fois après Tit/Rem. Aucune donnée n’a été modifiée.')
    }
    return matches[0]
  }
  const statColumnIndexes = {
    minutes: findStatColumn(['min', 'mn', 'minutes']),
    goals: findStatColumn(['but', 'buts']),
    assists: findStatColumn(['passe', 'passes']),
  }
  const playerRows = new Map<number, number>()
  for (let rowIndex = roleHeaderRowIndex + 1; rowIndex < rows.length; rowIndex += 1) {
    const number = Number.parseInt(rows[rowIndex][0] ?? '', 10)
    if (!Number.isSafeInteger(number) || !rows[rowIndex][1]?.trim()) continue
    if (playerRows.has(number)) throw new Error(`Le joueur n°${number} apparaît plusieurs fois dans la feuille.`)
    playerRows.set(number, rowIndex)
  }
  return { dateRowIndex, playerRows, statColumnIndexes }
}

export async function finalizeLiveMatch(session: LiveMatchSession, summary: LiveMatchSummary) {
  const tab = MATCH_TABS[session.team]
  const { sheetTitle, rows } = await getAuthenticatedSheetRows(tab)
  const { dateRowIndex, playerRows, statColumnIndexes } = findMatchRows(rows, session)
  const resultRow = dateRowIndex + 3
  const goalsForRow = dateRowIndex + 4
  const goalsAgainstRow = dateRowIndex + 5
  const existingScore = [
    rows[resultRow]?.[session.slotColumn] ?? '',
    rows[goalsForRow]?.[session.slotColumn] ?? '',
    rows[goalsAgainstRow]?.[session.slotColumn] ?? '',
  ]
  const outcome = summary.goalsFor > summary.goalsAgainst
    ? MATCH_RESULT_LABELS.win
    : summary.goalsFor < summary.goalsAgainst
      ? MATCH_RESULT_LABELS.loss
      : MATCH_RESULT_LABELS.draw
  const expectedScore = [outcome, String(summary.goalsFor), String(summary.goalsAgainst)]
  const scoreAlreadySaved = existingScore.every((value, index) => value === expectedScore[index])
  if (existingScore.some(Boolean) && !scoreAlreadySaved) {
    throw new Error('Un résultat existe déjà dans cette feuille. Vérifie-le avant de remplacer les données.')
  }

  const sheetWidth = Math.max(
    session.slotColumn + 1,
    ...rows.map((row) => row.length),
  )
  await setAuthenticatedSheetDropdownValues(
    sheetTitle,
    resultRow,
    Array.from({ length: Math.ceil((sheetWidth - 2) / 4) }, (_, index) => 2 + index * 4),
    [...MATCH_RESULT_STATUSES],
  )

  const escapedTitle = sheetTitle.replace(/'/g, "''")
  const updates: Array<{ range: string; values: (string | number)[][] }> = []
  const cellRange = (column: number, rowIndex: number) =>
    `'${escapedTitle}'!${columnName(column)}${rowIndex + 1}`
  if (!scoreAlreadySaved) {
    updates.push(
      { range: cellRange(session.slotColumn, resultRow), values: [[outcome]] },
      { range: cellRange(session.slotColumn, goalsForRow), values: [[summary.goalsFor]] },
      { range: cellRange(session.slotColumn, goalsAgainstRow), values: [[summary.goalsAgainst]] },
    )
  }

  for (const player of summary.players) {
    const rowIndex = playerRows.get(player.number)
    if (rowIndex === undefined) {
      throw new Error(`Le joueur n°${player.number} est introuvable dans la feuille ${session.team}.`)
    }
    const statValues = [
      { column: statColumnIndexes.minutes, value: player.minutes },
      { column: statColumnIndexes.goals, value: player.goals },
      { column: statColumnIndexes.assists, value: player.assists },
    ]
    // La feuille se relit en texte : on compare en texte, on écrit des nombres pour que SUMIF les compte.
    const currentValues = statValues.map(({ column }) => rows[rowIndex][column] ?? '')
    if (currentValues.some(Boolean) && !currentValues.every((value, index) => value === String(statValues[index].value))) {
      throw new Error(`Des statistiques existent déjà pour le joueur n°${player.number}. Aucune statistique n’a été remplacée.`)
    }
    if (currentValues.every((value, index) => value === String(statValues[index].value))) continue
    statValues.forEach(({ column, value }) => {
      updates.push({
        range: cellRange(column, rowIndex),
        values: [[value]],
      })
    })
  }

  if (updates.length > 0) await updateAuthenticatedSheetValues(updates)
}
