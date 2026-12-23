import { matchesSearch } from '@/lib/search'
import type { Player, PublicPlayer } from '@/lib/players'

export type EducatorRole = 'educator' | 'admin' | 'reader'
export type EducatorIdentity = { username: string; displayName: string; role: EducatorRole }
export type EducatorSessionStatus = 'checking' | 'unauthenticated' | 'authenticated' | 'unavailable'
export type DirectoryView = 'educators' | 'players' | 'accounts' | 'audit'
export type EducatorPlayer = PublicPlayer & Pick<Player, 'licenseNumber'>
export type PlayerPhones = { legacyPhone: string; fatherPhone: string; motherPhone: string }
export type PhoneEncryptionDiagnostics = {
  keyFormatValid: boolean
  encryptedValues: number
  unreadableValues: number
  plaintextValues: number
  missingTabs: string[]
}

export const UNKNOWN_POSITION = 'Non renseigné'

const POSITION_ORDER = ['gard', 'déf', 'def', 'lat', 'cent', 'mil', 'ail', 'att', 'av']

/** Rang d'un poste, du gardien à l'attaque ; les postes inconnus passent à la fin. */
export function positionRank(position: string | null) {
  if (!position) return POSITION_ORDER.length
  const lower = position.toLowerCase()
  const index = POSITION_ORDER.findIndex((key) => lower.startsWith(key))
  return index === -1 ? POSITION_ORDER.length : index
}

/** Joueurs correspondant à la recherche, regroupés par poste et triés par prénom puis nom. */
export function groupPlayersByPosition<T extends EducatorPlayer>(players: T[], query: string): Array<readonly [string, T[]]> {
  const grouped = new Map<string, T[]>()
  for (const player of players) {
    if (!matchesSearch(query, [player.firstName, player.lastName, player.licenseNumber ?? ''])) continue
    const position = player.position ?? UNKNOWN_POSITION
    grouped.set(position, [...(grouped.get(position) ?? []), player])
  }

  return [...grouped.entries()]
    .sort(([a], [b]) => {
      if (a === UNKNOWN_POSITION) return 1
      if (b === UNKNOWN_POSITION) return -1
      return positionRank(a) - positionRank(b) || a.localeCompare(b, 'fr')
    })
    .map(([position, list]) => [
      position,
      list.sort((a, b) => a.firstName.localeCompare(b.firstName, 'fr') || a.lastName.localeCompare(b.lastName, 'fr')),
    ] as const)
}

export function countMissingLicenses(players: EducatorPlayer[]) {
  return players.filter((player) => !player.licenseNumber?.trim()).length
}

/** Transforme la réponse de l'API des coordonnées en téléphones par numéro de joueur. */
export function phonesByPlayerNumber(phones: Array<{ number: number } & PlayerPhones>) {
  return Object.fromEntries(
    phones.map(({ number, ...contacts }) => [number, contacts]),
  ) as Record<number, PlayerPhones>
}

/** Problèmes de chiffrement à signaler, en phrases lisibles. */
export function getPhoneDiagnosticProblems(diagnostics: PhoneEncryptionDiagnostics | null) {
  if (!diagnostics) return []
  return [
    ...(!diagnostics.keyFormatValid ? ['La clé de chiffrement est absente ou invalide.'] : []),
    ...(diagnostics.unreadableValues > 0
      ? [`${diagnostics.unreadableValues} téléphone(s) chiffré(s) illisible(s) sur ${diagnostics.encryptedValues}.`]
      : []),
    ...(diagnostics.plaintextValues > 0
      ? [`${diagnostics.plaintextValues} téléphone(s) non chiffré(s) détecté(s).`]
      : []),
    ...(diagnostics.missingTabs.length > 0
      ? [`Onglets manquants : ${diagnostics.missingTabs.join(', ')}.`]
      : []),
  ]
}

/** Onglets de l'annuaire : les comptes et l'historique sont réservés aux administrateurs. */
export function getDirectoryViews(role: EducatorRole): DirectoryView[] {
  return role === 'admin' ? ['players', 'educators', 'accounts', 'audit'] : ['players', 'educators']
}

/** Le bouton « Ajouter » apparaît sur les onglets Éducateurs et Comptes, hors recherche. */
export function canShowAddProfile(role: EducatorRole, view: DirectoryView, query: string) {
  return role !== 'reader' && view !== 'players' && view !== 'audit' && !query.trim()
}

/** Ouvre ou ferme une fiche joueur ; renvoie le même ensemble si rien ne change. */
export function setPlayerExpanded(current: Set<number>, number: number, open: boolean) {
  if (current.has(number) === open) return current
  const next = new Set(current)
  if (open) next.add(number)
  else next.delete(number)
  return next
}
