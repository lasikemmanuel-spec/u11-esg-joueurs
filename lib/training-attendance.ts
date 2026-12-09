import 'server-only'
import {
  ensureAuthenticatedSheetColumnCount,
  getAuthenticatedSheetRows,
  getSheetRows,
  updateAuthenticatedSheetValues,
} from '@/lib/google-sheets'
import { MATCH_SEASON_END, MATCH_SEASON_START } from '@/lib/match-season'
import { getTrainingCancellations } from '@/lib/training-cancellations'
import type { TrainingAttendanceEntry, TrainingAttendanceSession } from '@/lib/training-attendance-shared'

export type { TrainingAttendanceEntry, TrainingAttendanceSession } from '@/lib/training-attendance-shared'

const TAB = '📅 Présences Entraînement'
const FRENCH_MONTHS = [
  'janvier',
  'février',
  'mars',
  'avril',
  'mai',
  'juin',
  'juillet',
  'août',
  'septembre',
  'octobre',
  'novembre',
  'décembre',
] as const

function normalizeHeader(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('fr-FR')
    .trim()
}

function monthIndexForHeader(value: string) {
  const normalizedHeader = normalizeHeader(value)
  const index = FRENCH_MONTHS.findIndex((month) => normalizeHeader(month) === normalizedHeader)
  return index < 0 ? undefined : index
}

