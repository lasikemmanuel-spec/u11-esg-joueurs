import { getSheetRows, SHEET_ID } from '@/lib/google-sheets'
export { parseCsv } from '@/lib/csv'

export const SHEET_URL = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/edit`

export type Player = {
  number: number
  lastName: string
  firstName: string
  birthDate: string | null
  birthYear: number | null
  position: string | null
  transferStatus: string | null
  licenseNumber: string | null
}

/**
 * Joueur envoyé à l'interface : `firstName` y contient le nom affiché (voir
 * `withPlayerDisplayNames`) et `lastName` ne sert qu'à la recherche et au tri, jamais à l'affichage.
 */
export type PublicPlayer = Pick<
  Player,
  'number' | 'lastName' | 'firstName' | 'position' | 'transferStatus'
>

export type MatchDayPlayer = Pick<Player, 'number' | 'position' | 'licenseNumber'>

export type Roster = {
  club: string
  title: string
  players: Player[]
  fetchedAt: string
}

const clean = (value: string | undefined) => {
  const trimmed = value?.trim() ?? ''
  return trimmed.length > 0 ? trimmed : null
}

export async function getRoster(): Promise<Roster> {
  const rows = await getSheetRows()
  const nonEmpty = rows.map((r) => r.map((c) => c.trim()).filter(Boolean))
  const club = nonEmpty.find((r) => r.length > 0)?.[0] ?? 'Équipe'
  const title = nonEmpty.filter((r) => r.length > 0)[1]?.[0] ?? 'Liste des joueurs'

  const headerIndex = rows.findIndex((r) => r.some((c) => c.trim() === 'Nom'))
  if (headerIndex === -1) return { club, title, players: [], fetchedAt: new Date().toISOString() }

  const header = rows[headerIndex].map((c) => c.trim().toLowerCase())
  const col = (name: string) => header.findIndex((h) => h.startsWith(name))
  const idx = {
    number: col('n°'),
    lastName: col('nom'),
    firstName: col('prénom'),
    birthDate: col('date'),
    position: col('poste'),
    transfer: col('muté'),
    license: header.findIndex((h) => h.includes('licence') || h.includes('license')),
  }

  const players: Player[] = []
  for (const r of rows.slice(headerIndex + 1)) {
    const number = Number.parseInt(r[idx.number] ?? '', 10)
    const lastName = clean(r[idx.lastName])
    if (Number.isNaN(number) || !lastName) continue

    const birthDate = clean(r[idx.birthDate])
    const yearMatch = birthDate?.match(/(\d{4})$/)
    players.push({
      number,
      lastName,
      firstName: clean(r[idx.firstName]) ?? '',
      birthDate,
      birthYear: yearMatch ? Number(yearMatch[1]) : null,
      position: clean(r[idx.position]),
      transferStatus: clean(r[idx.transfer]),
      licenseNumber: clean(r[idx.license]),
    })
  }

  return { club, title, players, fetchedAt: new Date().toISOString() }
}

const normalizeName = (value: string) =>
  value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLocaleLowerCase('fr-FR')

const lastNameLetters = (lastName: string) => Array.from(lastName.replace(/[\s'’.-]/g, ''))

function lastNameAbbreviation(lastName: string, length: number) {
  const letters = lastNameLetters(lastName)
  const prefix = letters.slice(0, length).join('')
  const formatted = prefix.charAt(0).toLocaleUpperCase('fr-FR') + prefix.slice(1).toLocaleLowerCase('fr-FR')
  return length < letters.length ? `${formatted}.` : formatted
}

/**
 * Noms affichés dans l'appli, dans l'ordre des joueurs reçus : le prénom seul, et
 * quand plusieurs joueurs partagent un prénom, les 2 premières lettres du nom de famille
 * (davantage seulement si ces 2 lettres ne suffisent pas à les distinguer).
 */
export function playerDisplayNames(players: Pick<Player, 'firstName' | 'lastName'>[]): string[] {
  const firstNames = players.map((player) => player.firstName.trim() || player.lastName.trim())
  const groups = new Map<string, number[]>()
  firstNames.forEach((firstName, index) => {
    const key = normalizeName(firstName)
    groups.set(key, [...(groups.get(key) ?? []), index])
  })

  const names = [...firstNames]
  for (const indexes of groups.values()) {
    if (indexes.length < 2) continue
    const maxLength = Math.max(...indexes.map((index) => lastNameLetters(players[index].lastName).length))
    let length = 2
    const isDistinct = () =>
      new Set(indexes.map((index) => normalizeName(lastNameAbbreviation(players[index].lastName, length)))).size === indexes.length
    while (length < maxLength && !isDistinct()) length++
    for (const index of indexes) {
      const abbreviation = lastNameAbbreviation(players[index].lastName, length)
      names[index] = abbreviation ? `${firstNames[index]} ${abbreviation}` : firstNames[index]
    }
  }
  return names
}

/** Remplace le prénom par le nom affiché, pour que l'interface ne montre jamais le nom de famille. */
export function withPlayerDisplayNames<T extends Pick<Player, 'firstName' | 'lastName'>>(players: T[]): T[] {
  const names = playerDisplayNames(players)
  return players.map((player, index) => ({ ...player, firstName: names[index] }))
}

export function ageOn(birthDate: string | null, reference = new Date()): number | null {
  if (!birthDate) return null
  const [d, m, y] = birthDate.split('/').map(Number)
  if (!d || !m || !y) return null
  let age = reference.getFullYear() - y
  const beforeBirthday =
    reference.getMonth() + 1 < m || (reference.getMonth() + 1 === m && reference.getDate() < d)
  if (beforeBirthday) age--
  return age
}

export function isDateSuspicious(player: Player, reference = new Date()) {
  const age = ageOn(player.birthDate, reference)
  return age !== null && (age < 6 || age > 14)
}
