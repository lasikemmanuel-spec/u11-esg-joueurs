import 'server-only'
import { ensureAuthenticatedSheetColumnCount, ensureAuthenticatedSheetTab, getAuthenticatedSheetRows, updateAuthenticatedSheetValues } from '@/lib/google-sheets'
import { JUGGLING_STYLES, type JugglingStyle, type PlayerJugglingSession } from '@/lib/player-juggling-challenge-shared'

const TAB = '🎯 Défis joueurs'
const LEGACY_HEADERS = ['Date', 'Saison', 'N° joueur', 'Joueur', 'Essai 1', 'Essai 2', 'Essai 3', 'Record séance', 'Objectif', 'Note', 'Enregistré par']
const HEADERS = [...LEGACY_HEADERS, 'Type de jonglage']

function isHeaders(row: string[] | undefined) {
  return HEADERS.every((header, index) => row?.[index]?.trim() === header)
}

function isLegacyHeaders(row: string[] | undefined) {
  return LEGACY_HEADERS.every((header, index) => row?.[index]?.trim() === header)
}

function seasonFor(date: string) {
  const year = Number(date.slice(0, 4))
  const month = Number(date.slice(5, 7))
  return month >= 7 ? `${year}-${year + 1}` : `${year - 1}-${year}`
}

function parseRow(row: string[]): PlayerJugglingSession | null {
  const date = row[0]?.trim() ?? ''
  const playerNumber = Number(row[2])
  const attempts = row.slice(4, 7).flatMap((value) => {
    const trimmed = value?.trim() ?? ''
    if (!trimmed) return []
    const attempt = Number(trimmed)
    return Number.isSafeInteger(attempt) && attempt >= 0 && attempt <= 1000 ? [attempt] : []
  })
  const sessionBest = Number(row[7])
  const target = Number(row[8])
  const jugglingStyle = JUGGLING_STYLES.find((style) => style === row[11]?.trim()) ?? null
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(date)
    || !Number.isSafeInteger(playerNumber)
    || playerNumber < 0
    || attempts.length === 0
    || !Number.isSafeInteger(sessionBest)
    || sessionBest < 0
    || sessionBest > 1000
    || !Number.isSafeInteger(target)
    || target < 1
    || target > 1000
  ) return null
  return {
    date,
    playerNumber,
    playerName: row[3]?.trim() ?? '',
    attempts,
    sessionBest,
    target,
    jugglingStyle,
    note: row[9]?.trim() ?? '',
    recordedBy: row[10]?.trim() ?? '',
  }
}

async function getChallengeSheet() {
  await ensureAuthenticatedSheetTab(TAB)
  const sheet = await getAuthenticatedSheetRows(TAB, { cacheForSeconds: 0 })
  if (sheet.rows.length === 0 || !sheet.rows[0].some(Boolean)) {
    await ensureAuthenticatedSheetColumnCount(sheet.sheetTitle, HEADERS.length)
    await updateAuthenticatedSheetValues([{
      range: `'${sheet.sheetTitle.replace(/'/g, "''")}'!A1:L1`,
      values: [HEADERS],
    }])
    return { ...sheet, rows: [HEADERS] }
  }
  if (isLegacyHeaders(sheet.rows[0])) {
    await ensureAuthenticatedSheetColumnCount(sheet.sheetTitle, HEADERS.length)
    await updateAuthenticatedSheetValues([{
      range: `'${sheet.sheetTitle.replace(/'/g, "''")}'!L1`,
      values: [[HEADERS[11]]],
    }])
    return {
      ...sheet,
      rows: [HEADERS, ...sheet.rows.slice(1).map((row) => row.length >= HEADERS.length ? row : [...row, ''])],
    }
  }
  if (!isHeaders(sheet.rows[0])) throw new Error('Les en-têtes de l’onglet des défis joueurs sont invalides.')
  return sheet
}

export async function getPlayerJugglingSessions(playerNumber: number) {
  const sheet = await getChallengeSheet()
  return sheet.rows.slice(1)
    .flatMap((row) => {
      const session = parseRow(row)
      return session?.playerNumber === playerNumber ? [session] : []
    })
    .sort((left, right) => left.date.localeCompare(right.date))
}

export async function savePlayerJugglingSession(input: {
  playerNumber: number
  playerName: string
  date: string
  attempts: number[]
  target: number
  jugglingStyle: JugglingStyle
  note: string
  recordedBy: string
}) {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(input.date)
    || !Number.isSafeInteger(input.playerNumber)
    || input.playerNumber < 0
    || input.attempts.length < 1
    || input.attempts.length > 3
    || input.attempts.some((attempt) => !Number.isSafeInteger(attempt) || attempt < 0 || attempt > 1000)
    || !Number.isSafeInteger(input.target)
    || input.target < 1
    || input.target > 1000
    || !JUGGLING_STYLES.includes(input.jugglingStyle)
  ) {
    throw new Error('Données du défi joueur invalides.')
  }
  const sheet = await getChallengeSheet()
  const sessionBest = Math.max(...input.attempts)
  await updateAuthenticatedSheetValues([{
    range: `'${sheet.sheetTitle.replace(/'/g, "''")}'!A${sheet.rows.length + 1}:L${sheet.rows.length + 1}`,
    values: [[
      input.date,
      seasonFor(input.date),
      String(input.playerNumber),
      input.playerName,
      ...Array.from({ length: 3 }, (_, index) => input.attempts[index] === undefined ? '' : String(input.attempts[index])),
      String(sessionBest),
      String(input.target),
      input.note,
      input.recordedBy,
      input.jugglingStyle,
    ]],
  }])
  return { ...input, sessionBest }
}