function sessionDate(value: string) {
  const date = value.match(/\((\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\)/)
  if (!date) return ''

  const [, enteredDay, enteredMonth, enteredYear] = date
  const month = Number(enteredMonth)
  const year = enteredYear
    ? Number(enteredYear.length === 2 ? `20${enteredYear}` : enteredYear)
    : month >= 9
      ? Number(MATCH_SEASON_START.slice(0, 4))
      : Number(MATCH_SEASON_END.slice(0, 4))
  const day = Number(enteredDay)
  const key = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
  const parsed = new Date(`${key}T12:00:00`)

  return parsed.getFullYear() === year &&
    parsed.getMonth() === month - 1 &&
    parsed.getDate() === day
    ? key
    : ''
}

export async function getTrainingAttendance(): Promise<TrainingAttendanceSession[]> {
  const rows = await getSheetRows(TAB)
  const headerRowIndex = rows.findIndex((row) =>
    row.some((value) => /séance/i.test(value) && sessionDate(value)),
  )
  if (headerRowIndex < 0) {
    throw new Error('Ligne des séances introuvable dans l’onglet « ' + TAB + ' ».')
  }

  const sessionsByDate = new Map<string, TrainingAttendanceSession>()
  rows[headerRowIndex].forEach((header, column) => {
    const date = sessionDate(header)
    if (!date) return
    if (sessionsByDate.has(date)) {
      throw new Error('La date ' + date + ' apparaît plusieurs fois dans l’onglet « ' + TAB + ' ».')
    }
    sessionsByDate.set(date, { date, playerStatuses: {} })
  })

  const cancellations = await getTrainingCancellations()
  if (sessionsByDate.size === 0 && cancellations.length === 0) {
    throw new Error('Aucune séance datée dans l’onglet « ' + TAB + ' ».')
  }

  for (const row of rows.slice(headerRowIndex + 1)) {
    const number = Number.parseInt(row[1] ?? '', 10)
    if (!Number.isSafeInteger(number)) continue
    for (const [date, session] of sessionsByDate) {
      const column = rows[headerRowIndex].findIndex((header) => sessionDate(header) === date)
      session.playerStatuses[number] = row[column]?.trim() ?? ''
    }
  }

  for (const cancellation of cancellations) {
    const session = sessionsByDate.get(cancellation.date) ?? {
      date: cancellation.date,
      playerStatuses: {},
    }
    session.cancellation = cancellation
    sessionsByDate.set(cancellation.date, session)
  }

  return [...sessionsByDate.values()].sort((a, b) => a.date.localeCompare(b.date))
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

function numberedSession(header: string) {
  const normalizedHeader = normalizeHeader(header)
  const match = normalizedHeader.match(/^seance\s+(\d+)(?:\s*\(|$)/)
  return match ? Number(match[1]) : undefined
}

function findMonthColumns(rows: string[][], headerRowIndex: number, date: string) {
  const monthIndex = Number(date.slice(5, 7)) - 1
  const targetMonth = FRENCH_MONTHS[monthIndex]
  if (!targetMonth) throw new Error(`Date de séance invalide : ${date}.`)

  let monthHeaderRowIndex = -1
  let highestMonthCount = 0
  for (let rowIndex = 0; rowIndex < headerRowIndex; rowIndex += 1) {
    const monthCount = rows[rowIndex].filter((value) => monthIndexForHeader(value) !== undefined).length
    if (monthCount >= highestMonthCount && monthCount > 0) {
      monthHeaderRowIndex = rowIndex
      highestMonthCount = monthCount
    }
  }
  if (monthHeaderRowIndex < 0) return null

  const columns: number[] = []
  let currentMonth: number | undefined
  rows[monthHeaderRowIndex].forEach((value, column) => {
    const month = monthIndexForHeader(value)
    if (month !== undefined) currentMonth = month
    else if (value.trim()) currentMonth = undefined
    if (currentMonth === monthIndex) columns.push(column)
  })
  return { month: targetMonth, columns }
}

function sessionNumberForColumn(headers: string[], column: number) {
  const currentNumber = numberedSession(headers[column] ?? '')
  if (currentNumber !== undefined) return currentNumber

  for (let index = column - 1; index >= 0; index -= 1) {
    const previousNumber = numberedSession(headers[index] ?? '')
    if (previousNumber !== undefined) return previousNumber + 1
  }
  for (let index = column + 1; index < headers.length; index += 1) {
    const nextNumber = numberedSession(headers[index] ?? '')
    if (nextNumber !== undefined) return Math.max(1, nextNumber - 1)
  }

  return Math.max(0, ...headers.map(numberedSession).filter((value): value is number => value !== undefined)) + 1
}

function trainingSessionHeader(date: string, sessionNumber: number) {
  const [year, month, day] = date.split('-')
  return `Séance ${sessionNumber} (${day}/${month}/${year})`
}

function findEmptyNumberedSessionColumn(
  rows: string[][],
  headerRowIndex: number,
  playerRows: Map<number, number>,
  datedColumns: Set<number>,
  allowedColumns: Set<number> | null,
) {
  const playerRowIndexes = [...playerRows.values()]
  return rows[headerRowIndex].findIndex((header, column) => {
    const normalizedHeader = normalizeHeader(header)
    return /^seance\s+\d+$/.test(normalizedHeader) &&
      !datedColumns.has(column) &&
      (!allowedColumns || allowedColumns.has(column)) &&
      playerRowIndexes.every((rowIndex) => !(rows[rowIndex][column] ?? '').trim())
  })
}

export async function saveTrainingAttendance(
  date: string,
  entries: TrainingAttendanceEntry[],
) {
  const { sheetTitle, rows } = await getAuthenticatedSheetRows(TAB)
  const headerRowIndex = rows.findIndex((row) => row.some((value) => /séance/i.test(value) && sessionDate(value)))
  if (headerRowIndex < 0) {
    throw new Error(`Ligne des séances introuvable dans l’onglet « ${TAB} ».`)
  }

  const dateColumns = new Map<string, number>()
  rows[headerRowIndex].forEach((header, column) => {
    const currentDate = sessionDate(header)
    if (!currentDate) return
    if (dateColumns.has(currentDate)) {
      throw new Error(`La date ${currentDate} apparaît plusieurs fois dans l’onglet « ${TAB} ».`)
    }
    dateColumns.set(currentDate, column)
  })

  const playerRows = new Map<number, number>()
  rows.forEach((row, rowIndex) => {
    if (rowIndex <= headerRowIndex) return
    const number = Number.parseInt(row[1] ?? '', 10)
    if (!Number.isSafeInteger(number)) return
    if (playerRows.has(number)) throw new Error(`Le joueur n°${number} apparaît plusieurs fois dans l’onglet « ${TAB} ».`)
    playerRows.set(number, rowIndex)
  })

  const existingColumn = dateColumns.get(date)
  const monthColumns = findMonthColumns(rows, headerRowIndex, date)
  const allowedMonthColumns = monthColumns ? new Set(monthColumns.columns) : null
  const emptySessionColumn = findEmptyNumberedSessionColumn(
    rows,
    headerRowIndex,
    playerRows,
    new Set(dateColumns.values()),
    allowedMonthColumns,
  )
  let targetColumn: number
  let moveExistingColumn = false
  if (monthColumns) {
    const existingColumnIsInMonth = existingColumn !== undefined &&
      allowedMonthColumns?.has(existingColumn)
    if (existingColumnIsInMonth && (emptySessionColumn < 0 || emptySessionColumn >= existingColumn)) {
      targetColumn = existingColumn
    } else if (emptySessionColumn >= 0) {
      targetColumn = emptySessionColumn
      moveExistingColumn = existingColumn !== undefined
    } else {
      throw new Error(`Aucune colonne de séance disponible pour ${monthColumns.month} dans l’onglet « ${TAB} ».`)
    }
  } else if (existingColumn !== undefined) {
    if (emptySessionColumn >= 0 && emptySessionColumn < existingColumn) {
      targetColumn = emptySessionColumn
      moveExistingColumn = true
    } else {
      targetColumn = existingColumn
    }
  } else if (emptySessionColumn >= 0) {
    targetColumn = emptySessionColumn
  } else {
    targetColumn = Math.max(-1, ...dateColumns.values()) + 1
    while (rows.some((row) => (row[targetColumn] ?? '').trim() !== '')) targetColumn += 1
  }

  const escapedTitle = sheetTitle.replace(/'/g, "''")
  await ensureAuthenticatedSheetColumnCount(sheetTitle, targetColumn + 1)
  const column = columnName(targetColumn)
  const updates: Array<{ range: string; values: string[][] }> = []
  const targetHeader = trainingSessionHeader(
    date,
    sessionNumberForColumn(rows[headerRowIndex], targetColumn),
  )
  if (rows[headerRowIndex][targetColumn] !== targetHeader) {
    updates.push({
      range: `'${escapedTitle}'!${column}${headerRowIndex + 1}`,
      values: [[targetHeader]],
    })
  }
  if (moveExistingColumn && existingColumn !== undefined) {
    const oldColumn = columnName(existingColumn)
    for (const rowIndex of playerRows.values()) {
      const value = rows[rowIndex][existingColumn] ?? ''
      if (value.trim()) {
        updates.push({
          range: `'${escapedTitle}'!${column}${rowIndex + 1}`,
          values: [[value]],
        })
      }
      if (value.trim()) {
        updates.push({
          range: `'${escapedTitle}'!${oldColumn}${rowIndex + 1}`,
          values: [['']],
        })
      }
    }
    updates.push({
      range: `'${escapedTitle}'!${oldColumn}${headerRowIndex + 1}`,
      values: [['']],
    })
  }
  for (const entry of entries) {
    const rowIndex = playerRows.get(entry.number)
    if (rowIndex === undefined) throw new Error(`Le joueur n°${entry.number} est introuvable dans l’onglet « ${TAB} ».`)
    updates.push({
      range: `'${escapedTitle}'!${column}${rowIndex + 1}`,
      values: [[entry.status]],
    })
  }

  await updateAuthenticatedSheetValues(updates)
  return { date, playersSaved: entries.length, created: existingColumn === undefined }
}
